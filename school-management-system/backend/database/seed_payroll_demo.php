<?php

/**
 * Sinh dữ liệu lương mẫu cho 3 tháng gần nhất bằng chính công thức của hệ thống (PayRepo), từ dữ liệu giáo viên,
 * hồ sơ lương và thời khóa biểu thật trong DB.
 *
 * Chạy (trong thư mục backend):   php database\seed_payroll_demo.php
 * Chạy sau 11_payroll.sql và 12_payroll_sample.sql. An toàn khi chạy lại: tháng nào đã có bảng lương thì bỏ qua.
 * Hai tháng cũ: tính, duyệt, chi. Tháng hiện tại: tính xong, chờ Hiệu trưởng duyệt.
 * Đây là dữ liệu MẪU để chạy thử/báo cáo; xóa các bảng lương mẫu (nút "Xóa kỳ" hoặc mở lại) trước khi dùng chính thức.
 */

use Illuminate\Support\Facades\DB;
use Modules\Payroll\Support\PayRepo;

if (! class_exists(DB::class, false)) {
    require __DIR__ . '/../vendor/autoload.php';
    $app = require __DIR__ . '/../bootstrap/app.php';
    $app->make(Illuminate\Contracts\Console\Kernel::class)->bootstrap();
}

$repo = new PayRepo();
$actor = 'Dữ liệu mẫu';
$say = function (string $s) { echo $s . PHP_EOL; };

if (! DB::select("SHOW TABLES LIKE 'sm_pay_periods'")) {
    $say('Chưa có bảng sm_pay_periods. Hãy chạy 11_payroll.sql trong HeidiSQL trước.');
    exit(1);
}
$repo->syncProfiles();
$teachers = $repo->rows('SELECT t.id, t.full_name FROM sm_teachers t JOIN sm_pay_profiles p ON p.teacher_id = t.id WHERE p.active = 1 ORDER BY t.id');
if (! $teachers) {
    $say('Chưa có giáo viên nào.');
    exit(1);
}
$ids = array_map(fn ($t) => (int) $t['id'], $teachers);
$months = [
    (new DateTime('first day of this month'))->modify('-2 month')->format('Y-m'),
    (new DateTime('first day of this month'))->modify('-1 month')->format('Y-m'),
    (new DateTime('first day of this month'))->format('Y-m'),
];

foreach ($months as $i => $ym) {
    if ($repo->one('SELECT id FROM sm_pay_periods WHERE month = ?', [$ym])) {
        $say("Tháng $ym đã có bảng lương, bỏ qua.");
        continue;
    }
    // Chấm công mẫu: 3 giáo viên nghỉ không lương 1–2 ngày (khác nhau mỗi tháng)
    $tk = [];
    foreach ([2 + $i * 5, 11 + $i * 7, 23 + $i * 3] as $k => $idx) {
        $tk[] = ['teacher_id' => $ids[$idx % count($ids)], 'unpaid_days' => $k === 1 ? 2 : 1, 'note' => 'Nghỉ việc riêng không lương'];
    }
    $repo->saveTimekeeping($ym, $tk, $actor);
    // Thưởng mẫu: giáo viên chủ nhiệm đầu mỗi nhóm nhận thưởng thi đua; 2 giáo viên có tạm ứng
    foreach ([0, 6, 12, 18, 24, 30] as $k => $idx) {
        $repo->addAdjustment(['month' => $ym, 'teacher_id' => $ids[($idx + $i) % count($ids)], 'kind' => 'bonus', 'name' => $i === 2 ? 'Thưởng thi đua tháng' : 'Thưởng thi đua học kỳ', 'amount' => 500000 + ($k % 3) * 250000, 'taxable' => true, 'note' => null], $actor);
    }
    foreach ([4, 19] as $idx) {
        $repo->addAdjustment(['month' => $ym, 'teacher_id' => $ids[($idx + $i) % count($ids)], 'kind' => 'deduct', 'name' => 'Tạm ứng lương', 'amount' => 1000000, 'taxable' => false, 'note' => null], $actor);
    }
    $pid = $repo->createPeriod($ym, $actor);
    $r = $repo->calculate($pid, $actor);
    $status = 'đã tính, chờ duyệt';
    if ($i < 2) {
        $repo->approve($pid, 'Hiệu trưởng (mẫu)');
        $repo->payAll($pid, 'bank_transfer', 'LUONG-' . str_replace('-', '', $ym), $actor);
        $status = 'đã duyệt và đã chi';
    }
    $say(sprintf('Tháng %s: %d phiếu, tổng thu nhập %s đ, thực lĩnh %s đ (%s)', $ym, $r['headcount'], number_format($r['gross'], 0, ',', '.'), number_format($r['net'], 0, ',', '.'), $status));
}
$say('Xong. Mở /accountant/payroll để xem.');
