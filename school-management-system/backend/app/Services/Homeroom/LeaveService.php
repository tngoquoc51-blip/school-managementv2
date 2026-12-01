<?php

namespace App\Services\Homeroom;

use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

/**
 * Duyệt đơn xin nghỉ của giáo viên chủ nhiệm (dữ liệu thật: sm_att_leaves, sm_enrollments, sm_att_records/lessons).
 * Mọi truy vấn đều bị giới hạn trong lớp mà giáo viên đang chủ nhiệm ở năm học hiện tại.
 * Bảng mới: sm_lv_log (nhật ký từng đơn).
 */
class LeaveService
{
    public const TYPES = ['sick' => 'Ốm đau', 'family' => 'Việc gia đình', 'other' => 'Lý do khác'];
    public const SLA_DAYS = 2;

    public static function ensureSchema(): void
    {
        if (Schema::hasTable('sm_lv_log')) return;
        Schema::create('sm_lv_log', function (Blueprint $t) {
            $t->id();
            $t->unsignedBigInteger('leave_id')->index();
            $t->string('action', 16);
            $t->string('note', 255)->nullable();
            $t->string('staff_name', 80)->nullable();
            $t->timestamp('created_at')->useCurrent();
        });
    }

    private function log(int $leaveId, string $action, ?string $note, ?string $staff): void
    {
        DB::table('sm_lv_log')->insert(['leave_id' => $leaveId, 'action' => $action, 'note' => $note, 'staff_name' => $staff, 'created_at' => now()]);
    }

    public function yearId(): int
    {
        $id = DB::table('sm_school_years')->where('is_current', 1)->orderByDesc('id')->value('id');
        if (! $id) abort(404, 'Chưa có năm học hiện tại.');
        return (int) $id;
    }

    /** Lớp chủ nhiệm của giáo viên trong năm học hiện tại. */
    public function homeroom(int $teacherId): object
    {
        $h = DB::table('sm_classes')->where('homeroom_teacher_id', $teacherId)->where('school_year_id', $this->yearId())->first(['id', 'name', 'grade']);
        if (! $h) abort(404, 'Bạn không phải giáo viên chủ nhiệm lớp nào trong năm học hiện tại.');
        return $h;
    }

    private function base(object $h)
    {
        return DB::table('sm_att_leaves as lv')
            ->join('sm_enrollments as e', fn ($j) => $j->on('e.student_id', '=', 'lv.student_id')->where('e.class_id', $h->id)->where('e.school_year_id', $this->yearId()))
            ->join('sm_students as s', 's.id', '=', 'lv.student_id');
    }

    private function row(object $r): array
    {
        $days = (int) ((strtotime($r->to_date) - strtotime($r->from_date)) / 86400) + 1;
        $age = (int) floor((time() - strtotime($r->created_at ?? 'now')) / 86400);
        return ['id' => (int) $r->id, 'student_id' => (int) $r->student_id, 'code' => $r->code, 'full_name' => $r->full_name, 'leave_type' => $r->leave_type,
            'type_label' => self::TYPES[$r->leave_type] ?? $r->leave_type, 'from_date' => $r->from_date, 'to_date' => $r->to_date, 'days' => $days, 'reason' => $r->reason,
            'status' => $r->status, 'reviewer_note' => $r->reviewer_note, 'reviewed_at' => $r->reviewed_at, 'created_at' => $r->created_at,
            'overdue' => $r->status === 'pending' && $age >= self::SLA_DAYS, 'age_days' => $age];
    }

    // ───────── Tổng quan ─────────
    public function overview(object $h): array
    {
        self::ensureSchema();
        $b = fn () => $this->base($h);
        $count = $b()->selectRaw("COUNT(*) total, SUM(lv.status='pending') pending, SUM(lv.status='approved') approved, SUM(lv.status='rejected') rejected, SUM(lv.status='cancelled') cancelled")->first();
        $today = date('Y-m-d');
        $onLeave = $b()->where('lv.status', 'approved')->whereDate('lv.from_date', '<=', $today)->whereDate('lv.to_date', '>=', $today)->get(['s.id', 's.code', 's.full_name', 'lv.to_date', 'lv.leave_type'])->map(fn ($r) => (array) $r)->all();
        $upcoming = $b()->where('lv.status', 'approved')->whereDate('lv.from_date', '>', $today)->orderBy('lv.from_date')->limit(8)->get(['s.id', 's.code', 's.full_name', 'lv.from_date', 'lv.to_date', 'lv.leave_type'])->map(fn ($r) => (array) $r)->all();
        $overdue = (int) $b()->where('lv.status', 'pending')->where('lv.created_at', '<=', now()->subDays(self::SLA_DAYS))->count();
        $byType = $b()->where('lv.status', 'approved')->groupBy('lv.leave_type')->selectRaw('lv.leave_type k, COUNT(*) n')->pluck('n', 'k');
        $months = [];
        for ($i = 5; $i >= 0; $i--) { $m = date('Y-m', strtotime("first day of -$i month")); $months[$m] = ['m' => $m, 'count' => 0, 'days' => 0]; }
        foreach ($b()->where('lv.status', 'approved')->where('lv.from_date', '>=', date('Y-m-01', strtotime('-5 month')))->get(['lv.from_date', 'lv.to_date']) as $r) {
            $m = substr($r->from_date, 0, 7);
            if (isset($months[$m])) { $months[$m]['count']++; $months[$m]['days'] += (int) ((strtotime($r->to_date) - strtotime($r->from_date)) / 86400) + 1; }
        }
        $top = $b()->where('lv.status', 'approved')->groupBy('s.id', 's.code', 's.full_name')->selectRaw('s.id, s.code, s.full_name, COUNT(*) n, SUM(DATEDIFF(lv.to_date, lv.from_date) + 1) days')->orderByDesc('days')->limit(5)->get()->map(fn ($r) => (array) $r)->all();
        $avgH = $b()->whereNotNull('lv.reviewed_at')->selectRaw('AVG(TIMESTAMPDIFF(HOUR, lv.created_at, lv.reviewed_at)) h')->value('h');
        $alerts = [];
        if ($count->pending) $alerts[] = ['level' => $overdue ? 'bad' : 'info', 'text' => "{$count->pending} đơn đang chờ bạn duyệt" . ($overdue ? ", trong đó $overdue đơn quá " . self::SLA_DAYS . ' ngày chưa xử lý.' : '.')];
        foreach ($top as $t) if ($t['days'] >= 7) $alerts[] = ['level' => 'warn', 'text' => "Học sinh {$t['full_name']} đã nghỉ có phép {$t['days']} ngày trong năm học."];
        return [
            'class' => ['id' => (int) $h->id, 'name' => $h->name, 'grade' => (int) $h->grade, 'students' => (int) DB::table('sm_enrollments')->where('class_id', $h->id)->where('school_year_id', $this->yearId())->count()],
            'counts' => ['total' => (int) $count->total, 'pending' => (int) $count->pending, 'approved' => (int) $count->approved, 'rejected' => (int) $count->rejected, 'cancelled' => (int) $count->cancelled, 'overdue' => $overdue],
            'on_leave' => $onLeave, 'upcoming' => $upcoming, 'by_type' => $byType, 'months' => array_values($months), 'top' => $top,
            'avg_hours' => $avgH !== null ? round((float) $avgH, 1) : null, 'alerts' => $alerts,
        ];
    }

    // ───────── Danh sách ─────────
    public function list(object $h, array $f, int $per): array
    {
        $q = $this->base($h)->select('lv.*', 's.code', 's.full_name');
        if (! empty($f['status']) && in_array($f['status'], ['pending', 'approved', 'rejected', 'cancelled'], true)) $q->where('lv.status', $f['status']);
        if (! empty($f['type']) && isset(self::TYPES[$f['type']])) $q->where('lv.leave_type', $f['type']);
        if (! empty($f['student_id'])) $q->where('lv.student_id', (int) $f['student_id']);
        if (! empty($f['from'])) $q->whereDate('lv.to_date', '>=', $f['from']);
        if (! empty($f['to'])) $q->whereDate('lv.from_date', '<=', $f['to']);
        if (! empty($f['q'])) { $like = '%' . addcslashes(trim($f['q']), '%_\\') . '%'; $q->where(fn ($w) => $w->where('s.full_name', 'like', $like)->orWhere('s.code', 'like', $like)->orWhere('lv.reason', 'like', $like)); }
        $p = $q->orderByRaw("FIELD(lv.status,'pending','approved','rejected','cancelled')")->orderByDesc('lv.id')->paginate($per);
        return ['items' => collect($p->items())->map(fn ($r) => $this->row($r))->all(), 'meta' => ['total' => $p->total(), 'page' => $p->currentPage(), 'pages' => $p->lastPage(), 'per' => $p->perPage()]];
    }

    public function show(object $h, int $id): array
    {
        $r = $this->base($h)->where('lv.id', $id)->first(['lv.*', 's.code', 's.full_name', 's.gender', 's.birth_date']);
        if (! $r) abort(404, 'Không tìm thấy đơn của học sinh trong lớp bạn chủ nhiệm.');
        $row = $this->row($r);
        $absent = DB::table('sm_att_records')->where('student_id', $r->student_id)->whereBetween('att_date', [$r->from_date, $r->to_date])->orderBy('att_date')->get(['att_date', 'status'])->map(fn ($x) => (array) $x)->all();
        $history = DB::table('sm_att_leaves')->where('student_id', $r->student_id)->where('id', '!=', $id)->orderByDesc('id')->limit(8)->get(['id', 'leave_type', 'from_date', 'to_date', 'status'])->map(fn ($x) => (array) $x)->all();
        $stats = DB::table('sm_att_records')->where('student_id', $r->student_id)->where('school_year_id', $this->yearId())->selectRaw("SUM(status='unexcused') unexcused, SUM(status='excused') excused, SUM(status='late') late")->first();
        $overlap = DB::table('sm_att_leaves')->where('student_id', $r->student_id)->where('id', '!=', $id)->whereIn('status', ['pending', 'approved'])->whereDate('from_date', '<=', $r->to_date)->whereDate('to_date', '>=', $r->from_date)->exists();
        self::ensureSchema();
        $log = DB::table('sm_lv_log')->where('leave_id', $id)->orderByDesc('id')->get(['action', 'note', 'staff_name', 'created_at'])->map(fn ($x) => (array) $x)->all();
        return $row + ['gender' => $r->gender, 'birth_date' => $r->birth_date, 'records' => $absent, 'history' => $history, 'overlap' => $overlap, 'year_stats' => ['unexcused' => (int) $stats->unexcused, 'excused' => (int) $stats->excused, 'late' => (int) $stats->late], 'log' => $log];
    }

    // ───────── Duyệt ─────────
    private function applyApproval(object $lv): void
    {
        foreach (['sm_att_records', 'sm_att_lessons'] as $tb) {
            DB::table($tb)->where('student_id', $lv->student_id)->whereBetween('att_date', [$lv->from_date, $lv->to_date])->where('status', 'unexcused')->update(['status' => 'excused', 'updated_at' => now()]);
        }
    }

    public function review(object $h, int $id, string $decision, ?string $note, int $staffId, ?string $staffName): void
    {
        self::ensureSchema();
        if ($decision === 'reject' && trim((string) $note) === '') abort(422, 'Vui lòng nhập lý do từ chối.');
        $lv = $this->base($h)->where('lv.id', $id)->first(['lv.*']);
        if (! $lv) abort(404, 'Không tìm thấy đơn của học sinh trong lớp bạn chủ nhiệm.');
        if ($lv->status !== 'pending') abort(422, 'Đơn này đã được xử lý hoặc đã bị hủy.');
        DB::transaction(function () use ($decision, $note, $lv, $staffId, $staffName) {
            $ok = $decision === 'approve';
            DB::table('sm_att_leaves')->where('id', $lv->id)->update(['status' => $ok ? 'approved' : 'rejected', 'reviewer_note' => $note, 'reviewed_by' => $staffId, 'reviewed_at' => now(), 'updated_at' => now()]);
            if ($ok) $this->applyApproval($lv);
            $this->log((int) $lv->id, $decision, $note, $staffName);
        });
    }

    /** Duyệt / từ chối nhiều đơn; trả về số đơn xử lý được và danh sách lỗi. */
    public function bulk(object $h, array $ids, string $decision, ?string $note, int $staffId, ?string $staffName): array
    {
        $ok = 0; $fail = [];
        foreach (array_slice(array_unique($ids), 0, 100) as $id) {
            try { $this->review($h, (int) $id, $decision, $note, $staffId, $staffName); $ok++; }
            catch (\Throwable $e) { $fail[] = ['id' => (int) $id, 'message' => method_exists($e, 'getMessage') ? $e->getMessage() : 'Lỗi']; }
        }
        return ['done' => $ok, 'failed' => $fail];
    }

    public function cancel(object $h, int $id, ?string $note, ?string $staffName): void
    {
        self::ensureSchema();
        $lv = $this->base($h)->where('lv.id', $id)->first(['lv.*']);
        if (! $lv) abort(404, 'Không tìm thấy đơn của học sinh trong lớp bạn chủ nhiệm.');
        if ($lv->status !== 'pending') abort(422, 'Chỉ hủy được đơn đang chờ duyệt.');
        DB::table('sm_att_leaves')->where('id', $id)->update(['status' => 'cancelled', 'reviewer_note' => $note, 'updated_at' => now()]);
        $this->log($id, 'cancel', $note, $staffName);
    }

    public function reopen(object $h, int $id, ?string $staffName): void
    {
        self::ensureSchema();
        $lv = $this->base($h)->where('lv.id', $id)->first(['lv.*']);
        if (! $lv) abort(404, 'Không tìm thấy đơn của học sinh trong lớp bạn chủ nhiệm.');
        if ($lv->status !== 'rejected') abort(422, 'Chỉ mở lại được đơn đã bị từ chối.');
        if ($lv->to_date < date('Y-m-d')) abort(422, 'Đơn đã quá ngày nghỉ, không thể mở lại.');
        DB::table('sm_att_leaves')->where('id', $id)->update(['status' => 'pending', 'reviewer_note' => null, 'reviewed_by' => null, 'reviewed_at' => null, 'updated_at' => now()]);
        $this->log($id, 'reopen', null, $staffName);
    }

    // ───────── Tạo đơn thay học sinh ─────────
    public function students(object $h): array
    {
        return DB::table('sm_enrollments as e')->join('sm_students as s', 's.id', '=', 'e.student_id')->where('e.class_id', $h->id)->where('e.school_year_id', $this->yearId())->where('s.status', 'active')
            ->orderBy('s.code')->get(['s.id', 's.code', 's.full_name'])->map(fn ($r) => (array) $r)->all();
    }

    public function create(object $h, array $d, int $staffId, ?string $staffName): int
    {
        self::ensureSchema();
        if (! DB::table('sm_enrollments')->where('class_id', $h->id)->where('school_year_id', $this->yearId())->where('student_id', $d['student_id'])->exists()) abort(422, 'Học sinh không thuộc lớp bạn chủ nhiệm.');
        if ($d['to_date'] < $d['from_date']) abort(422, 'Ngày kết thúc phải sau hoặc bằng ngày bắt đầu.');
        if ((strtotime($d['to_date']) - strtotime($d['from_date'])) / 86400 > 30) abort(422, 'Một đơn nghỉ không quá 31 ngày.');
        if (DB::table('sm_att_leaves')->where('student_id', $d['student_id'])->whereIn('status', ['pending', 'approved'])->whereDate('from_date', '<=', $d['to_date'])->whereDate('to_date', '>=', $d['from_date'])->exists()) abort(422, 'Học sinh đã có đơn nghỉ (chờ duyệt hoặc đã duyệt) trùng khoảng ngày này.');
        $approve = ! empty($d['auto_approve']);
        $id = (int) DB::table('sm_att_leaves')->insertGetId([
            'student_id' => $d['student_id'], 'leave_type' => $d['leave_type'], 'from_date' => $d['from_date'], 'to_date' => $d['to_date'], 'reason' => $d['reason'],
            'status' => $approve ? 'approved' : 'pending', 'reviewer_note' => $approve ? 'GVCN lập đơn thay phụ huynh' : null, 'reviewed_by' => $approve ? $staffId : null, 'reviewed_at' => $approve ? now() : null,
            'created_at' => now(), 'updated_at' => now()]);
        if ($approve) $this->applyApproval((object) ['student_id' => $d['student_id'], 'from_date' => $d['from_date'], 'to_date' => $d['to_date']]);
        $this->log($id, 'create', $approve ? 'GVCN lập và duyệt đơn thay phụ huynh' : 'GVCN lập đơn thay phụ huynh', $staffName);
        return $id;
    }

    // ───────── Lịch nghỉ theo tháng ─────────
    public function calendar(object $h, string $month): array
    {
        if (! preg_match('/^\d{4}-\d{2}$/', $month)) $month = date('Y-m');
        $first = $month . '-01'; $last = date('Y-m-t', strtotime($first));
        $rows = $this->base($h)->whereIn('lv.status', ['pending', 'approved'])->whereDate('lv.from_date', '<=', $last)->whereDate('lv.to_date', '>=', $first)->get(['lv.id', 'lv.status', 'lv.from_date', 'lv.to_date', 's.full_name', 's.code']);
        $days = [];
        for ($d = strtotime($first); $d <= strtotime($last); $d += 86400) $days[date('Y-m-d', $d)] = ['date' => date('Y-m-d', $d), 'approved' => [], 'pending' => []];
        foreach ($rows as $r) for ($d = max(strtotime($r->from_date), strtotime($first)); $d <= min(strtotime($r->to_date), strtotime($last)); $d += 86400) $days[date('Y-m-d', $d)][$r->status][] = ['id' => (int) $r->id, 'name' => $r->full_name, 'code' => $r->code];
        return ['month' => $month, 'days' => array_values($days)];
    }
}
