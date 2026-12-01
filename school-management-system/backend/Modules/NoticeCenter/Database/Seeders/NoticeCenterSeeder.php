<?php

namespace Modules\NoticeCenter\Database\Seeders;

use Illuminate\Database\Seeder;
use Illuminate\Support\Facades\DB;

/** Nạp lại các mẫu thông báo hệ thống (không ghi đè mẫu đã chỉnh sửa). */
class NoticeCenterSeeder extends Seeder
{
    public function run(): void
    {
        $sql = file_get_contents(__DIR__ . '/../notice_center.sql');
        // chỉ chạy phần INSERT mẫu (bảng đã có từ migration)
        $pos = strpos($sql, 'INSERT IGNORE INTO `ntc_templates`');
        if ($pos !== false) {
            DB::unprepared(substr($sql, $pos));
        }
    }
}
