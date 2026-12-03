<?php

namespace App\Services\Notices;

use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\DB;

/**
 * Cầu giao nhận cho Trung tâm thông báo Giáo vụ.
 *
 * Thông báo chính thức được lưu ở sm_nt_notices, nhưng mỗi cổng người dùng đọc từ một nơi khác:
 *   - Học sinh  : sm_hr_notices + sm_hr_notice_recipients  (trang /student/notifications)
 *   - Giáo viên : sm_nt_items  + sm_nt_state                (trang /teacher/notifications)
 *   - GVCN/cán bộ: sm_notifications + sm_notification_reads (trang /homeroom/notifications)
 * Dịch vụ này (1) giao thông báo đã gửi tới đúng các nơi trên, (2) đồng bộ thu hồi / khôi phục / nhắc lại,
 * (3) chép lượt đọc & xác nhận thật của người dùng ngược về sm_nt_reads để Giáo vụ theo dõi.
 * Chạy lặp lại bao nhiêu lần cũng an toàn (idempotent). Thông báo mẫu TB-DEMO-* không bao giờ được giao.
 * Phụ huynh: hệ thống chưa có trang thông báo cho phụ huynh nên chưa giao được.
 */
class AcademicNoticeDelivery
{
    private const HR_CAT = ['general' => 'general', 'study' => 'study', 'exam' => 'exam', 'meeting' => 'event', 'holiday' => 'event', 'fee' => 'fee', 'discipline' => 'discipline', 'policy' => 'general'];
    private const ITEM_KIND = ['exam' => 'exam', 'fee' => 'finance', 'meeting' => 'event', 'holiday' => 'event'];

    /** Gọi an toàn từ middleware / lệnh: không bao giờ làm hỏng request chính. */
    public static function sync(bool $force = false): void
    {
        if (! $force && ! Cache::add('av_delivery_sync', 1, 3)) {
            return;
        }
        try {
            (new self())->run();
        } catch (\Throwable $e) {
            report($e);
        }
    }

    private function now(): string
    {
        return now()->format('Y-m-d H:i:s');
    }

    private function yearId(): int
    {
        return (int) (DB::table('sm_school_years')->where('is_current', 1)->value('id') ?: DB::table('sm_school_years')->max('id'));
    }

    /** Mốc bật cầu giao nhận (lưu ở dòng notice_id = 0). Thông báo gửi trước mốc này KHÔNG bị đẩy ra cổng người dùng. */
    private function cutoff(): string
    {
        $c = DB::table('sm_av_notice_delivery')->where('notice_id', 0)->value('delivered_at');
        if (! $c) {
            $c = $this->now();
            DB::table('sm_av_notice_delivery')->insertOrIgnore(['notice_id' => 0, 'delivered_at' => $c]);
        }

        return (string) $c;
    }

    public function run(): void
    {
        $cut = $this->cutoff();
        $this->cleanOrphans();

        // 1) Thông báo đã gửi nhưng chưa được giao
        $fresh = DB::table('sm_nt_notices as n')->leftJoin('sm_av_notice_delivery as d', 'd.notice_id', '=', 'n.id')
            ->where('n.status', 'sent')->where('n.code', 'not like', 'TB-DEMO-%')->where('n.sent_at', '>=', $cut)->whereNull('d.id')->select('n.*')->get();
        foreach ($fresh as $n) {
            DB::transaction(fn () => $this->deliver($n));
        }

        // 2) Đồng bộ trạng thái (thu hồi / khôi phục / nhắc lại)
        $rows = DB::table('sm_av_notice_delivery as d')->join('sm_nt_notices as n', 'n.id', '=', 'd.notice_id')
            ->select('d.*', 'n.status as n_status', 'n.last_reminded_at as n_reminded', 'n.title', 'n.body', 'n.priority', 'n.category', 'n.to_teachers', 'n.to_staff', 'n.created_by_name')->get();
        foreach ($rows as $d) {
            if ($d->n_status === 'archived' && ! $d->archived) {
                DB::transaction(fn () => $this->revoke($d));
            } elseif ($d->n_status === 'sent' && $d->archived) {
                DB::transaction(fn () => $this->restore($d));
            } elseif ($d->n_status === 'sent' && $d->n_reminded && $d->n_reminded !== $d->last_reminded_at) {
                DB::transaction(fn () => $this->remind($d));
            }
        }

        // 3) Chép lượt đọc / xác nhận thật về sm_nt_reads
        $this->mirrorReads();
    }

    /* ---------------------- giao thông báo ---------------------- */

    private function classIdsFor($n, int $y): array
    {
        $ids = array_filter(array_map('intval', explode(',', (string) $n->class_ids)));
        $grades = array_filter(array_map('intval', explode(',', (string) $n->grades)));
        $q = DB::table('sm_classes')->where('school_year_id', $y);
        if ($ids) {
            $q->whereIn('id', $ids);
        } elseif ($grades) {
            $q->whereIn('grade', $grades);
        }

        return $q->pluck('id')->map(fn ($v) => (int) $v)->all();
    }

    private function bodyWithLinks($n): string
    {
        $body = (string) $n->body;
        $links = $n->links ? (json_decode((string) $n->links, true) ?: []) : [];
        foreach ($links as $l) {
            if (! empty($l['url'])) {
                $body .= "\n\n" . ($l['label'] ?? 'Liên kết') . ': ' . $l['url'];
            }
        }

        return $body;
    }

    private function deliver($n): void
    {
        $now = $this->now();
        $y = $this->yearId();
        $students = 0;
        $teachers = 0;
        $itemId = null;
        $notifId = null;

        // Học sinh: mỗi lớp 1 thông báo (cổng học sinh đọc theo lớp), người nhận = học sinh đang học lớp đó
        if ($n->to_students) {
            foreach ($this->classIdsFor($n, $y) as $cid) {
                $cnt = (int) DB::table('sm_enrollments')->where('class_id', $cid)->where('school_year_id', $y)->count();
                if ($cnt === 0) {
                    continue;
                }
                $hid = DB::table('sm_hr_notices')->insertGetId([
                    'school_year_id' => $y, 'class_id' => $cid, 'teacher_id' => 0, 'title' => mb_substr($n->title, 0, 160), 'body' => $this->bodyWithLinks($n),
                    'category' => self::HR_CAT[$n->category] ?? 'general', 'priority' => in_array($n->priority, ['normal', 'high', 'urgent'], true) ? $n->priority : 'normal',
                    'audience' => 'class', 'require_ack' => (int) $n->require_ack, 'deadline' => null, 'status' => 'sent', 'pinned' => (int) $n->pinned, 'archived' => 0,
                    'scheduled_at' => null, 'sent_at' => $n->sent_at ?: $now, 'created_at' => $now, 'updated_at' => $now,
                ]);
                DB::affectingStatement('INSERT INTO sm_hr_notice_recipients (notice_id, student_id, created_at) SELECT ?, e.student_id, ? FROM sm_enrollments e WHERE e.class_id = ? AND e.school_year_id = ?', [$hid, $now, $cid, $y]);
                DB::table('sm_av_notice_hr_map')->insertOrIgnore(['notice_id' => $n->id, 'hr_notice_id' => $hid]);
                $students += $cnt;
            }
        }

        // Giáo viên: hộp thư cổng giáo viên (audience 'all' = mọi giáo viên)
        if ($n->to_teachers) {
            $itemId = $this->createItem($n, $now);
            $teachers = (int) DB::table('sm_teachers')->count();
        }
        // GVCN / cán bộ: hộp thư /homeroom/notifications
        if ($n->to_teachers || $n->to_staff) {
            $notifId = $this->createNotif($n, $now);
        }

        DB::table('sm_av_notice_delivery')->insert([
            'notice_id' => $n->id, 'students' => $students, 'teachers' => $teachers, 'nt_item_id' => $itemId, 'notif_id' => $notifId,
            'archived' => 0, 'last_reminded_at' => $n->last_reminded_at, 'delivered_at' => $now,
        ]);
    }

    private function createItem($n, string $now): int
    {
        return (int) DB::table('sm_nt_items')->insertGetId([
            'kind' => self::ITEM_KIND[$n->category] ?? 'announcement', 'priority' => in_array($n->priority, ['normal', 'high', 'urgent'], true) ? $n->priority : 'normal',
            'title' => mb_substr($n->title, 0, 200), 'body' => $this->bodyWithLinks($n), 'link' => null, 'audience' => 'all', 'teacher_id' => null,
            'sender_id' => null, 'sender_name' => $n->created_by_name ?: 'Phòng Giáo vụ', 'sender_role' => 'academic', 'pinned' => (int) $n->pinned, 'status' => 'active',
            'due_at' => null, 'done_at' => null, 'expires_at' => $n->expires_at, 'created_at' => $now, 'updated_at' => $now,
        ]);
    }

    private function createNotif($n, string $now): int
    {
        return (int) DB::table('sm_notifications')->insertGetId([
            'title' => mb_substr($n->title, 0, 160), 'body' => $this->bodyWithLinks($n), 'type' => 'general', 'priority' => in_array($n->priority, ['high', 'urgent'], true) ? 'high' : 'normal',
            'audience' => $n->to_staff ? 'staff' : 'teachers', 'sender_id' => null, 'sender_name' => $n->created_by_name ?: 'Phòng Giáo vụ', 'created_at' => $now,
        ]);
    }

    /* ---------------------- thu hồi / khôi phục / nhắc lại ---------------------- */

    private function hrIds(int $noticeId): array
    {
        return DB::table('sm_av_notice_hr_map')->where('notice_id', $noticeId)->pluck('hr_notice_id')->all();
    }

    private function revoke($d): void
    {
        DB::table('sm_hr_notices')->whereIn('id', $this->hrIds($d->notice_id))->update(['archived' => 1, 'updated_at' => $this->now()]);
        if ($d->nt_item_id) {
            DB::table('sm_nt_items')->where('id', $d->nt_item_id)->update(['status' => 'revoked', 'updated_at' => $this->now()]);
        }
        if ($d->notif_id) {
            DB::table('sm_notification_reads')->where('notification_id', $d->notif_id)->delete();
            DB::table('sm_notifications')->where('id', $d->notif_id)->delete();
        }
        DB::table('sm_av_notice_delivery')->where('id', $d->id)->update(['archived' => 1, 'notif_id' => null]);
    }

    private function restore($d): void
    {
        $now = $this->now();
        DB::table('sm_hr_notices')->whereIn('id', $this->hrIds($d->notice_id))->update(['archived' => 0, 'updated_at' => $now]);
        if ($d->nt_item_id) {
            DB::table('sm_nt_items')->where('id', $d->nt_item_id)->update(['status' => 'active', 'updated_at' => $now]);
        }
        $notifId = null;
        if ($d->to_teachers || $d->to_staff) {
            $notifId = $this->createNotif((object) ['title' => $d->title, 'body' => $d->body, 'priority' => $d->priority, 'to_staff' => $d->to_staff, 'created_by_name' => $d->created_by_name, 'links' => null], $now);
        }
        DB::table('sm_av_notice_delivery')->where('id', $d->id)->update(['archived' => 0, 'notif_id' => $notifId]);
    }

    /** "Nhắc lại": đánh dấu nhắc cho học sinh chưa đọc, đưa mục của giáo viên lên đầu. */
    private function remind($d): void
    {
        $now = $this->now();
        $hr = $this->hrIds($d->notice_id);
        if ($hr) {
            DB::table('sm_hr_notice_recipients')->whereIn('notice_id', $hr)->whereNull('read_at')->update(['reminded_at' => $now, 'remind_count' => DB::raw('remind_count + 1')]);
        }
        if ($d->nt_item_id) {
            DB::table('sm_nt_items')->where('id', $d->nt_item_id)->update(['created_at' => $now, 'updated_at' => $now]);
            DB::table('sm_nt_state')->where('item_key', 'i:' . $d->nt_item_id)->update(['read_at' => null, 'updated_at' => $now]);
        }
        DB::table('sm_av_notice_delivery')->where('id', $d->id)->update(['last_reminded_at' => $d->n_reminded]);
    }

    private function cleanOrphans(): void
    {
        $orph = DB::table('sm_av_notice_delivery as d')->leftJoin('sm_nt_notices as n', 'n.id', '=', 'd.notice_id')->where('d.notice_id', '>', 0)->whereNull('n.id')->select('d.*')->get();
        foreach ($orph as $d) {
            DB::transaction(function () use ($d) {
                $hr = $this->hrIds($d->notice_id);
                if ($hr) {
                    DB::table('sm_hr_notice_recipients')->whereIn('notice_id', $hr)->delete();
                    DB::table('sm_hr_notices')->whereIn('id', $hr)->delete();
                }
                if ($d->nt_item_id) {
                    DB::table('sm_nt_state')->where('item_key', 'i:' . $d->nt_item_id)->delete();
                    DB::table('sm_nt_items')->where('id', $d->nt_item_id)->delete();
                }
                if ($d->notif_id) {
                    DB::table('sm_notification_reads')->where('notification_id', $d->notif_id)->delete();
                    DB::table('sm_notifications')->where('id', $d->notif_id)->delete();
                }
                DB::table('sm_av_notice_hr_map')->where('notice_id', $d->notice_id)->delete();
                DB::table('sm_av_notice_delivery')->where('id', $d->id)->delete();
            });
        }
    }

    /* ---------------------- chép lượt đọc về sm_nt_reads ---------------------- */

    private function mirrorReads(): void
    {
        // Phải ghi rõ tên bảng đích: bảng nguồn (sm_hr_notice_recipients / sm_nt_state / sm_notification_reads) cũng có cột read_at,
        // nếu viết trần MySQL báo lỗi 1052 "Column 'read_at' is ambiguous" và lượt đọc không bao giờ được chép về.
        $upd = ' ON DUPLICATE KEY UPDATE sm_nt_reads.read_at = COALESCE(sm_nt_reads.read_at, VALUES(read_at)), sm_nt_reads.ack_at = COALESCE(sm_nt_reads.ack_at, VALUES(ack_at))';
        $cols = 'INSERT INTO sm_nt_reads (notice_id, user_type, user_key, user_name, class_name, read_at, ack_at) ';

        // Học sinh (đọc / xác nhận trên /student/notifications)
        DB::statement($cols . "SELECT m.notice_id, 'student', s.code, s.full_name, c.name, r.read_at, r.ack_at
            FROM sm_av_notice_hr_map m
            JOIN sm_hr_notice_recipients r ON r.notice_id = m.hr_notice_id AND r.read_at IS NOT NULL
            JOIN sm_hr_notices h ON h.id = m.hr_notice_id
            JOIN sm_students s ON s.id = r.student_id
            JOIN sm_classes c ON c.id = h.class_id" . $upd);

        // Giáo viên đọc ở cổng giáo viên (sm_nt_state)
        DB::statement($cols . "SELECT d.notice_id, 'teacher', t.code, t.full_name, NULL, st.read_at, NULL
            FROM sm_av_notice_delivery d
            JOIN sm_nt_state st ON st.item_key = CONCAT('i:', d.nt_item_id) AND st.read_at IS NOT NULL
            JOIN sm_teachers t ON t.id = st.teacher_id
            WHERE d.nt_item_id IS NOT NULL AND d.archived = 0" . $upd);

        // GVCN đọc ở cổng chủ nhiệm (sm_notification_reads của tài khoản gắn với giáo viên)
        DB::statement($cols . "SELECT d.notice_id, 'teacher', t.code, t.full_name, NULL, nr.read_at, NULL
            FROM sm_av_notice_delivery d
            JOIN sm_notification_reads nr ON nr.notification_id = d.notif_id
            JOIN sm_staff_accounts a ON a.id = nr.user_id AND a.teacher_id IS NOT NULL
            JOIN sm_teachers t ON t.id = a.teacher_id
            WHERE d.notif_id IS NOT NULL AND d.archived = 0" . $upd);
    }
}
