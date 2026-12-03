<?php

namespace Database\Seeders;

use Illuminate\Database\Seeder;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;
use Illuminate\Support\Str;

/**
 * Nạp tin nhắn liên hệ cho trang "Liên hệ & Hỗ trợ" (Giáo vụ) dựa trên DỮ LIỆU THẬT của trường:
 *  - người gửi là phụ huynh của các học sinh thật (tên, mã, lớp, môn học lấy từ sm_students / sm_enrollments / sm_classes / sm_subjects),
 *  - tin về học tập / học phí / cổng thông tin được CHUYỂN cho đúng giáo viên chủ nhiệm của lớp đó (tài khoản cn0001–cn0018),
 *  - phần còn lại giao cho tài khoản Giáo vụ; có tin mới, đang xử lý, đã trả lời, quá hạn và spam để các thẻ số liệu, biểu đồ, báo cáo có dữ liệu.
 * Số điện thoại / email là dữ liệu giả lập (hệ thống chưa lưu thông tin liên lạc phụ huynh). Mọi dòng nạp vào có ip = 'seed-demo' để dễ xóa.
 * Chạy lại an toàn: nếu đã nạp rồi thì bỏ qua.
 *
 *   php artisan db:seed --class=ContactRealDataSeeder
 * Xóa dữ liệu đã nạp (SQL):  DELETE e FROM sm_contact_events e JOIN sm_contacts c ON c.id = e.contact_id WHERE c.ip = 'seed-demo';  DELETE FROM sm_contacts WHERE ip = 'seed-demo';
 */
class ContactRealDataSeeder extends Seeder
{
    private const N = 96;

    public function run(): void
    {
        if (! Schema::hasTable('sm_contacts') || ! Schema::hasTable('sm_contact_events')) {
            $this->command?->error('Thiếu bảng sm_contacts / sm_contact_events.');

            return;
        }
        if (DB::table('sm_contacts')->where('ip', 'seed-demo')->exists()) {
            $this->command?->warn('Đã nạp dữ liệu liên hệ trước đó (ip = seed-demo). Bỏ qua.');

            return;
        }

        $year = DB::table('sm_school_years')->where('is_current', 1)->orderByDesc('id')->value('id') ?? DB::table('sm_school_years')->max('id');
        $students = DB::select(
            'SELECT st.id, st.code, st.full_name, c.name AS class_name, c.grade, ht.full_name AS gvcn,
                    (SELECT sa.username FROM sm_staff_accounts sa WHERE sa.teacher_id = c.homeroom_teacher_id AND sa.role = "homeroom_teacher" AND sa.status = "active" LIMIT 1) AS gvcn_account
             FROM sm_students st JOIN sm_enrollments e ON e.student_id = st.id AND e.school_year_id = ?
             JOIN sm_classes c ON c.id = e.class_id LEFT JOIN sm_teachers ht ON ht.id = c.homeroom_teacher_id ORDER BY st.id', [$year]);
        if (! $students) {
            $this->command?->error('Chưa có học sinh trong năm học hiện tại.');

            return;
        }
        $subjects = array_column(DB::select('SELECT name FROM sm_subjects WHERE status = "active" ORDER BY sort_order'), 'name') ?: ['Toán', 'Ngữ văn', 'Tiếng Anh'];
        $academics = DB::select('SELECT username, full_name FROM sm_staff_accounts WHERE role = "academic" AND status = "active" ORDER BY id');
        if (! $academics) {
            $this->command?->error('Chưa có tài khoản Giáo vụ (role academic).');

            return;
        }

        mt_srand(20261130);
        $pick = fn (array $a) => $a[mt_rand(0, count($a) - 1)];
        $middle = ['Văn Hùng', 'Thị Lan', 'Minh Tuấn', 'Thị Hoa', 'Quốc Bảo', 'Thị Mai', 'Văn Nam', 'Thị Hương', 'Đức Thành', 'Thị Thu', 'Hữu Phước', 'Thị Ngọc'];
        $surnames = ['Nguyễn', 'Trần', 'Lê', 'Phạm', 'Hoàng', 'Vũ', 'Đặng', 'Bùi', 'Đỗ', 'Ngô'];

        $topics = [
            'Tuyển sinh' => [
                'Nhà trường cho tôi hỏi năm học tới tuyển bao nhiêu lớp 10 và điểm chuẩn năm ngoái là bao nhiêu ạ?',
                'Con tôi học lớp 9 chuẩn bị thi vào lớp 10. Xin hỏi hồ sơ nhập học gồm những giấy tờ gì và nộp ở đâu?',
                'Gia đình tôi muốn xin chuyển trường cho con sang lớp {grade} của trường. Xin hướng dẫn thủ tục và hồ sơ cần chuẩn bị.',
                'Em muốn đăng ký xét tuyển nguyện vọng 2, xin cho biết thời hạn nộp hồ sơ đến ngày nào ạ?',
            ],
            'Học phí' => [
                'Tôi là phụ huynh em {hs} lớp {lop}. Xin cho biết các khoản phải đóng học kỳ này và hạn nộp.',
                'Con tôi ({hs}, lớp {lop}) thuộc diện miễn giảm học phí, xin hướng dẫn nộp giấy tờ xác nhận.',
                'Tôi đã chuyển khoản học phí cho em {hs} lớp {lop} nhưng hệ thống chưa ghi nhận. Nhờ nhà trường kiểm tra giúp.',
                'Xin gia hạn nộp học phí của em {hs} (lớp {lop}) thêm 2 tuần do hoàn cảnh gia đình khó khăn.',
            ],
            'Học tập' => [
                'Xin nhà trường cho biết điểm môn {mon} của em {hs} lớp {lop}, con cho biết có điểm chưa đúng.',
                'Con tôi {hs} lớp {lop} dạo này học yếu môn {mon}, xin phép gặp giáo viên bộ môn để trao đổi.',
                'Tôi xin phép cho con {hs} lớp {lop} nghỉ học 2 ngày do ốm, xin gửi lời đến giáo viên chủ nhiệm.',
                'Em {hs} (lớp {lop}) hôm qua vắng có phép nhưng hệ thống ghi vắng không phép, nhờ điều chỉnh giúp.',
                'Xin phúc khảo bài kiểm tra môn {mon} của em {hs} (lớp {lop}) vì điểm chưa phản ánh đúng bài làm.',
            ],
            'Cổng thông tin' => [
                'Em {hs} (mã {ma}) quên mật khẩu tài khoản học sinh, nhờ nhà trường cấp lại.',
                'Phụ huynh không xem được thời khóa biểu của con ({hs}, lớp {lop}) trên cổng thông tin, trang báo lỗi.',
                'Tôi muốn cập nhật số điện thoại liên hệ của phụ huynh em {hs} lớp {lop}.',
            ],
            'Khác' => [
                'Nhà trường cho tôi hỏi lịch họp phụ huynh đầu năm và địa điểm họp.',
                'Cảm ơn thầy cô giáo chủ nhiệm lớp {lop} đã quan tâm, giúp đỡ em {hs} trong thời gian qua.',
                'Tôi muốn đăng ký ăn bán trú cho em {hs} lớp {lop}, xin hướng dẫn thủ tục.',
            ],
        ];
        $spam = ['Cho vay tiền nhanh lãi suất thấp, liên hệ Zalo 0900000000 để được tư vấn ngay.', 'Dịch vụ tăng like, tăng follow giá rẻ – uy tín. Truy cập link để nhận ưu đãi.'];
        $replies = [
            'Tuyển sinh' => 'Chào anh/chị, nhà trường đã nhận được câu hỏi. Thông tin tuyển sinh và danh mục hồ sơ được đăng tại mục Tuyển sinh trên website; cần hỗ trợ thêm, anh/chị liên hệ phòng Giáo vụ trong giờ hành chính.',
            'Học phí' => 'Chào anh/chị, bộ phận Kế toán đã kiểm tra và ghi nhận đề nghị của anh/chị. Anh/chị có thể xem chi tiết các khoản thu trong mục Học phí trên cổng học sinh.',
            'Học tập' => 'Chào anh/chị, tôi đã trao đổi với giáo viên bộ môn và sẽ liên hệ lại anh/chị trong tuần này. Xin cảm ơn sự quan tâm của gia đình.',
            'Cổng thông tin' => 'Nhà trường đã hỗ trợ xử lý tài khoản. Anh/chị hoặc em vui lòng đăng nhập lại và đổi mật khẩu ngay sau khi đăng nhập.',
            'Khác' => 'Nhà trường cảm ơn phản hồi của anh/chị và đã ghi nhận. Mọi thông tin mới sẽ được thông báo trên website và cổng thông tin.',
        ];
        $channels = ['Điện thoại', 'Email', 'Zalo'];

        $now = time();
        $events = [];
        $made = ['new' => 0, 'working' => 0, 'done' => 0, 'spam' => 0, 'gvcn' => 0];

        for ($i = 0; $i < self::N; $i++) {
            $daysAgo = (int) floor(pow(mt_rand(0, 1000) / 1000, 1.6) * 30);
            $ts = strtotime(date('Y-m-d', $now - $daysAgo * 86400) . sprintf(' %02d:%02d:00', mt_rand(7, 17), mt_rand(0, 59)));
            if ($ts > $now - 600) {
                $ts = $now - mt_rand(600, 7200);
            }
            $isSpam = mt_rand(1, 100) <= 4;
            $topic = $isSpam ? 'Khác' : $pick(['Tuyển sinh', 'Học phí', 'Học tập', 'Học tập', 'Cổng thông tin', 'Khác']);
            $s = $students[mt_rand(0, count($students) - 1)];
            $surname = strtok($s->full_name, ' ');
            $applicant = $topic === 'Tuyển sinh';
            $name = $isSpam ? 'Khách ẩn danh' : ($applicant ? $pick($surnames) . ' ' . $pick($middle) : $surname . ' ' . $pick($middle));
            $msg = $isSpam ? $pick($spam) : str_replace(['{hs}', '{lop}', '{ma}', '{mon}', '{grade}'], [$s->full_name, $s->class_name, $s->code, $pick($subjects), $pick([10, 11, 12])], $pick($topics[$topic]));
            $phone = '09' . str_pad((string) (crc32($name . $i) % 100000000), 8, '0', STR_PAD_LEFT);
            $email = Str::slug($name, '') . ($i % 7) . '@gmail.com';

            // Trạng thái theo độ tuổi của tin
            $age = $now - $ts;
            $r = mt_rand(1, 100);
            if ($isSpam) {
                $status = 'spam';
            } elseif ($age > 3 * 86400) {
                $status = $r <= 82 ? 'done' : ($r <= 92 ? 'working' : 'new');
            } else {
                $status = $r <= 38 ? 'new' : ($r <= 72 ? 'working' : 'done');
            }

            // Phân công: tin gắn với học sinh → 55% chuyển cho đúng GVCN; còn lại cho Giáo vụ
            $assigned = null;
            $toGvcn = false;
            if ($status !== 'new' && $status !== 'spam') {
                if (! $applicant && $s->gvcn_account && mt_rand(1, 100) <= 55) {
                    $assigned = $s->gvcn_account;
                    $toGvcn = true;
                } else {
                    $assigned = $pick($academics)->username;
                }
            } elseif ($status === 'new' && mt_rand(1, 100) <= 15) {
                $assigned = $pick($academics)->username;
            }
            $acad = null;
            foreach ($academics as $a) {
                if ($a->username === $assigned) {
                    $acad = $a;
                }
            }
            $actor = $acad ?: $academics[0];

            $first = null;
            $closed = null;
            if ($status === 'done') {
                $delay = mt_rand(1, 100) <= 85 ? mt_rand(15, 20 * 60) : mt_rand(25 * 60, 40 * 60);
                $first = $ts + $delay * 60;
                $closed = $first;
            } elseif ($status === 'working') {
                $first = mt_rand(1, 100) <= 40 ? $ts + mt_rand(20, 600) * 60 : null;
            }
            if ($first && $first > $now) {
                $first = $now - 300;
                $closed = $closed ? $first : null;
            }
            $fmt = fn (?int $t) => $t ? date('Y-m-d H:i:s', $t) : null;
            $upd = max($ts, $first ?: 0, $closed ?: 0);

            $id = DB::table('sm_contacts')->insertGetId([
                'full_name' => $name, 'phone' => $phone, 'email' => $email, 'topic' => $topic, 'message' => $msg, 'status' => $status,
                'priority' => mt_rand(1, 100) <= 10 ? 1 : 0, 'is_starred' => mt_rand(1, 100) <= 8 ? 1 : 0, 'assigned_to' => $assigned, 'ip' => 'seed-demo',
                'created_at' => $fmt($ts), 'first_response_at' => $fmt($first), 'closed_at' => $fmt($closed), 'updated_at' => $fmt($upd),
            ]);
            $made[$status]++;

            if ($assigned) {
                $at = $ts + mt_rand(5, 90) * 60;
                $events[] = [$id, 'assign', null, $toGvcn ? "Chuyển cho GVCN {$s->gvcn} (lớp {$s->class_name}, tài khoản {$assigned})" : "Giao cho {$acad->full_name}", $actor->username, $actor->full_name, $fmt(min($at, $now))];
                if ($toGvcn) {
                    $made['gvcn']++;
                }
            }
            if ($status === 'working' && mt_rand(1, 100) <= 50) {
                $events[] = [$id, 'note', null, $pick(['Đã gọi điện cho phụ huynh, hẹn gặp trực tiếp.', 'Đang chờ giáo viên bộ môn phản hồi.', 'Đã chuyển yêu cầu sang bộ phận liên quan.']), $actor->username, $actor->full_name, $fmt(min($ts + mt_rand(30, 400) * 60, $now))];
            }
            if ($status === 'done' && $first) {
                $who = $toGvcn ? [$assigned, 'GVCN ' . $s->gvcn] : [$actor->username, $actor->full_name];
                $events[] = [$id, 'reply', $pick($channels), str_replace('{lop}', $s->class_name, $replies[$topic]), $who[0], $who[1], $fmt($first)];
            }
            if ($status === 'spam') {
                $events[] = [$id, 'status', null, 'Đánh dấu thư rác', $actor->username, $actor->full_name, $fmt(min($ts + 900, $now))];
            }
        }

        foreach (array_chunk($events, 100) as $chunk) {
            DB::table('sm_contact_events')->insert(array_map(fn ($e) => ['contact_id' => $e[0], 'kind' => $e[1], 'channel' => $e[2], 'body' => mb_substr($e[3], 0, 2000), 'actor' => mb_substr($e[4], 0, 30), 'actor_name' => mb_substr($e[5], 0, 80), 'created_at' => $e[6]], $chunk));
        }
        $this->command?->info('Đã nạp ' . self::N . " tin nhắn: mới {$made['new']}, đang xử lý {$made['working']}, đã trả lời {$made['done']}, spam {$made['spam']}; trong đó {$made['gvcn']} tin chuyển cho GVCN. Nhật ký xử lý: " . count($events) . ' mục.');
    }
}
