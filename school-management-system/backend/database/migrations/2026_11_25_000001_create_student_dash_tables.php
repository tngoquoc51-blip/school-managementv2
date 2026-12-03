<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Support\Facades\DB;

/** Tạo 3 bảng sm_st_goals, sm_st_todos, sm_st_study từ Modules/StudentDash/Database/schema.sql */
return new class extends Migration
{
    public function up(): void
    {
        $sql = preg_replace('/^\s*--.*$/m', '', file_get_contents(base_path('Modules/StudentDash/Database/schema.sql')));
        foreach (preg_split('/;\s*\n/', $sql) as $stmt) {
            if (trim($stmt) !== '') {
                DB::unprepared(trim($stmt));
            }
        }
    }

    public function down(): void
    {
        foreach (['sm_st_study', 'sm_st_todos', 'sm_st_goals'] as $t) {
            DB::unprepared("DROP TABLE IF EXISTS `$t`");
        }
    }
};
