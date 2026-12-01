<?php

namespace Modules\BghDashboard\Controllers;

use App\Http\Controllers\Controller;
use Carbon\Carbon;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;
use Modules\Dashboard\Services\DashboardService;
use Modules\Statistics\Services\StatService;

/**
 * Dashboard Ban Giám hiệu: điều hành chuyên môn + phê duyệt toàn trường (số liệu thật).
 * Dùng chung lõi tính toán với Dashboard Admin (DashboardService) để hai nơi luôn khớp số.
 */
class BghController extends Controller
{
    public function __construct(private DashboardService $d, private StatService $st) {}

    private const RATING = ['excellent' => 'Xuất sắc', 'good' => 'Tốt', 'pass' => 'Đạt', 'fail' => 'Chưa đạt'];
    private const PLAN_ST = ['pending' => 'Chờ duyệt', 'approved' => 'Đã duyệt', 'revision' => 'Cần sửa', 'draft' => 'Nháp'];

    /** Trạng thái hạn xử lý (SLA) của một yêu cầu đang chờ. */
    private function sla(?string $due): array
    {
        if (! $due) return ['state' => 'ok', 'hours' => null];
        $h = (int) round(now()->diffInMinutes(Carbon::parse($due), false) / 60);
        return ['state' => $h < 0 ? 'overdue' : ($h <= 24 ? 'soon' : 'ok'), 'hours' => $h];
    }

    private function pendingApprovals(int $limit = 0)
    {
        $q = DB::table('sm_apv_requests as r')->leftJoin('sm_apv_types as t', 't.code', '=', 'r.type_code')->where('r.status', 'pending')
            ->orderByRaw("FIELD(r.priority,'urgent','high','normal','low')")->orderBy('r.due_at');
        if ($limit) $q->limit($limit);
        return $q->get(['r.id', 'r.code', 'r.type_code', 't.name as type_name', 'r.title', 'r.description', 'r.requester_kind', 'r.requester_name', 'r.requester_info', 'r.priority', 'r.current_level', 'r.due_at', 'r.created_at', 'r.amount'])
            ->map(fn ($x) => (array) $x + ['sla' => $this->sla($x->due_at)]);
    }

    /* ---------------------------------------------------------------- ĐIỀU HÀNH */
    public function overview(Request $r)
    {
        $c = $this->d->ctx($r);
        $data = $this->d->remember($c, 'bgh:overview', 60, fn () => $this->buildOverview($c));
        return $this->d->ok($data, $this->d->metaCtx($c));
    }

    public function feed(Request $r)
    {
        $c = $this->d->ctx($r);
        $o = $this->d->remember($c, 'bgh:overview', 60, fn () => $this->buildOverview($c));
        return $this->d->ok(['items' => $o['attention'], 'count' => collect($o['attention'])->sum('count')]);
    }

    private function buildOverview(array $c): array
    {
        $facts = $this->d->facts($c); $classes = $this->d->classes($c); $t = $this->d->thresholds();
        $ref = $this->d->attRef($c); $late = $this->st->lateCounts();
        $avgs = array_values(array_filter(array_column($facts, 'avg'), fn ($v) => $v !== null));
        $dist = $this->d->dist($facts); $n = count($facts);

        $trend = []; $pres = 0; $tot = 0;
        if ($ref['ref']) {
            $rows = DB::table('sm_att_records')->where('school_year_id', $c['year'])->whereBetween('att_date', [Carbon::parse($ref['ref'])->subDays(13)->toDateString(), $ref['ref']])
                ->groupBy('att_date')->orderBy('att_date')->selectRaw("att_date d, COUNT(*) n, SUM(status='present') p, SUM(status='late') l, SUM(status='unexcused') u, SUM(status='excused') e")->get();
            foreach ($rows as $x) { $p = $x->p + ($late ? $x->l : 0); $tot += $x->n; $pres += $p; $trend[] = ['date' => $x->d, 'rate' => $this->d->pct($p, $x->n), 'unexcused' => (int) $x->u, 'excused' => (int) $x->e]; }
        }

        $pend = $this->pendingApprovals();
        $byType = $pend->groupBy('type_name')->map(fn ($g, $k) => ['type' => $k, 'n' => $g->count(), 'overdue' => $g->where('sla.state', 'overdue')->count()])->values();
        $overdue = $pend->where('sla.state', 'overdue')->count(); $soon = $pend->where('sla.state', 'soon')->count();

        $lp = DB::table('sm_lesson_plans')->groupBy('status')->selectRaw('status, COUNT(*) n')->pluck('n', 'status');
        $lpPending = DB::table('sm_lesson_plans as l')->join('sm_teachers as t', 't.id', '=', 'l.teacher_id')->leftJoin('sm_subjects as s', 's.id', '=', 'l.subject_id')->where('l.status', 'pending')
            ->orderBy('l.submitted_at')->limit(6)->get(['l.id', 'l.title', 'l.grade', 'l.week_no', 'l.submitted_at', 't.full_name as teacher', 's.name as subject']);

        $ob = DB::table('sm_ev_observations')->where('school_year_id', $c['year'])->selectRaw('COUNT(*) n, ROUND(AVG(total_score),1) avg_score')->first();
        $obRating = DB::table('sm_ev_observations')->where('school_year_id', $c['year'])->groupBy('rating')->selectRaw('rating, COUNT(*) n')->pluck('n', 'rating');
        $obSessions = DB::table('sm_ob_sessions as s')->leftJoin('sm_teachers as t', 't.id', '=', 's.observed_id')->where('s.status', 'scheduled')->orderBy('s.lesson_date')->limit(6)
            ->get(['s.id', 's.title', 's.kind', 's.lesson_date', 's.period', 's.class_name', 's.subject', 't.full_name as teacher']);

        $plans = DB::table('school_plans')->whereNull('deleted_at')->orderByRaw("FIELD(status,'running','pending','approved','draft')")->orderBy('start_date')->limit(8)
            ->get(['id', 'code', 'title', 'status', 'progress', 'priority', 'start_date', 'end_date', 'owner_name']);
        $tasksLate = DB::table('school_plan_tasks as k')->join('school_plans as p', 'p.id', '=', 'k.plan_id')->where('k.status', '!=', 'done')->whereDate('k.due_date', '<', now())->whereNull('p.deleted_at')->count();
        $tasksSoon = DB::table('school_plan_tasks as k')->join('school_plans as p', 'p.id', '=', 'k.plan_id')->where('k.status', '!=', 'done')->whereBetween('k.due_date', [now()->toDateString(), now()->addDays(14)->toDateString()])->whereNull('p.deleted_at')
            ->orderBy('k.due_date')->limit(6)->get(['k.id', 'k.title', 'k.due_date', 'k.assignee_name', 'p.title as plan']);
        $awards = DB::table('sm_award_nominations')->where('status', 'submitted')->count();
        $discPending = DB::table('sm_disc_records')->where('school_year_id', $c['year'])->where('status', 'pending')->count();
        $leaves = DB::table('sm_leave_requests')->where('status', 'pending')->count();

        $activity = DB::table('sm_apv_events as e')->join('sm_apv_requests as r', 'r.id', '=', 'e.request_id')->orderByDesc('e.created_at')->limit(10)
            ->get(['e.action', 'e.actor_name', 'e.note', 'e.created_at', 'r.title', 'r.code'])->map(fn ($x) => (array) $x);

        $teachers = DB::table('sm_teachers')->where('status', 'active')->count();
        $kpi = [
            'students' => $n, 'teachers' => $teachers, 'classes' => count($classes), 'homeroom' => count(array_filter($classes, fn ($k) => $k['gvcn'])),
            'avg' => $avgs ? round(array_sum($avgs) / count($avgs), 2) : null,
            'pass_rate' => $this->d->pct(count(array_filter($avgs, fn ($v) => $v >= $t['pass'])), count($avgs)),
            'good_rate' => $this->d->pct($dist['levels']['Giỏi'] + $dist['levels']['Khá'], $n),
            'att_rate' => $this->d->pct($pres, $tot), 'at_risk' => count(array_filter($facts, fn ($f) => $f['risk'] >= 2)),
            'approvals' => $pend->count(), 'approvals_overdue' => $overdue, 'approvals_soon' => $soon,
            'plans_pending' => (int) ($lp['pending'] ?? 0), 'plans_total' => (int) $lp->sum(), 'plans_approved' => (int) ($lp['approved'] ?? 0),
            'obs' => (int) $ob->n, 'obs_avg' => $ob->avg_score, 'tasks_late' => $tasksLate,
        ];

        $attention = [];
        $add = function (string $key, string $level, string $title, string $detail, int $count, string $href) use (&$attention) { if ($count > 0) $attention[] = compact('key', 'level', 'title', 'detail', 'count', 'href'); };
        $add('apv_overdue', 'danger', 'Yêu cầu quá hạn xử lý', 'Đã vượt thời hạn cam kết (SLA)', $overdue, '/bgh/dashboard/phe-duyet?sla=overdue');
        $add('apv_soon', 'warning', 'Yêu cầu sắp hết hạn', 'Còn dưới 24 giờ', $soon, '/bgh/dashboard/phe-duyet?sla=soon');
        $add('apv', 'info', 'Yêu cầu chờ phê duyệt', 'Đơn nghỉ, khen thưởng, kỷ luật, khiếu nại…', $pend->count(), '/bgh/dashboard/phe-duyet');
        $add('lesson_plans', 'warning', 'Giáo án chờ duyệt', 'Giáo viên đã nộp, chờ Ban giám hiệu', (int) ($lp['pending'] ?? 0), '/bgh/dashboard/chuyen-mon');
        $add('tasks_late', 'danger', 'Nhiệm vụ kế hoạch quá hạn', 'Trong các kế hoạch của trường', $tasksLate, '/bgh/dashboard/chuyen-mon');
        $add('awards', 'info', 'Đề cử khen thưởng chờ xét', 'Từ giáo viên chủ nhiệm', $awards, '/bgh/rewards');
        $add('discipline', 'warning', 'Biên bản vi phạm chờ duyệt', 'Giám thị đã lập', $discPending, '/bgh/dashboard/ky-luat');
        $add('at_risk', 'warning', 'Học sinh cần hỗ trợ', 'Có từ 2 dấu hiệu rủi ro', $kpi['at_risk'], '/bgh/dashboard/hoc-sinh?risk=1');
        $o = ['danger' => 0, 'warning' => 1, 'info' => 2]; usort($attention, fn ($a, $b) => $o[$a['level']] <=> $o[$b['level']]);

        return compact('kpi', 'attention', 'activity') + [
            'levels' => $dist['levels'], 'conduct' => $dist['conduct'], 'classes' => $classes, 'attendance' => ['trend' => $trend, 'ref' => $ref],
            'approvals' => ['queue' => $pend->take(7)->values(), 'by_type' => $byType],
            'lesson_plans' => ['counts' => $lp, 'pending' => $lpPending],
            'observations' => ['count' => (int) $ob->n, 'avg' => $ob->avg_score, 'rating' => $obRating, 'upcoming' => $obSessions],
            'plans' => $plans, 'tasks_soon' => $tasksSoon, 'extra' => ['awards' => $awards, 'leaves' => $leaves, 'discipline' => $discPending],
        ];
    }

    /* ---------------------------------------------------------------- PHÊ DUYỆT */
    public function approvals(Request $r)
    {
        $c = $this->d->ctx($r);
        $tab = in_array($r->query('tab'), ['pending', 'done'], true) ? $r->query('tab') : 'pending';
        $q = DB::table('sm_apv_requests as r')->leftJoin('sm_apv_types as t', 't.code', '=', 'r.type_code');
        $tab === 'pending' ? $q->where('r.status', 'pending') : $q->where('r.status', '!=', 'pending');
        if ($v = $r->query('type')) $q->where('r.type_code', $v);
        if ($v = $r->query('priority')) $q->where('r.priority', $v);
        if ($v = trim((string) $r->query('q'))) $q->where(fn ($w) => $w->where('r.title', 'like', "%$v%")->orWhere('r.requester_name', 'like', "%$v%")->orWhere('r.code', 'like', "%$v%"));
        $rows = $q->orderByRaw("FIELD(r.priority,'urgent','high','normal','low')")->orderBy($tab === 'pending' ? 'r.due_at' : 'r.decided_at', $tab === 'pending' ? 'asc' : 'desc')->limit(200)
            ->get(['r.id', 'r.code', 'r.type_code', 't.name as type_name', 'r.title', 'r.description', 'r.requester_kind', 'r.requester_name', 'r.requester_info', 'r.priority', 'r.status', 'r.current_level', 'r.due_at', 'r.created_at', 'r.amount', 'r.decided_by_name', 'r.decided_at', 'r.decision_note'])
            ->map(fn ($x) => (array) $x + ['sla' => $x->status === 'pending' ? $this->sla($x->due_at) : null]);
        if ($v = $r->query('sla')) $rows = $rows->filter(fn ($x) => ($x['sla']['state'] ?? '') === $v)->values();
        $count = DB::table('sm_apv_requests')->groupBy('status')->selectRaw('status, COUNT(*) n')->pluck('n', 'status');
        $types = DB::table('sm_apv_types')->where('is_active', 1)->orderBy('sort_order')->get(['code', 'name', 'sla_hours', 'approver_role'])
            ->map(fn ($t) => (array) $t + ['pending' => DB::table('sm_apv_requests')->where('type_code', $t->code)->where('status', 'pending')->count()]);
        $pend = $this->pendingApprovals();
        $dones = DB::table('sm_apv_requests')->whereNotNull('decided_at')->where('decided_at', '>=', now()->subDays(30));
        return $this->d->ok(['items' => $rows, 'counts' => $count, 'types' => $types,
            'sla' => ['overdue' => $pend->where('sla.state', 'overdue')->count(), 'soon' => $pend->where('sla.state', 'soon')->count(), 'ok' => $pend->where('sla.state', 'ok')->count()],
            'decided_30d' => (clone $dones)->count(), 'approved_30d' => (clone $dones)->where('status', 'approved')->count()], $this->d->metaCtx($c));
    }

    public function approval(Request $r, int $id)
    {
        $x = DB::table('sm_apv_requests as r')->leftJoin('sm_apv_types as t', 't.code', '=', 'r.type_code')->where('r.id', $id)->first(['r.*', 't.name as type_name', 't.sla_hours']);
        abort_if(! $x, 404, 'Không tìm thấy yêu cầu.');
        $events = DB::table('sm_apv_events')->where('request_id', $id)->orderBy('created_at')->get(['actor_name', 'action', 'note', 'created_at']);
        return $this->d->ok(['request' => (array) $x + ['payload_rows' => json_decode((string) $x->payload, true) ?: [], 'sla' => $x->status === 'pending' ? $this->sla($x->due_at) : null], 'events' => $events]);
    }

    /* ---------------------------------------------------------------- GIÁO VIÊN */
    public function teachers(Request $r)
    {
        $c = $this->d->ctx($r);
        $data = $this->d->remember($c, 'bgh:teachers', 90, fn () => $this->buildTeachers($c));
        return $this->d->ok($data, $this->d->metaCtx($c));
    }

    private function buildTeachers(array $c): array
    {
        $y = $c['year'];
        $ts = DB::table('sm_teachers as t')->leftJoin('sm_subjects as s', 's.id', '=', 't.main_subject_id')->where('t.status', 'active')->orderBy('t.full_name')
            ->get(['t.id', 't.code', 't.full_name', 't.gender', 't.position', 't.degree', 't.phone', 't.email', 't.hire_date', 's.name as subject']);
        $home = collect($this->d->classes($c))->filter(fn ($k) => $k['gvcn'])->keyBy(fn ($k) => $k['gvcn']['id']);
        $load = DB::table('sm_class_subjects as cs')->join('sm_classes as k', 'k.id', '=', 'cs.class_id')->where('k.school_year_id', $y)->groupBy('cs.teacher_id')->selectRaw('cs.teacher_id, COUNT(DISTINCT cs.class_id) classes, COUNT(*) assignments')->get()->keyBy('teacher_id');
        $per = DB::table('sm_timetable as tt')->join('sm_class_subjects as cs', 'cs.id', '=', 'tt.class_subject_id')->join('sm_classes as k', 'k.id', '=', 'cs.class_id')->where('k.school_year_id', $y)->groupBy('cs.teacher_id')->selectRaw('cs.teacher_id, COUNT(*) periods')->pluck('periods', 'teacher_id');
        $lp = DB::table('sm_lesson_plans')->groupBy('teacher_id', 'status')->selectRaw('teacher_id, status, COUNT(*) n')->get()->groupBy('teacher_id');
        $ob = DB::table('sm_ev_observations')->where('school_year_id', $y)->groupBy('teacher_id')->selectRaw("teacher_id, COUNT(*) n, ROUND(AVG(total_score),1) avg, SUM(rating='fail') fail, SUM(rating IN ('good','excellent')) good")->get()->keyBy('teacher_id');
        $res = DB::table('sm_class_subjects as cs')->join('sm_grades as g', fn ($j) => $j->on('g.class_id', '=', 'cs.class_id')->on('g.subject_id', '=', 'cs.subject_id'))
            ->where('g.school_year_id', $y)->where('g.semester', $c['sem'])->whereNotNull('g.tbm')->groupBy('cs.teacher_id')->selectRaw('cs.teacher_id, ROUND(AVG(g.tbm),2) avg')->pluck('avg', 'teacher_id');

        $rows = $ts->map(function ($t) use ($home, $load, $per, $lp, $ob, $res) {
            $l = ($lp[$t->id] ?? collect())->pluck('n', 'status'); $o = $ob[$t->id] ?? null; $p = (int) ($per[$t->id] ?? 0); $flags = [];
            if (($l['pending'] ?? 0) + ($l['revision'] ?? 0) > 0) $flags[] = 'giao_an';
            if ($o && $o->fail > 0) $flags[] = 'du_gio';
            if ($p > 20) $flags[] = 'qua_tai';
            return ['id' => (int) $t->id, 'code' => $t->code, 'name' => $t->full_name, 'gender' => $t->gender, 'subject' => $t->subject, 'position' => $t->position, 'degree' => $t->degree,
                'phone' => $t->phone, 'email' => $t->email, 'homeroom' => isset($home[$t->id]) ? ['id' => $home[$t->id]['id'], 'name' => $home[$t->id]['name'], 'avg' => $home[$t->id]['avg']] : null,
                'classes' => (int) ($load[$t->id]->classes ?? 0), 'periods' => $p, 'plans' => $l, 'plans_total' => (int) $l->sum(),
                'obs_n' => (int) ($o->n ?? 0), 'obs_avg' => $o->avg ?? null, 'obs_fail' => (int) ($o->fail ?? 0), 'student_avg' => $res[$t->id] ?? null, 'flags' => $flags];
        })->values();
        $pv = $rows->pluck('periods')->filter();
        return ['items' => $rows, 'summary' => ['total' => $rows->count(), 'homeroom' => $rows->whereNotNull('homeroom')->count(), 'avg_periods' => $pv->count() ? round($pv->avg(), 1) : null, 'max_periods' => $pv->max(),
            'plans_pending' => $rows->sum(fn ($x) => (int) ($x['plans']['pending'] ?? 0)), 'obs_total' => $rows->sum('obs_n'), 'obs_avg' => round((float) $rows->pluck('obs_avg')->filter()->avg(), 1), 'flagged' => $rows->filter(fn ($x) => $x['flags'])->count()]];
    }

    public function teacher(Request $r, int $id)
    {
        $c = $this->d->ctx($r); $y = $c['year'];
        $t = DB::table('sm_teachers as t')->leftJoin('sm_subjects as s', 's.id', '=', 't.main_subject_id')->where('t.id', $id)->first(['t.*', 's.name as subject']);
        abort_if(! $t, 404, 'Không tìm thấy giáo viên.');
        $assign = DB::table('sm_class_subjects as cs')->join('sm_classes as k', 'k.id', '=', 'cs.class_id')->join('sm_subjects as s', 's.id', '=', 'cs.subject_id')->where('cs.teacher_id', $id)->where('k.school_year_id', $y)->orderBy('k.grade')->orderBy('k.name')
            ->get(['cs.id', 'k.id as class_id', 'k.name as class_name', 's.id as subject_id', 's.name as subject'])
            ->map(function ($a) use ($y, $c) {
                $g = DB::table('sm_grades')->where('class_id', $a->class_id)->where('subject_id', $a->subject_id)->where('school_year_id', $y)->where('semester', $c['sem'])->whereNotNull('tbm')->selectRaw('ROUND(AVG(tbm),2) avg, SUM(tbm < 5) low, COUNT(*) n')->first();
                return (array) $a + ['periods' => DB::table('sm_timetable')->where('class_subject_id', $a->id)->count(), 'avg' => $g->avg ?? null, 'low' => (int) ($g->low ?? 0), 'students' => (int) ($g->n ?? 0)];
            });
        $plans = DB::table('sm_lesson_plans')->where('teacher_id', $id)->orderByDesc('updated_at')->limit(12)->get(['id', 'title', 'grade', 'week_no', 'status', 'submitted_at', 'reviewed_at', 'review_note']);
        $obs = DB::table('sm_ev_observations as o')->leftJoin('sm_classes as k', 'k.id', '=', 'o.class_id')->leftJoin('sm_subjects as s', 's.id', '=', 'o.subject_id')->where('o.teacher_id', $id)->orderByDesc('o.observed_on')->limit(10)
            ->get(['o.code', 'o.observed_on', 'o.period', 'o.topic', 'o.total_score', 'o.rating', 'o.strengths', 'o.weaknesses', 'o.suggestions', 'o.status', 'o.observer_name', 'k.name as class_name', 's.name as subject']);
        $home = collect($this->d->classes($c))->first(fn ($k) => ($k['gvcn']['id'] ?? 0) === $id);
        return $this->d->ok(['teacher' => (array) $t, 'assignments' => $assign, 'plans' => $plans, 'observations' => $obs, 'homeroom' => $home,
            'periods' => (int) $assign->sum('periods'), 'rating_labels' => self::RATING], $this->d->metaCtx($c));
    }

    /* ---------------------------------------------------------------- CHUYÊN MÔN */
    public function operations(Request $r)
    {
        $c = $this->d->ctx($r);
        $data = $this->d->remember($c, 'bgh:ops', 90, function () use ($c) {
            $lp = DB::table('sm_lesson_plans as l')->join('sm_teachers as t', 't.id', '=', 'l.teacher_id')->leftJoin('sm_subjects as s', 's.id', '=', 'l.subject_id')->orderByRaw("FIELD(l.status,'pending','revision','approved','draft')")->orderBy('l.submitted_at')
                ->get(['l.id', 'l.title', 'l.grade', 'l.week_no', 'l.status', 'l.submitted_at', 'l.reviewer_name', 'l.review_note', 't.id as teacher_id', 't.full_name as teacher', 's.name as subject']);
            $bySubject = DB::table('sm_lesson_plans as l')->leftJoin('sm_subjects as s', 's.id', '=', 'l.subject_id')->groupBy('s.name')->selectRaw("s.name, COUNT(*) n, SUM(l.status='approved') ok, SUM(l.status='pending') pend, SUM(l.status='revision') rev")->orderByDesc(DB::raw('COUNT(*)'))->get();
            $obsRating = DB::table('sm_ev_observations')->where('school_year_id', $c['year'])->groupBy('rating')->selectRaw('rating, COUNT(*) n')->pluck('n', 'rating');
            $obsMonth = DB::table('sm_ev_observations')->where('school_year_id', $c['year'])->groupBy(DB::raw("DATE_FORMAT(observed_on,'%Y-%m')"))->orderBy(DB::raw("DATE_FORMAT(observed_on,'%Y-%m')"))->selectRaw("DATE_FORMAT(observed_on,'%Y-%m') m, COUNT(*) n, ROUND(AVG(total_score),1) avg")->get();
            $obsLow = DB::table('sm_ev_observations as o')->join('sm_teachers as t', 't.id', '=', 'o.teacher_id')->leftJoin('sm_subjects as s', 's.id', '=', 'o.subject_id')->where('o.school_year_id', $c['year'])->where('o.rating', 'fail')->orderByDesc('o.observed_on')->limit(8)
                ->get(['o.code', 'o.observed_on', 'o.topic', 'o.total_score', 'o.status', 't.id as teacher_id', 't.full_name as teacher', 's.name as subject']);
            $sessions = DB::table('sm_ob_sessions as s')->leftJoin('sm_teachers as t', 't.id', '=', 's.observed_id')->orderBy('s.lesson_date')->get(['s.id', 's.title', 's.kind', 's.lesson_date', 's.period', 's.class_name', 's.subject', 's.status', 's.room', 't.full_name as teacher']);
            $plans = DB::table('school_plans')->whereNull('deleted_at')->orderByRaw("FIELD(status,'running','pending','approved','draft','done')")->orderBy('start_date')->get(['id', 'code', 'title', 'level', 'category', 'status', 'progress', 'priority', 'start_date', 'end_date', 'owner_name', 'budget', 'spent']);
            $tasks = DB::table('school_plan_tasks as k')->join('school_plans as p', 'p.id', '=', 'k.plan_id')->where('k.status', '!=', 'done')->whereNull('p.deleted_at')->orderBy('k.due_date')->limit(12)
                ->get(['k.id', 'k.title', 'k.due_date', 'k.assignee_name', 'k.priority', 'p.title as plan'])->map(fn ($x) => (array) $x + ['late' => Carbon::parse($x->due_date)->lt(now()->startOfDay())]);
            $exams = DB::table('sm_exam_periods')->where('school_year_id', $c['year'])->orderBy('start_date')->get(['grade', 'code', 'name', 'start_date', 'end_date']);
            return ['lesson_plans' => ['items' => $lp, 'by_subject' => $bySubject, 'counts' => $lp->groupBy('status')->map->count()],
                'observations' => ['rating' => $obsRating, 'monthly' => $obsMonth, 'low' => $obsLow, 'sessions' => $sessions, 'labels' => self::RATING],
                'plans' => $plans, 'tasks' => $tasks, 'exams' => $exams];
        });
        return $this->d->ok($data, $this->d->metaCtx($c));
    }
}
