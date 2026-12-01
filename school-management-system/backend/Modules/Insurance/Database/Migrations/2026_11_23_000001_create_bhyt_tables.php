<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Support\Facades\DB;

/**
 * Tạo các bảng sm_bhyt_* bằng chính file Database/bhyt_schema.sql
 * (nguồn duy nhất, chạy lại nhiều lần vẫn an toàn).
 */
return new class extends Migration
{
    public function up(): void
    {
        $sql = file_get_contents(__DIR__ . '/../bhyt_schema.sql');
        DB::unprepared($sql);
    }

    public function down(): void
    {
        DB::statement('SET FOREIGN_KEY_CHECKS=0');
        foreach (['sm_bhyt_logs', 'sm_bhyt_payments', 'sm_bhyt_enrollments', 'sm_bhyt_submissions', 'sm_bhyt_campaigns', 'sm_bhyt_groups'] as $t) {
            DB::statement("DROP TABLE IF EXISTS `$t`");
        }
        DB::statement('SET FOREIGN_KEY_CHECKS=1');
        DB::table('sm_fee_settings')->where('skey', 'like', 'bhyt_%')->delete();
    }
};
