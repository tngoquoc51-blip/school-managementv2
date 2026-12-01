<?php

namespace Modules\NoticeCenter\Database\Seeders;

use Illuminate\Database\Seeder;
use Illuminate\Support\Facades\DB;
use Modules\Catalog\Exceptions\CatalogException;
use Modules\NoticeCenter\Services\LearningService;
use Modules\NoticeCenter\Services\NoticeService;

/**
 * Sinh dữ liệu thật cho trang Thông báo từ DB hiện có (học sinh, lớp, GVCN, bảng điểm):
 *  1) Đồng bộ học lực từng học sinh (mỗi em một dòng riêng, kiểm tra không trùng).
 *  2) Tạo các thông báo mẫu (đã gửi / hẹn giờ / nháp / thu hồi) tới người nhận thật.
 *  3) Cảnh báo học tập cá nhân (nội dung lấy từ chính điểm của từng em) + báo cáo cho từng GVCN.
 *  4) Giả lập tình trạng đã đọc / xác nhận theo từng lớp.
 *
 * Chạy:   php artisan db:seed --class="Modules\NoticeCenter\Database\Seeders\NoticeCenterDemoSeeder"
 * Làm lại: đặt NTC_DEMO_FORCE=1 (xóa thông báo cũ rồi sinh lại).
 * Đẩy luôn vào hộp thông báo của học sinh: NTC_DEMO_PORTAL=1 (mặc định KHÔNG, để tránh làm phiền học sinh thật).
 */
class NoticeCenterDemoSeeder extends Seeder
{
    public function run(): void
    {
        $notices = app(NoticeService::class);
        $learning = app(LearningService::class);

        if (DB::table('ntc_notifications')->exists()) {
            if (! env('NTC_DEMO_FORCE')) {
                $this->command?->warn('Đã có thông báo trong ntc_notifications. Đặt NTC_DEMO_FORCE=1 để xóa và sinh lại.');
                $this->syncLearningOnly($learning);

                return;
            }
            DB::table('notifications')->where('type', 'like', 'notice:%')->delete();
            DB::table('ntc_recipients')->delete();
            DB::table('ntc_notifications')->delete();
        }

        // ── 1. Năm học có dữ liệu để dùng cho thông báo ─────────────────────────
        $years = DB::table('sm_enrollments')->select('school_year_id')->distinct()->pluck('school_year_id')->all();
        $gradeYears = DB::table('sm_grades')->select('school_year_id')->distinct()->pluck('school_year_id')->all();
        $syncYears = array_values(array_intersect($years, $gradeYears)) ?: $years;
        $synced = [];
        foreach ($syncYears as $y) {
            try { $learning->sync((int) $y); $synced[] = (int) $y; $this->command?->info("Đã đồng bộ học lực năm học #$y"); }
            catch (CatalogException $e) { $this->command?->warn("Bỏ qua năm #$y: " . $e->getMessage()); }
        }
        $yearId = $synced ? max($synced) : (int) (end($years) ?: 0);
        if (! $yearId) { $this->command?->error('Chưa có học sinh xếp lớp.'); return; }
        $yearLabel = (string) DB::table('sm_school_years')->where('id', $yearId)->value('label');

        $classes = DB::table('sm_classes as c')->join('sm_enrollments as e', 'e.class_id', '=', 'c.id')->where('e.school_year_id', $yearId)
            ->select('c.id', 'c.name', 'c.grade')->distinct()->orderBy('c.grade')->orderBy('c.name')->get();
        $pick = fn (int $n, int $grade = 0) => $classes->when($grade, fn ($c) => $c->where('grade', $grade))->take($n)->pluck('id')->map(fn ($i) => (int) $i)->all();

        mt_srand(20261123);
        $made = [];   // [id => [days_ago, read_rate]]

        $send = function (array $d, int $daysAgo, float $readRate, string $mode = 'send') use ($notices, $yearId, &$made) {
            $d += ['school_year_id' => $yearId, 'is_pinned' => 0, 'require_ack' => 0, 'template_id' => null, 'expires_at' => null, 'scheduled_at' => null];
            $r = $notices->save(null, $d, $mode);
            $made[$r['id']] = [$daysAgo, $readRate, $mode];

            return $r['id'];
        };

        // ── 2. Thông báo mẫu ─────────────────────────────────────────────────────
        $send(['title' => 'Họp phụ huynh học sinh đầu năm học ' . $yearLabel, 'category' => 'event', 'priority' => 'high', 'require_ack' => 1, 'is_pinned' => 1,
            'body' => "Kính mời phụ huynh học sinh tham dự cuộc họp đầu năm học {$yearLabel}.\nThời gian: 7h30 sáng Chủ nhật tuần này.\nĐịa điểm: phòng học của lớp, do giáo viên chủ nhiệm tổ chức.\nNội dung: phổ biến kế hoạch năm học, nội quy, các khoản thu và phương thức liên lạc.\nĐề nghị phụ huynh xác nhận đã nhận thông báo.",
            'audience' => ['type' => 'all_students', 'include_homeroom' => true]], 9, 0.82);

        $send(['title' => 'Lịch kiểm tra giữa học kỳ', 'category' => 'exam', 'priority' => 'high', 'require_ack' => 1,
            'body' => "Nhà trường thông báo lịch kiểm tra giữa học kỳ:\n- Khối 12: tuần 9\n- Khối 11: tuần 10\n- Khối 10: tuần 10\nHọc sinh có mặt trước giờ thi 15 phút, mang theo thẻ học sinh và dụng cụ cần thiết. Lịch chi tiết từng môn xem tại bảng tin lớp.",
            'audience' => ['type' => 'all_students', 'include_homeroom' => true]], 6, 0.74);

        $send(['title' => 'Thông báo nghỉ học do thời tiết xấu', 'category' => 'general', 'priority' => 'urgent', 'is_pinned' => 1,
            'body' => "Do ảnh hưởng của mưa lớn kéo dài, toàn trường nghỉ học ngày mai để đảm bảo an toàn. Nhà trường sẽ thông báo lịch học bù sau. Phụ huynh nhắc các em ở nhà, không ra ngoài khi có mưa lớn.",
            'audience' => ['type' => 'all']], 3, 0.93);

        $send(['title' => 'Nhắc nộp học phí kỳ này', 'category' => 'fee', 'priority' => 'normal', 'require_ack' => 1,
            'body' => "Phụ huynh vui lòng hoàn tất các khoản thu của {hoc_ky} năm học {nam_hoc} trước hạn quy định. Mọi thắc mắc xin liên hệ giáo viên chủ nhiệm hoặc phòng kế toán.",
            'audience' => ['type' => 'all_students']], 5, 0.58);

        $send(['title' => 'Biểu dương học sinh đạt thành tích tuần qua', 'category' => 'conduct', 'priority' => 'normal',
            'body' => "Nhà trường biểu dương các lớp và học sinh thực hiện tốt nề nếp, đạt thành tích cao trong tuần qua. Đề nghị giáo viên chủ nhiệm tiếp tục nhắc nhở học sinh giữ vững nề nếp học tập.",
            'audience' => ['type' => 'all_students']], 2, 0.66);

        $send(['title' => 'Họp Hội đồng sư phạm', 'category' => 'event', 'priority' => 'high', 'require_ack' => 1,
            'body' => "Họp Hội đồng sư phạm vào 15h00 thứ Sáu tại phòng họp A. Nội dung: sơ kết tháng, kế hoạch kiểm tra giữa kỳ, công tác chủ nhiệm. Đề nghị toàn thể giáo viên tham dự đúng giờ.",
            'audience' => ['type' => 'all_teachers']], 4, 0.88);

        $send(['title' => 'Báo cáo công tác chủ nhiệm cuối tuần', 'category' => 'homeroom', 'priority' => 'normal', 'require_ack' => 1,
            'body' => "Các giáo viên chủ nhiệm nộp báo cáo sĩ số, nề nếp và học sinh cần quan tâm của lớp trước 16h00 thứ Sáu. Ghi rõ các trường hợp đã liên hệ phụ huynh.",
            'audience' => ['type' => 'homeroom_teachers']], 1, 0.72);

        $send(['title' => 'Sinh hoạt định hướng nghề nghiệp khối 12', 'category' => 'schedule', 'priority' => 'normal',
            'body' => "Khối 12 tham gia buổi sinh hoạt định hướng nghề nghiệp và tư vấn tuyển sinh vào tiết 4–5 thứ Tư tuần này tại hội trường. Học sinh mặc đồng phục, đến đúng giờ.",
            'audience' => ['type' => 'grade', 'grades' => [12], 'include_homeroom' => true]], 7, 0.79);

        if ($c = $pick(3, 10)) {
            $send(['title' => 'Kế hoạch lao động vệ sinh khối 10', 'category' => 'conduct', 'priority' => 'low',
                'body' => "Các lớp được giao thực hiện lao động vệ sinh khu vực sân trường vào sáng thứ Bảy. Học sinh mang dụng cụ theo phân công của lớp.",
                'audience' => ['type' => 'class', 'class_ids' => $c, 'include_homeroom' => true]], 8, 0.61);
        }
        if ($c = $pick(2, 11)) {
            $send(['title' => 'Ôn tập chuyên đề Toán – Ngữ văn', 'category' => 'academic', 'priority' => 'normal',
                'body' => "Các lớp được chọn tham gia buổi ôn tập chuyên đề Toán – Ngữ văn vào chiều thứ Năm. Giáo viên bộ môn hướng dẫn, học sinh mang tài liệu đã phát.",
                'audience' => ['type' => 'class', 'class_ids' => $c, 'include_homeroom' => true]], 3, 0.55);
        }

        $recalled = $send(['title' => 'Thông báo đổi phòng thi (đã thu hồi do nhầm lịch)', 'category' => 'exam', 'priority' => 'normal',
            'body' => "Phòng thi môn Văn chuyển sang khu B. (Thông báo này gửi nhầm lịch và đã được thu hồi.)",
            'audience' => ['type' => 'grade', 'grades' => [11]]], 5, 0.2);

        // Hẹn giờ + nháp (không gửi)
        $send(['title' => 'Nhắc lịch họp phụ huynh học kỳ 2', 'category' => 'event', 'priority' => 'normal',
            'body' => "Nhà trường sẽ tổ chức họp phụ huynh cuối học kỳ. Thời gian và địa điểm sẽ thông báo chi tiết sau.",
            'audience' => ['type' => 'all_students', 'include_homeroom' => true], 'scheduled_at' => date('Y-m-d 07:30:00', strtotime('+1 day'))], 0, 0, 'schedule');
        $send(['title' => 'Triển khai khảo sát chất lượng đầu năm', 'category' => 'academic', 'priority' => 'normal',
            'body' => "Dự thảo: kế hoạch khảo sát chất lượng đầu năm cho khối 10. Chờ Ban Giám hiệu duyệt trước khi gửi.",
            'audience' => ['type' => 'grade', 'grades' => [10]]], 0, 0, 'draft');
        $send(['title' => 'Thông báo lịch tiêm chủng / khám sức khỏe định kỳ', 'category' => 'schedule', 'priority' => 'normal',
            'body' => "Dự thảo: nhà trường phối hợp trạm y tế tổ chức khám sức khỏe định kỳ cho học sinh. Cần chốt thời gian với y tế.",
            'audience' => ['type' => 'all_students']], 0, 0, 'draft');

        // ── 3. Cảnh báo học tập cá nhân + báo cáo GVCN (từ dữ liệu học lực thật) ──
        $alertIds = [];
        try {
            $ids = DB::table('ntc_learning_tracking')->where('school_year_id', $yearId)->where('semester', 3)->where('risk_level', 'high')->orderBy('school_rank', 'desc')->limit(25)->pluck('student_id')->all();
            if ($ids) { $r = $learning->sendAlerts($yearId, 3, $ids, true); $alertIds = $r['notice_ids'] ?? []; }
            $learning->sendHomeroomDigest($yearId, 3, $classes->pluck('id')->map(fn ($i) => (int) $i)->all());
            $this->command?->info('Đã tạo ' . count($alertIds) . ' cảnh báo học tập cá nhân và báo cáo cho GVCN.');
        } catch (\Throwable $e) {
            $this->command?->warn('Bỏ qua cảnh báo học lực: ' . $e->getMessage());
        }
        foreach (DB::table('ntc_notifications')->where('status', 'sent')->whereNotIn('id', array_keys($made))->pluck('id') as $id) {
            $made[(int) $id] = [mt_rand(0, 4), 0.35 + mt_rand(0, 50) / 100, 'send'];
        }

        // Thu hồi 1 thông báo
        $notices->recall($recalled);

        // ── 4. Lùi thời gian + giả lập đã đọc / xác nhận theo lớp ────────────────
        $classFactor = [];
        foreach ($classes as $c) $classFactor[(int) $c->id] = 0.55 + mt_rand(0, 55) / 100;   // lớp chăm đọc / lớp đọc chậm

        foreach ($made as $id => [$days, $rate, $mode]) {
            if ($mode !== 'send') continue;
            $n = DB::table('ntc_notifications')->where('id', $id)->first();
            if (! $n) continue;
            $sentAt = date('Y-m-d H:i:s', strtotime("-{$days} days -" . mt_rand(1, 9) . ' hours'));
            DB::table('ntc_notifications')->where('id', $id)->update(['sent_at' => $sentAt, 'created_at' => date('Y-m-d H:i:s', strtotime($sentAt) - 3600)]);
            if ($n->status === 'recalled' || $n->status === 'sent') {
                $rows = DB::table('ntc_recipients')->where('notification_id', $id)->get(['id', 'class_id', 'recipient_type']);
                $upd = [];
                foreach ($rows as $r) {
                    $p = min(0.99, $rate * ($classFactor[(int) $r->class_id] ?? 0.9) + ($r->recipient_type === 'teacher' ? 0.1 : 0));
                    $read = mt_rand(0, 1000) / 1000 < $p;
                    $readAt = $read ? date('Y-m-d H:i:s', strtotime($sentAt) + mt_rand(300, max(600, $days * 86400 - 3600))) : null;
                    $ack = $read && $n->require_ack && mt_rand(0, 100) < 72;
                    $upd[] = [$r->id, $sentAt, $readAt, $ack ? $readAt : null];
                }
                foreach (array_chunk($upd, 300) as $chunk) {
                    foreach ($chunk as [$rid, $del, $rd, $ak]) {
                        DB::table('ntc_recipients')->where('id', $rid)->update(['delivered_at' => $del, 'read_at' => $rd, 'ack_at' => $ak]);
                    }
                }
            }
        }
        // Một số thông báo có lần nhắc
        DB::table('ntc_notifications')->whereIn('id', array_slice(array_keys($made), 3, 2))->where('status', 'sent')->update(['remind_count' => 1, 'last_reminded_at' => date('Y-m-d H:i:s', strtotime('-1 day'))]);

        // Mặc định không đẩy vào hộp thông báo của học sinh thật
        if (! env('NTC_DEMO_PORTAL')) {
            DB::table('notifications')->where('type', 'like', 'notice:%')->delete();
        }

        $this->command?->info('Xong. Mở /admin/notifications để xem dữ liệu.');
    }

    private function syncLearningOnly(LearningService $learning): void
    {
        $years = DB::table('sm_enrollments')->select('school_year_id')->distinct()->pluck('school_year_id');
        foreach ($years as $y) {
            try { $learning->sync((int) $y); } catch (CatalogException) { /* năm chưa có điểm */ }
        }
        $this->command?->info('Đã đồng bộ lại học lực.');
    }
}
