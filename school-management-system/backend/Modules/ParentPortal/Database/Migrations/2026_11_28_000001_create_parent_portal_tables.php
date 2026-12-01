<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Support\Facades\DB;

/** Chạy file SQL cấu trúc của Cổng phụ huynh (cùng nội dung với Database/parent_portal.sql). */
return new class extends Migration {
    public function up(): void
    {
        DB::unprepared(file_get_contents(base_path('Modules/ParentPortal/Database/parent_portal.sql')));
    }

    public function down(): void
    {
        foreach (['pp_notice_reads', 'pp_messages', 'pp_leaves', 'pp_attendance', 'pp_links'] as $t) {
            DB::statement("DROP TABLE IF EXISTS {$t}");
        }
    }
};
