<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;

/**
 * Phần bổ sung cho Trung tâm thông báo của Giáo vụ (/api/gv/an/...):
 *  - Hộp thư nội bộ (sm_notifications): lọc, đọc / chưa đọc, gắn sao, lưu trữ, xóa thông báo do mình gửi, tin nhanh.
 *  - Danh sách GVCN (mỗi lớp 1 GVCN) kèm số thông báo đang chờ đọc.
 *  - Danh sách học sinh của lớp kèm trạng thái đọc một thông báo (khi mở từ "Theo dõi đọc").
 * Phần soạn / gửi / theo dõi đọc dùng lại GvNoticeController (Trung tâm thông báo chung với Ban Giám hiệu).
 */
class AcademicNoticeHubController extends Controller
{
    private const TYPES = [
        'system' => 'Hệ thống', 'profile' => 'Hồ sơ HS', 'grade' => 'Điểm', 'schedule' => 'TKB / Lịch thi', 'fee' => 'Học phí',
        'general' => 'Chung', 'meeting' => 'Họp', 'exam' => 'Thi cử',
    ];
    private const AUD = [
        'staff' => 'Cán bộ / Giáo viên', 'teachers' => 'Giáo viên', 'teacher' => 'Giáo viên', 'homeroom' => 'Giáo viên chủ nhiệm',
        'homeroom_teacher' => 'Giáo viên chủ nhiệm', 'students' => 'Học sinh', 'all' => 'Toàn trường',
    ];

    private function who(Request $r): array
    {
        $s = (array) ($r->attributes->get('sm_staff') ?? []);

        return ['id' => (int) ($s['id'] ?? 0), 'name' => (string) ($s['name'] ?? $s['full_name'] ?? 'Giáo vụ')];
    }

    private function fail(string $msg, int $code = 422, array $errors = []): JsonResponse
    {
        return response()->json(['message' => $msg] + ($errors ? ['errors' => $errors] : []), $code);
    }

    private function yearId(): int
    {
        return (int) (DB::table('sm_school_years')->where('is_current', 1)->value('id') ?? DB::table('sm_school_years')->orderByDesc('id')->value('id') ?? 0);
    }

    /* ======================= HỘP THƯ ======================= */

    private function inboxBase(int $uid)
    {
        return DB::table('sm_notifications as n')
            ->whereNotIn('n.id', fn ($q) => $q->select('notif_id')->from('sm_av_notice_delivery')->whereNotNull('notif_id'))
            ->leftJoin('sm_notification_reads as r', fn ($j) => $j->on('r.notification_id', '=', 'n.id')->where('r.user_id', '=', $uid))
            ->leftJoin('sm_av_inbox_state as s', fn ($j) => $j->on('s.notification_id', '=', 'n.id')->where('s.user_id', '=', $uid));
    }

    public function inbox(Request $r): JsonResponse
    {
        $uid = $this->who($r)['id'];
        $status = (string) $r->query('status', 'all');
        $type = (string) $r->query('type', '');
        $q = trim((string) $r->query('q', ''));
        $priority = (string) $r->query('priority', '');
        $page = max(1, (int) $r->query('page', 1));
        $per = max(5, min(50, (int) $r->query('per', 15)));

        $filter = function ($b) use ($type, $q, $priority) {
            if ($type !== '') {
                $b->where('n.type', $type);
            }
            if ($priority !== '') {
                $b->where('n.priority', $priority);
            }
            if ($q !== '') {
                $like = '%' . str_replace(['%', '_'], ['\\%', '\\_'], mb_substr($q, 0, 80)) . '%';
                $b->where(fn ($w) => $w->where('n.title', 'like', $like)->orWhere('n.body', 'like', $like)->orWhere('n.sender_name', 'like', $like));
            }

            return $b;
        };
        $base = fn () => $filter($this->inboxBase($uid));

        $counts = [
            'all' => (clone $base())->whereNull('s.archived_at')->count(),
            'unread' => (clone $base())->whereNull('s.archived_at')->whereNull('r.id')->count(),
            'read' => (clone $base())->whereNull('s.archived_at')->whereNotNull('r.id')->count(),
            'sent' => $uid > 0 ? (clone $base())->where('n.sender_id', $uid)->count() : 0,
            'starred' => (clone $base())->where('s.starred', 1)->count(),
            'archived' => (clone $base())->whereNotNull('s.archived_at')->count(),
        ];

        $list = $base();
        match ($status) {
            'unread' => $list->whereNull('s.archived_at')->whereNull('r.id'),
            'read' => $list->whereNull('s.archived_at')->whereNotNull('r.id'),
            'sent' => $list->where('n.sender_id', $uid ?: -1),
            'starred' => $list->where('s.starred', 1),
            'archived' => $list->whereNotNull('s.archived_at'),
            default => $list->whereNull('s.archived_at'),
        };
        $total = (clone $list)->count();
        $rows = $list->orderByDesc('n.created_at')->orderByDesc('n.id')->forPage($page, $per)
            ->get(['n.id', 'n.title', 'n.body', 'n.type', 'n.priority', 'n.audience', 'n.sender_id', 'n.sender_name', 'n.created_at', 'r.read_at', 's.starred', 's.archived_at']);

        $items = $rows->map(fn ($n) => [
            'id' => (int) $n->id, 'title' => $n->title, 'body' => $n->body, 'type' => $n->type, 'type_label' => self::TYPES[$n->type] ?? $n->type,
            'priority' => $n->priority, 'audience' => $n->audience, 'audience_label' => self::AUD[$n->audience] ?? $n->audience,
            'sender_name' => $n->sender_name ?: 'Hệ thống', 'created_at' => $n->created_at,
            'is_read' => $n->read_at !== null, 'read_at' => $n->read_at, 'starred' => (bool) $n->starred, 'archived' => $n->archived_at !== null,
            'direction' => $uid > 0 && (int) $n->sender_id === $uid ? 'out' : 'in',
        ])->all();

        return response()->json([
            'data' => $items, 'counts' => $counts, 'types' => collect(self::TYPES)->map(fn ($l, $k) => ['key' => $k, 'label' => $l])->values(),
            'meta' => ['total' => $total, 'page' => $page, 'per' => $per, 'pages' => max(1, (int) ceil($total / $per))],
        ]);
    }

    public function inboxRead(Request $r, int $id): JsonResponse
    {
        $uid = $this->who($r)['id'];
        if ($uid <= 0 || ! DB::table('sm_notifications')->where('id', $id)->exists()) {
            return $this->fail('Không tìm thấy thông báo.', 404);
        }
        DB::table('sm_notification_reads')->updateOrInsert(['notification_id' => $id, 'user_id' => $uid], ['read_at' => now()]);

        return response()->json(['message' => 'Đã đánh dấu đã đọc.']);
    }

    public function inboxUnread(Request $r, int $id): JsonResponse
    {
        $uid = $this->who($r)['id'];
        DB::table('sm_notification_reads')->where('notification_id', $id)->where('user_id', $uid)->delete();

        return response()->json(['message' => 'Đã đánh dấu chưa đọc.']);
    }

    public function inboxReadAll(Request $r): JsonResponse
    {
        $uid = $this->who($r)['id'];
        if ($uid <= 0) {
            return $this->fail('Chưa đăng nhập.', 401);
        }
        $n = DB::affectingStatement(
            'INSERT IGNORE INTO sm_notification_reads (notification_id, user_id, read_at) SELECT n.id, ?, ? FROM sm_notifications n LEFT JOIN sm_notification_reads r ON r.notification_id = n.id AND r.user_id = ? WHERE r.id IS NULL',
            [$uid, now(), $uid]
        );

        return response()->json(['message' => $n > 0 ? "Đã đánh dấu đã đọc $n thông báo." : 'Không còn thông báo chưa đọc.', 'data' => ['marked' => $n]]);
    }

    private function state(Request $r, int $id, array $set): JsonResponse
    {
        $uid = $this->who($r)['id'];
        if ($uid <= 0 || ! DB::table('sm_notifications')->where('id', $id)->exists()) {
            return $this->fail('Không tìm thấy thông báo.', 404);
        }
        DB::table('sm_av_inbox_state')->updateOrInsert(['user_id' => $uid, 'notification_id' => $id], $set + ['updated_at' => now()]);

        return response()->json(['message' => 'ok']);
    }

    public function inboxStar(Request $r, int $id): JsonResponse
    {
        return $this->state($r, $id, ['starred' => $r->boolean('starred') ? 1 : 0]);
    }

    public function inboxArchive(Request $r, int $id): JsonResponse
    {
        return $this->state($r, $id, ['archived_at' => $r->boolean('archived') ? now() : null]);
    }

    public function inboxDestroy(Request $r, int $id): JsonResponse
    {
        $uid = $this->who($r)['id'];
        $n = $uid > 0 ? DB::table('sm_notifications')->where('id', $id)->where('sender_id', $uid)->delete() : 0;
        if (! $n) {
            return $this->fail('Bạn chỉ xóa được thông báo do chính mình gửi. Với thông báo của người khác, hãy dùng "Lưu trữ" để ẩn khỏi hộp thư của bạn.', 403);
        }
        DB::table('sm_av_inbox_state')->where('notification_id', $id)->delete();

        return response()->json(['message' => 'Đã xóa thông báo.']);
    }

    /** Tin nhanh nội bộ: đẩy thẳng vào hộp thư của GVCN / giáo viên / cán bộ (cổng giáo viên + cổng chủ nhiệm) (không cần soạn đầy đủ). */
    public function quickSend(Request $r): JsonResponse
    {
        $d = $r->validate([
            'title' => ['required', 'string', 'min:3', 'max:120'],
            'body' => ['required', 'string', 'min:3', 'max:2000'],
            'audience' => ['required', 'in:staff,teachers,homeroom'],
            'type' => ['nullable', 'string', 'max:32'],
            'priority' => ['nullable', 'in:normal,high'],
        ], [
            'title.required' => 'Vui lòng nhập tiêu đề.', 'title.min' => 'Tiêu đề tối thiểu 3 ký tự.', 'body.required' => 'Vui lòng nhập nội dung.',
            'body.min' => 'Nội dung tối thiểu 3 ký tự.', 'audience.in' => 'Đối tượng nhận không hợp lệ.',
        ]);
        $type = isset(self::TYPES[$d['type'] ?? '']) ? $d['type'] : 'general';
        $w = $this->who($r);
        $id = DB::table('sm_notifications')->insertGetId([
            'title' => $d['title'], 'body' => $d['body'], 'type' => $type, 'priority' => $d['priority'] ?? 'normal', 'audience' => $d['audience'],
            'sender_id' => $w['id'] ?: null, 'sender_name' => $w['name'], 'created_at' => now(),
        ]);
        $y = $this->yearId();
        $teachers = (int) DB::table('sm_teachers')->count();
        $homeIds = DB::table('sm_classes')->where('school_year_id', $y)->whereNotNull('homeroom_teacher_id')->distinct()->pluck('homeroom_teacher_id')->all();
        $n = $d['audience'] === 'homeroom' ? count($homeIds) : $teachers;

        // Cổng giáo viên (/teacher/notifications) đọc từ sm_nt_items: GVCN → từng người; giáo viên / cán bộ → tất cả
        $now = now()->format('Y-m-d H:i:s');
        $item = [
            'kind' => 'announcement', 'priority' => $d['priority'] ?? 'normal', 'title' => $d['title'], 'body' => $d['body'], 'link' => null,
            'sender_id' => null, 'sender_name' => $w['name'], 'sender_role' => 'academic', 'pinned' => 0, 'status' => 'active', 'created_at' => $now, 'updated_at' => $now,
        ];
        if ($d['audience'] === 'homeroom') {
            foreach ($homeIds as $tid) {
                DB::table('sm_nt_items')->insert($item + ['audience' => 'teacher', 'teacher_id' => (int) $tid]);
            }
        } else {
            DB::table('sm_nt_items')->insert($item + ['audience' => 'all', 'teacher_id' => null]);
        }

        return response()->json(['message' => "Đã gửi tin nhanh tới $n người nhận.", 'data' => ['id' => $id, 'recipients' => $n]], 201);
    }

    /* ======================= GVCN & LỚP ======================= */

    /** 1 dòng / lớp có GVCN: giáo viên, lớp, sĩ số, và số thông báo (gửi tới giáo viên, 30 ngày qua) mà giáo viên này chưa đọc. */
    public function homeroom(): JsonResponse
    {
        $y = $this->yearId();
        $classes = DB::table('sm_classes as c')
            ->join('sm_teachers as t', 't.id', '=', 'c.homeroom_teacher_id')
            ->leftJoin('sm_staff_accounts as a', fn ($j) => $j->on('a.teacher_id', '=', 't.id')->where('a.role', '=', 'homeroom_teacher'))
            ->where('c.school_year_id', $y)
            ->orderBy('c.grade')->orderBy('c.name')
            ->get(['c.id as class_id', 'c.name as class_name', 'c.grade', 'c.room', 't.id as tid', 't.code', 't.full_name', 't.gender', 't.phone', 't.email', 'a.last_login_at', 'a.id as account_id']);

        $sizes = DB::table('sm_enrollments')->where('school_year_id', $y)->groupBy('class_id')->selectRaw('class_id, COUNT(*) n')->pluck('n', 'class_id');
        $since = now()->subDays(30)->format('Y-m-d H:i:s');
        $notices = DB::table('sm_nt_notices')->where('status', 'sent')->where('to_teachers', 1)->where('sent_at', '>=', $since)->orderByDesc('sent_at')->get(['id', 'title', 'sent_at', 'priority']);
        $nids = $notices->pluck('id')->all();
        $reads = $nids ? DB::table('sm_nt_reads')->where('user_type', 'teacher')->whereIn('notice_id', $nids)->get(['notice_id', 'user_key', 'read_at']) : collect();
        $readSet = [];
        $last = [];
        foreach ($reads as $x) {
            $readSet[$x->user_key][$x->notice_id] = true;
            if (! isset($last[$x->user_key]) || $x->read_at > $last[$x->user_key]) {
                $last[$x->user_key] = $x->read_at;
            }
        }

        $rows = $classes->map(function ($c) use ($sizes, $notices, $readSet, $last) {
            $unread = $notices->filter(fn ($n) => ! isset($readSet[$c->code][$n->id]));

            return [
                'teacher_id' => (int) $c->tid, 'code' => $c->code, 'name' => $c->full_name, 'gender' => $c->gender, 'phone' => $c->phone, 'email' => $c->email,
                'class_id' => (int) $c->class_id, 'class_name' => $c->class_name, 'grade' => (int) $c->grade, 'room' => $c->room,
                'students' => (int) ($sizes[$c->class_id] ?? 0),
                'has_account' => $c->account_id !== null, 'last_login_at' => $c->last_login_at,
                'pending' => $unread->count(), 'pending_titles' => $unread->take(3)->pluck('title')->values()->all(),
                'last_read_at' => $last[$c->code] ?? null,
            ];
        })->values();

        return response()->json(['data' => [
            'summary' => [
                'homeroom' => $rows->count(), 'students' => (int) $rows->sum('students'), 'teachers_total' => (int) DB::table('sm_teachers')->count(),
                'with_pending' => $rows->where('pending', '>', 0)->count(), 'notices_considered' => $notices->count(),
                'no_account' => $rows->where('has_account', false)->count(),
            ],
            'rows' => $rows,
        ]]);
    }

    /** Học sinh của một lớp; nếu truyền notice_id thì kèm trạng thái đã đọc của học sinh và phụ huynh. */
    public function roster(Request $r, int $id): JsonResponse
    {
        $cls = DB::table('sm_classes as c')->leftJoin('sm_teachers as t', 't.id', '=', 'c.homeroom_teacher_id')
            ->where('c.id', $id)->first(['c.id', 'c.name', 'c.grade', 'c.room', 'c.school_year_id', 't.full_name as homeroom', 't.phone as homeroom_phone']);
        if (! $cls) {
            return $this->fail('Không tìm thấy lớp.', 404);
        }
        $students = DB::table('sm_enrollments as e')->join('sm_students as s', 's.id', '=', 'e.student_id')
            ->where('e.class_id', $id)->where('e.school_year_id', $cls->school_year_id)->orderBy('s.full_name')
            ->get(['s.id', 's.code', 's.full_name', 's.gender', 's.birth_date']);
        $nid = (int) $r->query('notice_id', 0);
        $sr = [];
        $pr = [];
        if ($nid > 0) {
            foreach (DB::table('sm_nt_reads')->where('notice_id', $nid)->whereIn('user_type', ['student', 'parent'])->where('class_name', $cls->name)->get(['user_type', 'user_key', 'read_at', 'ack_at']) as $x) {
                if ($x->user_type === 'student') {
                    $sr[$x->user_key] = $x;
                } else {
                    $pr[$x->user_key] = $x;
                }
            }
        }

        return response()->json(['data' => [
            'class' => ['id' => (int) $cls->id, 'name' => $cls->name, 'grade' => (int) $cls->grade, 'room' => $cls->room, 'homeroom' => $cls->homeroom, 'homeroom_phone' => $cls->homeroom_phone],
            'students' => $students->map(fn ($s) => [
                'id' => (int) $s->id, 'code' => $s->code, 'name' => $s->full_name, 'gender' => $s->gender, 'birth_date' => $s->birth_date,
                'student_read' => isset($sr[$s->code]), 'student_read_at' => $sr[$s->code]->read_at ?? null, 'student_ack' => ! empty($sr[$s->code]->ack_at ?? null),
                'parent_read' => isset($pr[$s->code]), 'parent_read_at' => $pr[$s->code]->read_at ?? null, 'parent_ack' => ! empty($pr[$s->code]->ack_at ?? null),
            ])->values(),
        ]]);
    }
}
