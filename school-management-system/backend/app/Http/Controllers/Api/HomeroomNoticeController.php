<?php

namespace App\Http\Controllers\Api;

use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;
use Illuminate\Support\Facades\Validator;
use Illuminate\Support\Str;
use Illuminate\Validation\ValidationException;

/**
 * Module "Thông báo" của Giáo viên chủ nhiệm (/homeroom/notifications).
 * Mỗi giáo viên chủ nhiệm chỉ thao tác với thông báo và học sinh của lớp mình chủ nhiệm
 * trong năm học hiện tại.
 * Bảng dùng: sm_hr_notices, sm_hr_notice_recipients, sm_hr_notice_templates (07_homeroom_notifications.sql)
 *            + sm_notifications / sm_notification_reads (hộp thư từ nhà trường)
 *            + sm_enrollments, sm_students, sm_att_records, sm_att_leaves, sm_grades, sm_hr_flags,
 *              sm_hr_contact_logs (dữ liệu để tạo nhắc việc tự động).
 * Thông báo hẹn giờ được gửi tự động ngay khi giáo viên mở trang (không cần cron).
 */
class HomeroomNoticeController extends LessonAttendanceStaffController
{
    private const CATS = ['general', 'study', 'attendance', 'exam', 'event', 'fee', 'discipline', 'health'];
    private const PRIOS = ['normal', 'important', 'urgent'];
    private const AUDS = ['class', 'selected', 'flagged', 'low_att', 'weak'];
    private const INBOX_AUDIENCES = ['all', 'staff', 'teacher', 'teachers', 'homeroom', 'homeroom_teacher'];

    /* ================= Ngữ cảnh & kiểm tra quyền ================= */

    private function hnCtx(Request $r): array
    {
        $st = $this->staff($r);
        abort_unless(
            in_array($st->role, ['teacher', 'homeroom_teacher'], true) && (int) ($st->teacher_id ?? 0) > 0,
            403,
            'Tài khoản này chưa được liên kết với giáo viên.'
        );
        foreach (['sm_hr_notices', 'sm_hr_notice_recipients', 'sm_hr_notice_templates'] as $tb) {
            abort_unless(Schema::hasTable($tb), 503, 'Chưa tạo bảng ' . $tb . '. Hãy chạy file backend/database/sql/07_homeroom_notifications.sql trong HeidiSQL.');
        }
        $tid = (int) $st->teacher_id;
        $year = DB::table('sm_school_years')->where('is_current', 1)->first(['id', 'label']);
        abort_unless($year, 404, 'Chưa có năm học hiện tại.');
        $cls = DB::table('sm_classes')->where('homeroom_teacher_id', $tid)->where('school_year_id', $year->id)->first(['id', 'name', 'grade']);
        abort_unless($cls, 404, 'Bạn không phải giáo viên chủ nhiệm lớp nào trong năm học hiện tại.');
        $tname = DB::table('sm_teachers')->where('id', $tid)->value('full_name');

        $c = [
            'uid' => (int) ($st->id ?? 0), 'tid' => $tid, 'tname' => $tname ?: '',
            'sy' => (int) $year->id, 'year' => $year->label,
            'class' => $cls, 'cid' => (int) $cls->id,
        ];
        $this->hnDispatchDue($c);

        return $c;
    }

    private function hnClassIds(array $c): array
    {
        return DB::table('sm_enrollments')->where('class_id', $c['cid'])->where('school_year_id', $c['sy'])
            ->pluck('student_id')->map(fn ($v) => (int) $v)->all();
    }

    private function hnNoticeRow(array $c, int $id)
    {
        $n = DB::table('sm_hr_notices')->where('id', $id)->where('class_id', $c['cid'])->where('school_year_id', $c['sy'])->first();
        abort_unless($n, 404, 'Không tìm thấy thông báo này trong lớp bạn chủ nhiệm.');
        return $n;
    }

    private function hnFail(string $field, string $msg): void
    {
        throw ValidationException::withMessages([$field => [$msg]]);
    }

    /* ================= Học sinh theo nhóm đối tượng ================= */

    /** Danh sách id học sinh của lớp thuộc nhóm đối tượng. */
    private function hnResolveAudience(array $c, string $aud, array $selected = []): array
    {
        $all = $this->hnClassIds($c);
        if (!$all) return [];

        if ($aud === 'selected') {
            return array_values(array_intersect($all, array_map('intval', $selected)));
        }
        if ($aud === 'flagged') {
            if (!Schema::hasTable('sm_hr_flags')) return [];
            $ids = DB::table('sm_hr_flags')->where('school_year_id', $c['sy'])->where('class_id', $c['cid'])->where('status', 'active')
                ->pluck('student_id')->map(fn ($v) => (int) $v)->all();
            return array_values(array_intersect($all, $ids));
        }
        if ($aud === 'low_att') {
            $ids = DB::table('sm_att_records')->where('school_year_id', $c['sy'])->whereIn('student_id', $all)
                ->selectRaw("student_id, COUNT(*) AS total, SUM(status IN ('present','late')) AS ok")
                ->groupBy('student_id')->havingRaw('COUNT(*) > 0 AND SUM(status IN (\'present\',\'late\')) / COUNT(*) < 0.9')
                ->pluck('student_id')->map(fn ($v) => (int) $v)->all();
            return $ids;
        }
        if ($aud === 'weak') {
            return DB::table('sm_grades')->where('school_year_id', $c['sy'])->whereNotNull('tbm')->whereIn('student_id', $all)
                ->selectRaw('student_id, AVG(tbm) AS a')->groupBy('student_id')->havingRaw('AVG(tbm) < 5')
                ->pluck('student_id')->map(fn ($v) => (int) $v)->all();
        }
        return $all;
    }

    private function hnStudents(array $ids): array
    {
        if (!$ids) return [];
        return DB::table('sm_students')->whereIn('id', $ids)
            ->orderByRaw("SUBSTRING_INDEX(full_name, ' ', -1), full_name")
            ->get(['id', 'code', 'full_name', 'gender'])
            ->map(fn ($s) => ['id' => (int) $s->id, 'code' => $s->code, 'full_name' => $s->full_name])
            ->all();
    }

    /** Đồng bộ danh sách người nhận của thông báo CHƯA gửi (giữ nguyên dòng đã có để không mất trạng thái). */
    private function hnSyncRecipients(int $noticeId, array $ids): void
    {
        $ids = array_values(array_unique(array_map('intval', $ids)));
        $cur = DB::table('sm_hr_notice_recipients')->where('notice_id', $noticeId)->pluck('student_id')->map(fn ($v) => (int) $v)->all();
        $del = array_diff($cur, $ids);
        if ($del) DB::table('sm_hr_notice_recipients')->where('notice_id', $noticeId)->whereIn('student_id', $del)->delete();
        $add = array_diff($ids, $cur);
        $now = now();
        $rows = [];
        foreach ($add as $sid) {
            $rows[] = ['notice_id' => $noticeId, 'student_id' => $sid, 'remind_count' => 0, 'created_at' => $now];
        }
        foreach (array_chunk($rows, 200) as $chunk) {
            DB::table('sm_hr_notice_recipients')->insert($chunk);
        }
    }

    private function hnRender(array $c, string $text): string
    {
        return strtr($text, [
            '{ten_lop}' => (string) $c['class']->name,
            '{ngay}' => now()->format('d/m/Y'),
            '{gvcn}' => $c['tname'],
        ]);
    }

    /* ================= Gửi / hẹn giờ ================= */

    /** Gửi thật một thông báo (nháp hoặc hẹn giờ). Trả về số người nhận. */
    private function hnDeliver(array $c, int $id): int
    {
        return (int) DB::transaction(function () use ($c, $id) {
            $n = DB::table('sm_hr_notices')->where('id', $id)->where('class_id', $c['cid'])->lockForUpdate()->first();
            if (!$n || !in_array($n->status, ['draft', 'scheduled'], true)) return 0;

            if ($n->audience !== 'selected') {
                $this->hnSyncRecipients($id, $this->hnResolveAudience($c, $n->audience));
            } else {
                // Bỏ học sinh đã chuyển khỏi lớp kể từ lúc soạn
                $valid = $this->hnClassIds($c);
                $cur = DB::table('sm_hr_notice_recipients')->where('notice_id', $id)->pluck('student_id')->map(fn ($v) => (int) $v)->all();
                $this->hnSyncRecipients($id, array_intersect($cur, $valid));
            }
            $total = DB::table('sm_hr_notice_recipients')->where('notice_id', $id)->count();
            abort_if($total === 0, 422, 'Thông báo chưa có học sinh nhận. Hãy chọn lại đối tượng nhận.');

            DB::table('sm_hr_notices')->where('id', $id)->update([
                'title' => $this->hnRender($c, (string) $n->title),
                'body' => $this->hnRender($c, (string) $n->body),
                'status' => 'sent', 'sent_at' => now(), 'updated_at' => now(),
            ]);
            return $total;
        });
    }

    private function hnDispatchDue(array $c): void
    {
        $due = DB::table('sm_hr_notices')->where('class_id', $c['cid'])->where('status', 'scheduled')
            ->where('scheduled_at', '<=', now())->pluck('id');
        foreach ($due as $id) {
            try {
                $this->hnDeliver($c, (int) $id);
            } catch (\Throwable $e) {
                // Thông báo lỗi (không còn người nhận...) chuyển về nháp để giáo viên xử lý
                DB::table('sm_hr_notices')->where('id', $id)->update(['status' => 'draft', 'scheduled_at' => null, 'updated_at' => now()]);
            }
        }
    }

    /* ================= Định dạng dữ liệu trả về ================= */

    private function hnDt($v): ?string
    {
        return $v ? (string) $v : null;
    }

    private function hnStatsFor(array $ids): array
    {
        $out = [];
        if (!$ids) return $out;
        foreach (DB::table('sm_hr_notice_recipients')->whereIn('notice_id', $ids)
            ->selectRaw('notice_id, COUNT(*) AS total, SUM(read_at IS NOT NULL) AS rd, SUM(ack_at IS NOT NULL) AS ak')
            ->groupBy('notice_id')->get() as $x) {
            $out[(int) $x->notice_id] = ['total' => (int) $x->total, 'read' => (int) $x->rd, 'acked' => (int) $x->ak];
        }
        return $out;
    }

    private function hnNoticeOut($n, ?array $st = null): array
    {
        $st = $st ?: ['total' => 0, 'read' => 0, 'acked' => 0];
        $req = (bool) $n->require_ack;
        return [
            'id' => (int) $n->id,
            'title' => $n->title,
            'body' => $n->body,
            'category' => $n->category,
            'priority' => $n->priority,
            'audience' => $n->audience,
            'require_ack' => $req,
            'deadline' => $n->deadline ? (string) $n->deadline : null,
            'status' => $n->status,
            'pinned' => (bool) $n->pinned,
            'archived' => (bool) $n->archived,
            'scheduled_at' => $this->hnDt($n->scheduled_at),
            'sent_at' => $this->hnDt($n->sent_at),
            'created_at' => $this->hnDt($n->created_at),
            'updated_at' => $this->hnDt($n->updated_at),
            'stats' => [
                'total' => $st['total'], 'read' => $st['read'], 'unread' => $st['total'] - $st['read'],
                'acked' => $st['acked'], 'pending_ack' => $req ? $st['total'] - $st['acked'] : 0,
            ],
        ];
    }

    private function hnTemplateOut($t, int $tid): array
    {
        return [
            'id' => (int) $t->id, 'name' => $t->name, 'title' => $t->title, 'body' => $t->body,
            'category' => $t->category, 'priority' => $t->priority, 'require_ack' => (bool) $t->require_ack,
            'system' => $t->teacher_id === null, 'mine' => (int) $t->teacher_id === $tid,
        ];
    }

    /* ================= Kiểm tra dữ liệu gửi lên ================= */

    private function hnInput(Request $r, bool $partial = false): array
    {
        $rules = [
            'title' => ($partial ? 'sometimes|' : '') . 'required|string|max:160',
            'body' => ($partial ? 'sometimes|' : '') . 'required|string|max:5000',
            'category' => 'nullable|in:' . implode(',', self::CATS),
            'priority' => 'nullable|in:' . implode(',', self::PRIOS),
            'audience' => 'nullable|in:' . implode(',', self::AUDS),
            'student_ids' => 'nullable|array|max:200',
            'student_ids.*' => 'integer',
            'require_ack' => 'nullable|boolean',
            'deadline' => 'nullable|date',
            'pinned' => 'nullable|boolean',
        ];
        $msg = [
            'title.required' => 'Vui lòng nhập tiêu đề thông báo.',
            'title.max' => 'Tiêu đề tối đa 160 ký tự.',
            'body.required' => 'Vui lòng nhập nội dung thông báo.',
            'body.max' => 'Nội dung tối đa 5000 ký tự.',
            'category.in' => 'Loại thông báo không hợp lệ.',
            'priority.in' => 'Mức độ ưu tiên không hợp lệ.',
            'audience.in' => 'Đối tượng nhận không hợp lệ.',
            'deadline.date' => 'Hạn xác nhận không đúng định dạng ngày.',
        ];
        return Validator::make($r->all(), $rules, $msg)->validate();
    }

    /* ================= Tổng quan ================= */

    public function hnOverview(Request $r)
    {
        $c = $this->hnCtx($r);
        $base = DB::table('sm_hr_notices')->where('class_id', $c['cid'])->where('school_year_id', $c['sy']);

        $sent30 = (clone $base)->where('status', 'sent')->where('sent_at', '>=', now()->subDays(30))->count();
        $drafts = (clone $base)->where('status', 'draft')->where('archived', 0)->count();
        $sched = (clone $base)->where('status', 'scheduled')->count();

        $agg = DB::table('sm_hr_notice_recipients as rc')
            ->join('sm_hr_notices as n', 'n.id', '=', 'rc.notice_id')
            ->where('n.class_id', $c['cid'])->where('n.school_year_id', $c['sy'])->where('n.status', 'sent')
            ->selectRaw('COUNT(*) AS total, SUM(rc.read_at IS NOT NULL) AS rd,
                SUM(n.require_ack = 1 AND n.archived = 0 AND rc.ack_at IS NULL) AS pend')
            ->first();
        $total = (int) ($agg->total ?? 0);

        return response()->json([
            'class' => ['id' => $c['cid'], 'name' => $c['class']->name, 'grade' => $c['class']->grade],
            'year' => $c['year'],
            'teacher' => $c['tname'],
            'summary' => [
                'sent_30d' => $sent30,
                'read_rate' => $total ? round(100 * (int) $agg->rd / $total, 1) : null,
                'pending_ack' => (int) ($agg->pend ?? 0),
                'drafts' => $drafts,
                'scheduled' => $sched,
                'inbox_unread' => $this->hnInboxUnread($c),
                'students' => count($this->hnClassIds($c)),
            ],
        ]);
    }

    /* ================= Thông báo đã soạn / đã gửi ================= */

    public function hnIndex(Request $r)
    {
        $c = $this->hnCtx($r);
        $page = max(1, (int) $r->query('page', 1));
        $per = min(50, max(5, (int) $r->query('per_page', 15)));

        $q = DB::table('sm_hr_notices')->where('class_id', $c['cid'])->where('school_year_id', $c['sy']);

        $counts = [
            'all' => (clone $q)->where('archived', 0)->count(),
            'draft' => (clone $q)->where('archived', 0)->where('status', 'draft')->count(),
            'scheduled' => (clone $q)->where('archived', 0)->where('status', 'scheduled')->count(),
            'sent' => (clone $q)->where('archived', 0)->where('status', 'sent')->count(),
            'ack' => (clone $q)->where('archived', 0)->where('status', 'sent')->where('require_ack', 1)->count(),
            'archived' => (clone $q)->where('archived', 1)->count(),
        ];

        $status = (string) $r->query('status', '');
        if ($status === 'archived') {
            $q->where('archived', 1);
        } else {
            $q->where('archived', 0);
            if (in_array($status, ['draft', 'scheduled', 'sent', 'cancelled'], true)) $q->where('status', $status);
            if ($status === 'ack') $q->where('status', 'sent')->where('require_ack', 1);
        }
        if (in_array($cat = (string) $r->query('category', ''), self::CATS, true)) $q->where('category', $cat);
        if (in_array($pr = (string) $r->query('priority', ''), self::PRIOS, true)) $q->where('priority', $pr);
        if (($kw = trim((string) $r->query('q', ''))) !== '') {
            $like = '%' . str_replace(['%', '_'], ['\\%', '\\_'], $kw) . '%';
            $q->where(fn ($w) => $w->where('title', 'like', $like)->orWhere('body', 'like', $like));
        }

        $total = (clone $q)->count();
        $rows = $q->orderByDesc('pinned')->orderByRaw('COALESCE(sent_at, scheduled_at, created_at) DESC')->orderByDesc('id')
            ->forPage($page, $per)->get();
        $stats = $this->hnStatsFor($rows->pluck('id')->map(fn ($v) => (int) $v)->all());

        return response()->json([
            'data' => $rows->map(fn ($n) => $this->hnNoticeOut($n, $stats[(int) $n->id] ?? null))->all(),
            'meta' => ['total' => $total, 'page' => $page, 'per_page' => $per, 'pages' => max(1, (int) ceil($total / $per))],
            'counts' => $counts,
        ]);
    }

    public function hnShow(Request $r, int $id)
    {
        $c = $this->hnCtx($r);
        $n = $this->hnNoticeRow($c, $id);
        $stats = $this->hnStatsFor([$id]);

        $recips = DB::table('sm_hr_notice_recipients as rc')
            ->join('sm_students as s', 's.id', '=', 'rc.student_id')
            ->where('rc.notice_id', $id)
            ->orderByRaw("SUBSTRING_INDEX(s.full_name, ' ', -1), s.full_name")
            ->get(['rc.student_id', 's.code', 's.full_name', 'rc.read_at', 'rc.ack_at', 'rc.ack_by', 'rc.ack_note', 'rc.remind_count', 'rc.reminded_at']);

        return response()->json([
            'notice' => $this->hnNoticeOut($n, $stats[$id] ?? null),
            'recipients' => $recips->map(fn ($x) => [
                'student_id' => (int) $x->student_id, 'code' => $x->code, 'full_name' => $x->full_name,
                'read_at' => $this->hnDt($x->read_at), 'ack_at' => $this->hnDt($x->ack_at), 'ack_by' => $x->ack_by,
                'ack_note' => $x->ack_note, 'remind_count' => (int) $x->remind_count, 'reminded_at' => $this->hnDt($x->reminded_at),
            ])->all(),
        ]);
    }

    /** Học sinh thuộc một nhóm đối tượng (để hiển thị số người nhận khi soạn). */
    public function hnAudience(Request $r)
    {
        $c = $this->hnCtx($r);
        $aud = (string) $r->query('audience', 'class');
        abort_unless(in_array($aud, self::AUDS, true), 422, 'Đối tượng nhận không hợp lệ.');
        $list = $this->hnStudents($this->hnResolveAudience($c, $aud, (array) $r->query('student_ids', [])));
        return response()->json(['data' => $list, 'total' => count($list)]);
    }

    public function hnStore(Request $r)
    {
        $c = $this->hnCtx($r);
        $d = $this->hnInput($r);
        $action = (string) $r->input('action', 'draft');
        abort_unless(in_array($action, ['draft', 'send', 'schedule'], true), 422, 'Thao tác không hợp lệ.');

        $aud = $d['audience'] ?? 'class';
        $ids = $this->hnResolveAudience($c, $aud, $d['student_ids'] ?? []);
        if ($action !== 'draft' && !$ids) {
            $this->hnFail($aud === 'selected' ? 'student_ids' : 'audience', $aud === 'selected'
                ? 'Hãy chọn ít nhất một học sinh nhận thông báo.' : 'Nhóm đối tượng này hiện chưa có học sinh nào.');
        }
        $when = null;
        if ($action === 'schedule') {
            $when = $this->hnParseFuture((string) $r->input('scheduled_at'));
        }

        $id = DB::transaction(function () use ($c, $d, $aud, $ids, $action, $when) {
            $now = now();
            $id = DB::table('sm_hr_notices')->insertGetId([
                'school_year_id' => $c['sy'], 'class_id' => $c['cid'], 'teacher_id' => $c['tid'],
                'title' => trim($d['title']), 'body' => trim($d['body']),
                'category' => $d['category'] ?? 'general', 'priority' => $d['priority'] ?? 'normal',
                'audience' => $aud, 'require_ack' => !empty($d['require_ack']) ? 1 : 0,
                'deadline' => $d['deadline'] ?? null,
                'status' => $action === 'schedule' ? 'scheduled' : 'draft',
                'pinned' => !empty($d['pinned']) ? 1 : 0, 'archived' => 0,
                'scheduled_at' => $when, 'created_at' => $now, 'updated_at' => $now,
            ]);
            $this->hnSyncRecipients($id, $ids);
            return $id;
        });

        $count = null;
        if ($action === 'send') $count = $this->hnDeliver($c, $id);

        $msg = $action === 'send' ? "Đã gửi thông báo tới {$count} học sinh."
            : ($action === 'schedule' ? 'Đã hẹn giờ gửi thông báo.' : 'Đã lưu bản nháp.');
        return response()->json(['message' => $msg, 'id' => $id, 'notice' => $this->hnNoticeOut($this->hnNoticeRow($c, $id), $this->hnStatsFor([$id])[$id] ?? null)], 201);
    }

    public function hnUpdate(Request $r, int $id)
    {
        $c = $this->hnCtx($r);
        $n = $this->hnNoticeRow($c, $id);

        // Ghim / lưu trữ được ở mọi trạng thái; nội dung chỉ sửa khi chưa gửi
        $touchesContent = $r->hasAny(['title', 'body', 'category', 'priority', 'audience', 'student_ids', 'require_ack', 'deadline', 'scheduled_at']);
        if ($touchesContent && !in_array($n->status, ['draft', 'scheduled', 'cancelled'], true)) {
            abort(422, 'Thông báo đã gửi không sửa được nội dung. Hãy nhân bản để gửi bản mới.');
        }

        $upd = ['updated_at' => now()];
        if ($touchesContent) {
            $d = $this->hnInput($r, true);
            foreach (['title', 'body'] as $f) if (isset($d[$f])) $upd[$f] = trim($d[$f]);
            foreach (['category', 'priority', 'deadline'] as $f) if (array_key_exists($f, $d)) $upd[$f] = $d[$f] ?? ($f === 'deadline' ? null : $n->$f);
            if (array_key_exists('require_ack', $d)) $upd['require_ack'] = $d['require_ack'] ? 1 : 0;

            $aud = $d['audience'] ?? $n->audience;
            $upd['audience'] = $aud;
            if (isset($d['audience']) || isset($d['student_ids'])) {
                $keep = $aud === 'selected' && !isset($d['student_ids'])
                    ? DB::table('sm_hr_notice_recipients')->where('notice_id', $id)->pluck('student_id')->all()
                    : ($d['student_ids'] ?? []);
                $this->hnSyncRecipients($id, $this->hnResolveAudience($c, $aud, $keep));
            }
            if ($r->has('scheduled_at')) {
                $raw = (string) $r->input('scheduled_at');
                $upd['scheduled_at'] = $raw === '' ? null : $this->hnParseFuture($raw);
                $upd['status'] = $raw === '' ? 'draft' : 'scheduled';
            } elseif ($n->status === 'cancelled') {
                $upd['status'] = 'draft';
            }
        }
        if ($r->has('pinned')) $upd['pinned'] = $r->boolean('pinned') ? 1 : 0;
        if ($r->has('archived')) $upd['archived'] = $r->boolean('archived') ? 1 : 0;

        DB::table('sm_hr_notices')->where('id', $id)->update($upd);
        return response()->json(['message' => 'Đã cập nhật thông báo.', 'notice' => $this->hnNoticeOut($this->hnNoticeRow($c, $id), $this->hnStatsFor([$id])[$id] ?? null)]);
    }

    public function hnSend(Request $r, int $id)
    {
        $c = $this->hnCtx($r);
        $n = $this->hnNoticeRow($c, $id);
        abort_unless(in_array($n->status, ['draft', 'scheduled'], true), 422, 'Thông báo này đã được gửi hoặc đã bị hủy.');
        $count = $this->hnDeliver($c, $id);
        return response()->json(['message' => "Đã gửi thông báo tới {$count} học sinh.", 'notice' => $this->hnNoticeOut($this->hnNoticeRow($c, $id), $this->hnStatsFor([$id])[$id] ?? null)]);
    }

    public function hnCancel(Request $r, int $id)
    {
        $c = $this->hnCtx($r);
        $n = $this->hnNoticeRow($c, $id);
        abort_unless($n->status === 'scheduled', 422, 'Chỉ hủy được thông báo đang hẹn giờ.');
        DB::table('sm_hr_notices')->where('id', $id)->update(['status' => 'cancelled', 'scheduled_at' => null, 'updated_at' => now()]);
        return response()->json(['message' => 'Đã hủy hẹn giờ. Thông báo được giữ lại để bạn chỉnh sửa.']);
    }

    public function hnDestroy(Request $r, int $id)
    {
        $c = $this->hnCtx($r);
        $n = $this->hnNoticeRow($c, $id);
        abort_if($n->status === 'sent', 422, 'Thông báo đã gửi không thể xóa. Bạn có thể lưu trữ để ẩn khỏi danh sách.');
        DB::transaction(function () use ($id) {
            DB::table('sm_hr_notice_recipients')->where('notice_id', $id)->delete();
            DB::table('sm_hr_notices')->where('id', $id)->delete();
        });
        return response()->json(['message' => 'Đã xóa thông báo.']);
    }

    /** Nhân bản thành bản nháp mới (giữ nguyên đối tượng nhận). */
    public function hnDuplicate(Request $r, int $id)
    {
        $c = $this->hnCtx($r);
        $n = $this->hnNoticeRow($c, $id);
        $ids = DB::table('sm_hr_notice_recipients')->where('notice_id', $id)->pluck('student_id')->all();
        $new = DB::transaction(function () use ($c, $n, $ids) {
            $now = now();
            $nid = DB::table('sm_hr_notices')->insertGetId([
                'school_year_id' => $c['sy'], 'class_id' => $c['cid'], 'teacher_id' => $c['tid'],
                'title' => Str::limit('Bản sao - ' . $n->title, 160, ''), 'body' => $n->body,
                'category' => $n->category, 'priority' => $n->priority, 'audience' => $n->audience,
                'require_ack' => $n->require_ack, 'deadline' => null, 'status' => 'draft', 'pinned' => 0, 'archived' => 0,
                'created_at' => $now, 'updated_at' => $now,
            ]);
            $this->hnSyncRecipients($nid, $ids);
            return $nid;
        });
        return response()->json(['message' => 'Đã tạo bản nháp từ thông báo này.', 'id' => $new], 201);
    }

    /* ================= Theo dõi người nhận ================= */

    /** Nhắc học sinh chưa đọc / chưa xác nhận (bỏ qua người vừa được nhắc trong 1 giờ). */
    public function hnRemind(Request $r, int $id)
    {
        $c = $this->hnCtx($r);
        $n = $this->hnNoticeRow($c, $id);
        abort_unless($n->status === 'sent', 422, 'Chỉ nhắc được thông báo đã gửi.');
        $target = (string) $r->input('target', 'unread');
        abort_unless(in_array($target, ['unread', 'unacked', 'selected'], true), 422, 'Đối tượng nhắc không hợp lệ.');
        abort_if($target === 'unacked' && !$n->require_ack, 422, 'Thông báo này không yêu cầu xác nhận.');

        $q = DB::table('sm_hr_notice_recipients')->where('notice_id', $id);
        if ($target === 'unread') $q->whereNull('read_at');
        elseif ($target === 'unacked') $q->whereNull('ack_at');
        else $q->whereIn('student_id', array_map('intval', (array) $r->input('student_ids', [])));

        $rows = $q->get(['id', 'reminded_at']);
        $limit = now()->subHour();
        $ok = $rows->filter(fn ($x) => !$x->reminded_at || $x->reminded_at < $limit->format('Y-m-d H:i:s'))->pluck('id')->all();
        abort_if($rows->isEmpty(), 422, 'Không có học sinh nào cần nhắc.');
        abort_if(!$ok, 422, 'Các học sinh này vừa được nhắc trong vòng 1 giờ qua. Vui lòng thử lại sau.');

        DB::table('sm_hr_notice_recipients')->whereIn('id', $ok)->update([
            'remind_count' => DB::raw('remind_count + 1'), 'reminded_at' => now(),
        ]);
        $skipped = $rows->count() - count($ok);
        return response()->json([
            'message' => 'Đã nhắc ' . count($ok) . ' học sinh.' . ($skipped ? " Bỏ qua {$skipped} em vừa được nhắc gần đây." : ''),
            'reminded' => count($ok), 'skipped' => $skipped,
        ]);
    }

    /** Giáo viên ghi nhận thay: đã đọc / đã xác nhận (ví dụ phụ huynh xác nhận qua điện thoại). */
    public function hnMark(Request $r, int $id, int $studentId)
    {
        $c = $this->hnCtx($r);
        $n = $this->hnNoticeRow($c, $id);
        abort_unless($n->status === 'sent', 422, 'Chỉ ghi nhận được với thông báo đã gửi.');
        $row = DB::table('sm_hr_notice_recipients')->where('notice_id', $id)->where('student_id', $studentId)->first();
        abort_unless($row, 404, 'Học sinh này không nằm trong danh sách nhận thông báo.');

        $d = Validator::make($r->all(), [
            'action' => 'required|in:read,ack,unack',
            'note' => 'nullable|string|max:255',
        ], ['action.required' => 'Thiếu thao tác.', 'action.in' => 'Thao tác không hợp lệ.', 'note.max' => 'Ghi chú tối đa 255 ký tự.'])->validate();

        $upd = [];
        if ($d['action'] === 'read') {
            $upd = ['read_at' => $row->read_at ?: now()];
        } elseif ($d['action'] === 'ack') {
            abort_unless($n->require_ack, 422, 'Thông báo này không yêu cầu xác nhận.');
            $upd = ['read_at' => $row->read_at ?: now(), 'ack_at' => now(), 'ack_by' => 'teacher', 'ack_note' => $d['note'] ?? null];
        } else {
            $upd = ['ack_at' => null, 'ack_by' => null, 'ack_note' => null];
        }
        DB::table('sm_hr_notice_recipients')->where('id', $row->id)->update($upd);

        return response()->json(['message' => $d['action'] === 'unack' ? 'Đã bỏ xác nhận.' : ($d['action'] === 'read' ? 'Đã ghi nhận học sinh đã đọc.' : 'Đã ghi nhận xác nhận.')]);
    }

    /* ================= Mẫu thông báo ================= */

    public function hnTemplates(Request $r)
    {
        $c = $this->hnCtx($r);
        $rows = DB::table('sm_hr_notice_templates')
            ->where(fn ($w) => $w->whereNull('teacher_id')->orWhere('teacher_id', $c['tid']))
            ->orderByRaw('teacher_id IS NULL DESC')->orderBy('sort_order')->orderBy('id')->get();
        return response()->json(['data' => $rows->map(fn ($t) => $this->hnTemplateOut($t, $c['tid']))->all()]);
    }

    private function hnTplInput(Request $r): array
    {
        return Validator::make($r->all(), [
            'name' => 'required|string|max:80',
            'title' => 'required|string|max:160',
            'body' => 'required|string|max:5000',
            'category' => 'nullable|in:' . implode(',', self::CATS),
            'priority' => 'nullable|in:' . implode(',', self::PRIOS),
            'require_ack' => 'nullable|boolean',
        ], [
            'name.required' => 'Vui lòng đặt tên cho mẫu.', 'name.max' => 'Tên mẫu tối đa 80 ký tự.',
            'title.required' => 'Vui lòng nhập tiêu đề mẫu.', 'body.required' => 'Vui lòng nhập nội dung mẫu.',
        ])->validate();
    }

    public function hnSaveTemplate(Request $r)
    {
        $c = $this->hnCtx($r);
        $d = $this->hnTplInput($r);
        abort_if(DB::table('sm_hr_notice_templates')->where('teacher_id', $c['tid'])->count() >= 50, 422, 'Bạn đã có tối đa 50 mẫu riêng. Hãy xóa bớt mẫu cũ.');
        $id = DB::table('sm_hr_notice_templates')->insertGetId([
            'teacher_id' => $c['tid'], 'name' => trim($d['name']), 'title' => trim($d['title']), 'body' => trim($d['body']),
            'category' => $d['category'] ?? 'general', 'priority' => $d['priority'] ?? 'normal',
            'require_ack' => !empty($d['require_ack']) ? 1 : 0, 'sort_order' => 200, 'created_at' => now(), 'updated_at' => now(),
        ]);
        $t = DB::table('sm_hr_notice_templates')->where('id', $id)->first();
        return response()->json(['message' => 'Đã lưu mẫu thông báo.', 'template' => $this->hnTemplateOut($t, $c['tid'])], 201);
    }

    public function hnUpdateTemplate(Request $r, int $id)
    {
        $c = $this->hnCtx($r);
        $t = DB::table('sm_hr_notice_templates')->where('id', $id)->where('teacher_id', $c['tid'])->first();
        abort_unless($t, 404, 'Không tìm thấy mẫu của bạn (mẫu hệ thống không sửa được).');
        $d = $this->hnTplInput($r);
        DB::table('sm_hr_notice_templates')->where('id', $id)->update([
            'name' => trim($d['name']), 'title' => trim($d['title']), 'body' => trim($d['body']),
            'category' => $d['category'] ?? $t->category, 'priority' => $d['priority'] ?? $t->priority,
            'require_ack' => !empty($d['require_ack']) ? 1 : 0, 'updated_at' => now(),
        ]);
        $t = DB::table('sm_hr_notice_templates')->where('id', $id)->first();
        return response()->json(['message' => 'Đã cập nhật mẫu.', 'template' => $this->hnTemplateOut($t, $c['tid'])]);
    }

    public function hnDeleteTemplate(Request $r, int $id)
    {
        $c = $this->hnCtx($r);
        $n = DB::table('sm_hr_notice_templates')->where('id', $id)->where('teacher_id', $c['tid'])->delete();
        abort_unless($n, 404, 'Không tìm thấy mẫu của bạn (mẫu hệ thống không xóa được).');
        return response()->json(['message' => 'Đã xóa mẫu.']);
    }

    /* ================= Hộp thư từ nhà trường ================= */

    private function hnInboxQuery()
    {
        return DB::table('sm_notifications')->whereIn('audience', self::INBOX_AUDIENCES);
    }

    private function hnInboxUnread(array $c): int
    {
        if (!Schema::hasTable('sm_notifications') || !Schema::hasTable('sm_notification_reads') || $c['uid'] <= 0) return 0;
        $read = DB::table('sm_notification_reads')->where('user_id', $c['uid'])->pluck('notification_id');
        return $this->hnInboxQuery()->whereNotIn('id', $read)->count();
    }

    public function hnInbox(Request $r)
    {
        $c = $this->hnCtx($r);
        if (!Schema::hasTable('sm_notifications')) return response()->json(['data' => [], 'unread' => 0]);

        $read = Schema::hasTable('sm_notification_reads') && $c['uid'] > 0
            ? DB::table('sm_notification_reads')->where('user_id', $c['uid'])->pluck('read_at', 'notification_id')->all() : [];
        $rows = $this->hnInboxQuery()->orderByDesc('created_at')->orderByDesc('id')->limit(100)->get();

        $data = $rows->map(fn ($x) => [
            'id' => (int) $x->id, 'title' => $x->title, 'body' => $x->body, 'type' => $x->type, 'priority' => $x->priority,
            'sender_name' => $x->sender_name ?: 'Nhà trường', 'created_at' => $this->hnDt($x->created_at),
            'read' => isset($read[$x->id]),
        ])->all();
        return response()->json(['data' => $data, 'unread' => count(array_filter($data, fn ($d) => !$d['read']))]);
    }

    public function hnInboxRead(Request $r, int $id)
    {
        $c = $this->hnCtx($r);
        abort_unless($c['uid'] > 0 && Schema::hasTable('sm_notification_reads'), 422, 'Không ghi nhận được trạng thái đọc.');
        abort_unless($this->hnInboxQuery()->where('id', $id)->exists(), 404, 'Không tìm thấy thông báo.');
        DB::table('sm_notification_reads')->insertOrIgnore(['notification_id' => $id, 'user_id' => $c['uid'], 'read_at' => now()]);
        return response()->json(['message' => 'Đã đánh dấu đã đọc.']);
    }

    public function hnInboxReadAll(Request $r)
    {
        $c = $this->hnCtx($r);
        abort_unless($c['uid'] > 0 && Schema::hasTable('sm_notification_reads'), 422, 'Không ghi nhận được trạng thái đọc.');
        $read = DB::table('sm_notification_reads')->where('user_id', $c['uid'])->pluck('notification_id');
        $ids = $this->hnInboxQuery()->whereNotIn('id', $read)->pluck('id');
        foreach ($ids as $nid) {
            DB::table('sm_notification_reads')->insertOrIgnore(['notification_id' => $nid, 'user_id' => $c['uid'], 'read_at' => now()]);
        }
        return response()->json(['message' => 'Đã đánh dấu đọc ' . count($ids) . ' thông báo.']);
    }

    /* ================= Nhắc việc tự động ================= */

    /** Các việc cần xử lý, tính từ dữ liệu thật của lớp; mỗi việc kèm gợi ý soạn thông báo. */
    public function hnAlerts(Request $r)
    {
        $c = $this->hnCtx($r);
        $all = $this->hnClassIds($c);
        $out = [];
        if (!$all) return response()->json(['data' => []]);

        // 1. Đơn xin nghỉ chờ duyệt
        $pend = DB::table('sm_att_leaves')->whereIn('student_id', $all)->where('status', 'pending')->distinct()->pluck('student_id')->map(fn ($v) => (int) $v)->all();
        if ($pend) {
            $out[] = [
                'key' => 'leaves', 'tone' => 'warn', 'icon' => 'leave', 'count' => count($pend),
                'title' => count($pend) . ' học sinh có đơn xin nghỉ chờ bạn duyệt',
                'text' => 'Duyệt sớm để buổi vắng được ghi nhận là có phép.',
                'students' => $this->hnStudents($pend), 'href' => '/homeroom/students', 'href_label' => 'Mở danh sách học sinh', 'compose' => null,
            ];
        }

        // 2. Chuyên cần thấp
        $low = $this->hnResolveAudience($c, 'low_att');
        if ($low) {
            $out[] = [
                'key' => 'low_att', 'tone' => 'bad', 'icon' => 'calendar', 'count' => count($low),
                'title' => count($low) . ' học sinh có chuyên cần dưới 90%',
                'text' => 'Nên gửi nhắc nhở đi học đầy đủ và yêu cầu phụ huynh xác nhận.',
                'students' => $this->hnStudents($low), 'href' => null, 'href_label' => null,
                'compose' => ['audience' => 'low_att', 'template' => 'Nhắc nhở nghỉ học', 'student_ids' => $low],
            ];
        }

        // 3. Học lực yếu
        $weak = $this->hnResolveAudience($c, 'weak');
        if ($weak) {
            $out[] = [
                'key' => 'weak', 'tone' => 'warn', 'icon' => 'trend', 'count' => count($weak),
                'title' => count($weak) . ' học sinh có điểm trung bình dưới 5,0',
                'text' => 'Gợi ý trao đổi với phụ huynh và lên kế hoạch kèm cặp.',
                'students' => $this->hnStudents($weak), 'href' => null, 'href_label' => null,
                'compose' => ['audience' => 'weak', 'template' => null, 'student_ids' => $weak],
            ];
        }

        // 4. Đến hẹn liên hệ lại phụ huynh
        if (Schema::hasTable('sm_hr_contact_logs')) {
            $due = DB::table('sm_hr_contact_logs')->where('school_year_id', $c['sy'])->where('class_id', $c['cid'])
                ->whereNotNull('follow_up_date')->where('follow_up_date', '<=', now()->addDays(3)->toDateString())
                ->whereIn('student_id', $all)->distinct()->pluck('student_id')->map(fn ($v) => (int) $v)->all();
            if ($due) {
                $out[] = [
                    'key' => 'follow_up', 'tone' => 'info', 'icon' => 'phone', 'count' => count($due),
                    'title' => count($due) . ' học sinh đến hẹn liên hệ lại phụ huynh',
                    'text' => 'Có lịch hẹn trong 3 ngày tới hoặc đã quá hạn trong nhật ký liên hệ.',
                    'students' => $this->hnStudents($due), 'href' => '/homeroom/students', 'href_label' => 'Xem nhật ký liên hệ', 'compose' => null,
                ];
            }
        }

        // 5. Thông báo cần xác nhận còn thiếu
        $pending = DB::table('sm_hr_notices as n')
            ->join('sm_hr_notice_recipients as rc', 'rc.notice_id', '=', 'n.id')
            ->where('n.class_id', $c['cid'])->where('n.school_year_id', $c['sy'])->where('n.status', 'sent')
            ->where('n.require_ack', 1)->where('n.archived', 0)->whereNull('rc.ack_at')
            ->selectRaw('n.id, n.title, n.deadline, COUNT(*) AS miss')->groupBy('n.id', 'n.title', 'n.deadline')
            ->orderByRaw('n.deadline IS NULL, n.deadline')->limit(5)->get();
        foreach ($pending as $p) {
            $late = $p->deadline && $p->deadline < now()->toDateString();
            $out[] = [
                'key' => 'ack_' . $p->id, 'tone' => $late ? 'bad' : 'violet', 'icon' => 'check', 'count' => (int) $p->miss,
                'title' => (int) $p->miss . ' học sinh chưa xác nhận: ' . Str::limit($p->title, 60),
                'text' => $p->deadline ? ($late ? 'Đã quá hạn xác nhận ngày ' : 'Hạn xác nhận: ') . date('d/m/Y', strtotime($p->deadline)) . '.' : 'Bạn có thể nhắc lại hoặc ghi nhận thay khi phụ huynh báo qua điện thoại.',
                'students' => [], 'href' => null, 'href_label' => null, 'notice_id' => (int) $p->id, 'compose' => null,
            ];
        }

        return response()->json(['data' => $out]);
    }

    /* ================= Tiện ích ================= */

    private function hnParseFuture(string $raw): string
    {
        if ($raw === '') $this->hnFail('scheduled_at', 'Vui lòng chọn thời điểm gửi.');
        try {
            $t = \Carbon\Carbon::parse($raw);
        } catch (\Throwable $e) {
            $this->hnFail('scheduled_at', 'Thời điểm gửi không hợp lệ.');
        }
        if ($t->lte(now()->addMinute())) $this->hnFail('scheduled_at', 'Thời điểm hẹn giờ phải sau thời điểm hiện tại ít nhất 1 phút.');
        return $t->format('Y-m-d H:i:s');
    }
}
