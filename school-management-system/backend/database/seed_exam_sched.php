<?php

/**
 * Sinh dữ liệu mẫu cho chức năng Lịch thi bằng chính nghiệp vụ của hệ thống (ExamRepo), từ học sinh, lớp, giáo viên thật trong DB:
 *   - Lập danh sách thí sinh, cấp số báo danh, xếp phòng cho mọi kỳ thi của năm học hiện tại chưa có thí sinh.
 *   - Phân công giám thị tự động (2 người / phòng, không trùng giờ, cân bằng số buổi).
 *   - Tạo 1 kỳ thi sắp tới ở trạng thái "Bản nháp" để thử các nút: sửa lịch, dời lịch, công bố + gửi thông báo.
 *
 * Chạy (trong thư mục backend):   php database\seed_exam_sched.php
 * Chạy sau 13_exam_sched.sql. An toàn khi chạy lại: kỳ thi nào đã có thí sinh / giám thị thì giữ nguyên.
 * Đây là dữ liệu MẪU để chạy thử và báo cáo; Giáo vụ có thể xóa/xếp lại ngay trên giao diện.
 */

use Illuminate\Support\Facades\DB;
use Modules\ExamSched\Support\ExamRepo;

if (! class_exists(DB::class, false)) {
    require __DIR__ . '/../vendor/autoload.php';
    $app = require __DIR__ . '/../bootstrap/app.php';
    $app->make(Illuminate\Contracts\Console\Kernel::class)->bootstrap();
}

$repo = new ExamRepo();
$actor = 'Dữ liệu mẫu';
$say = function (string $s) { echo $s . PHP_EOL; };

if (! DB::select("SHOW TABLES LIKE 'sm_ex_candidates'")) {
    $say('Chưa có bảng sm_ex_candidates. Hãy chạy 13_exam_sched.sql trong HeidiSQL trước.');
    exit(1);
}

$year = $repo->yearId(null);
$yl = $repo->val('SELECT label FROM sm_school_years WHERE id = ?', [$year], '');
$say("Năm học đang dùng: $yl");

// 1) kỳ thi sắp tới (bản nháp) nếu năm học chưa có kỳ nào ở tương lai
$future = (int) $repo->val('SELECT COUNT(*) FROM sm_exam_periods WHERE school_year_id = ? AND end_date >= ?', [$year, ExamRepo::today()]);
if (! $future) {
    $start = date('Y-m-d', strtotime('next monday +7 days'));
    $id = $repo->savePeriod(null, ['school_year_id' => $year, 'grade' => 10, 'code' => 'KT1', 'name' => 'Kiểm tra định kỳ sắp tới (mẫu)', 'semester' => 1, 'start_date' => $start, 'end_date' => date('Y-m-d', strtotime("$start +5 days")), 'note' => 'Dữ liệu mẫu - Giáo vụ chỉnh lại hoặc xóa trước khi dùng chính thức'], $actor);
    $subs = array_map(fn ($r) => (int) $r['id'], array_filter($repo->subjects(), fn ($s) => in_array($s['code'], ['TOAN', 'VAN', 'ANH', 'LY', 'HOA', 'SINH', 'SU', 'DIA'], true)));
    $repo->autoSchedule($id, ['grades' => [10, 11, 12], 'subject_ids' => array_values($subs), 'slots' => ['07:30', '09:45'], 'replace' => true], $actor);
    $say("Đã tạo kỳ thi nháp sắp tới ($start) với lịch thi 3 khối.");
}

// 2) xếp phòng + giám thị cho các kỳ thi chưa có
foreach ($repo->periods($year) as $p) {
    $st = $p['stats'];
    if ($st['sessions'] === 0) continue;
    if ($st['candidates'] === 0) {
        $sum = $repo->allocate($p['id'], ['grades' => $st['grades'], 'per_room' => 40, 'order' => 'alpha'], $actor);
        $say("[{$p['code']}] {$p['name']}: " . implode('; ', array_map(fn ($s) => "khối {$s['grade']} {$s['students']} HS / {$s['rooms']} phòng", $sum)));
    }
    $st = $repo->periodStats([$p['id']])[$p['id']];
    if ($st['sup_done'] === 0 && $st['rooms'] > 0) {
        $r = $repo->autoSupervise($p['id'], ['avoid_own' => true], $actor);
        $say("[{$p['code']}] giám thị: {$r['created']} lượt phân công, thiếu {$r['unfilled']}");
    }
}
$say('Xong. Mở /academic/exams để xem.');
