<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Support\Facades\DB;

/** Tạo các bảng sm_bgh_class_* từ chính file Database/bghclass_schema.sql (nguồn duy nhất). */
return new class extends Migration
{
    public function up(): void
    {
        DB::unprepared(file_get_contents(__DIR__ . '/../bghclass_schema.sql'));
    }

    public function down(): void
    {
        DB::statement('SET FOREIGN_KEY_CHECKS=0');
        foreach (['sm_bgh_class_notes', 'sm_bgh_class_flags', 'sm_bgh_class_transfers', 'sm_bgh_class_logs', 'sm_bgh_class_settings'] as $t) {
            DB::statement("DROP TABLE IF EXISTS `$t`");
        }
        DB::statement('SET FOREIGN_KEY_CHECKS=1');
    }
};
