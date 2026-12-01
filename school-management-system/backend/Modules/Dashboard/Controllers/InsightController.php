<?php

namespace Modules\Dashboard\Controllers;

use App\Http\Controllers\Controller;
use Carbon\Carbon;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Modules\Dashboard\Services\DashboardService;
use Modules\Statistics\Services\StatService;

/** Bốn màn phân tích: Học lực, Chuyên cần, Học phí, Kỷ luật – khen thưởng. */
class InsightController extends Controller
{
    public function __construct(private DashboardService $d, private StatService $st) {}

    private function slim(array $f): array
    {
        return array_intersect_key($f, array_flip(['id', 'code', 'name', 'class_id', 'class_name', 'grade', 'avg', 'avg_hk1', 'avg_hk2', 'level', 'low_subjects', 'att_rate', 'unexcused', 'conduct', 'debt', 'disc_points', 'risk', 'flags']));
    }

    /* ---------------------------------------------------------------- HỌC LỰC */
    public function academic(Request $r)
    {
        $c = $this->d->ctx($r);
        $data = $this->d->remember($c, 'academic', 120, function () use ($c) {
            $facts = array_values($this->d->facts($c));
            $withAvg = array_values(array_filter($facts, fn ($f) => $f['avg'] !== null));
            $t = $this->d->thresholds();

            $hist = array_fill(0, 10, 0);
            foreach ($withAvg as $f) $hist[min(9, (int) floor($f['avg']))]++;

            $subjects = DB::table('sm_grades as g')->join('sm_subjects as s', 's.id', '=', 'g.subject_id')
                ->where('g.school_year_id', $c['year'])->where('g.semester', $c['sem'])->where('s.kind', 'score')->whereNotNull('g.tbm')
                ->groupBy('s.id', 's.name', 's.sort_order')->orderBy('s.sort_order')
                ->selectRaw('s.id, s.name, ROUND(AVG(g.tbm),2) avg, MIN(g.tbm) mn, MAX(g.tbm) mx, ROUND(SUM(g.tbm>=?)/COUNT(*)*100,1) good_pct, ROUND(SUM(g.tbm<?)/COUNT(*)*100,1) low_pct', [$t['good'], $t['pass']])->get();

            $years = DB::table('sm_grades as g')->join('sm_subjects as s', fn ($j) => $j->on('s.id', '=', 'g.subject_id')->where('s.kind', 'score'))
                ->join('sm_school_years as y', 'y.id', '=', 'g.school_year_id')->whereNotNull('g.tbm')->groupBy('y.id', 'y.label', 'g.semester')->orderBy('y.id')->orderBy('g.semester')
                ->selectRaw('y.id, y.label, g.semester, ROUND(AVG(g.tbm),2) avg, COUNT(DISTINCT g.student_id) students')->get();

            $sorted = $withAvg; usort($sorted, fn ($a, $b) => $b['avg'] <=> $a['avg']);
            $improved = array_filter($facts, fn ($f) => $f['avg_hk1'] !== null && $f['avg_hk2'] !== null);
            $improved = array_map(fn ($f) => $this->slim($f) + ['delta' => round($f['avg_hk2'] - $f['avg_hk1'], 2)], $improved);
            usort($improved, fn ($a, $b) => $b['delta'] <=> $a['delta']);

            $byGrade = [];
            foreach ([10, 11, 12] as $g) { $rows = array_filter($facts, fn ($f) => $f['grade'] === $g); $byGrade[] = ['grade' => $g] + $this->d->dist($rows) + ['students' => count($rows)]; }
            $need = array_values(array_filter($facts, fn ($f) => $f['risk'] >= 2)); usort($need, fn ($a, $b) => $b['risk'] <=> $a['risk'] ?: ($a['avg'] ?? 0) <=> ($b['avg'] ?? 0));

            $classes = $this->d->classes($c); usort($classes, fn ($a, $b) => ($b['avg'] ?? 0) <=> ($a['avg'] ?? 0));
            return [
                'levels' => $this->d->dist($facts)['levels'], 'histogram' => $hist, 'by_grade' => $byGrade, 'subjects' => $subjects, 'years' => $years,
                'class_ranking' => array_map(fn ($k) => ['id' => $k['id'], 'name' => $k['name'], 'gvcn' => $k['gvcn']['name'] ?? null, 'avg' => $k['avg'], 'pass_rate' => $k['pass_rate'], 'levels' => $k['levels']], $classes),
                'top' => array_map([$this, 'slim'], array_slice($sorted, 0, 10)), 'bottom' => array_map([$this, 'slim'], array_slice(array_reverse($sorted), 0, 10)),
                'improved' => array_slice($improved, 0, 8), 'declined' => array_slice(array_reverse($improved), 0, 8),
                'need_support' => array_map([$this, 'slim'], array_slice($need, 0, 15)), 'need_support_total' => count($need), 'thresholds' => $t,
            ];
        });
        return $this->d->ok($data, $this->d->metaCtx($c));
    }

    /* ---------------------------------------------------------------- CHUYÊN CẦN */
    public function attendance(Request $r)
    {
        $c = $this->d->ctx($r);
        $days = in_array((int) $r->query('days'), [7, 14, 30, 60, 90], true) ? (int) $r->query('days') : 30;
        $data = $this->d->remember($c, "att:$days", 120, function () use ($c, $days) {
            $ref = $this->d->attRef($c);
            if (! $ref['ref']) return ['ref' => $ref, 'trend' => [], 'by_class' => [], 'status' => [], 'weekday' => [], 'top_absent' => [], 'heat' => [], 'classes' => []];
            $to = $ref['ref']; $from = Carbon::parse($to)->subDays($days - 1)->toDateString();
            $late = $this->st->lateCounts();
            $q = fn () => DB::table('sm_att_records')->where('school_year_id', $c['year'])->whereBetween('att_date', [$from, $to]);
            $pr = fn ($x) => $x->p + ($late ? $x->l : 0);

            $trend = $q()->groupBy('att_date')->orderBy('att_date')->selectRaw("att_date d, COUNT(*) n, SUM(status='present') p, SUM(status='late') l, SUM(status='excused') e, SUM(status='unexcused') u")->get()
                ->map(fn ($x) => ['date' => $x->d, 'rate' => $this->d->pct($pr($x), $x->n), 'late' => (int) $x->l, 'excused' => (int) $x->e, 'unexcused' => (int) $x->u]);
            $status = $q()->groupBy('status')->selectRaw('status, COUNT(*) n')->pluck('n', 'status');
            $wd = $q()->groupBy(DB::raw('WEEKDAY(att_date)'))->orderBy(DB::raw('WEEKDAY(att_date)'))->selectRaw("WEEKDAY(att_date) w, COUNT(*) n, SUM(status='present') p, SUM(status='late') l")->get()
                ->map(fn ($x) => ['weekday' => (int) $x->w, 'rate' => $this->d->pct($pr($x), $x->n)]);
            $names = collect($this->d->classes($c))->keyBy('id');
            $byClass = $q()->groupBy('class_id')->selectRaw("class_id, COUNT(*) n, SUM(status='present') p, SUM(status='late') l, SUM(status='excused') e, SUM(status='unexcused') u")->get()
                ->map(fn ($x) => ['id' => (int) $x->class_id, 'name' => $names[$x->class_id]['name'] ?? '?', 'gvcn' => $names[$x->class_id]['gvcn']['name'] ?? null,
                    'rate' => $this->d->pct($pr($x), $x->n), 'late' => (int) $x->l, 'excused' => (int) $x->e, 'unexcused' => (int) $x->u])->sortBy('name')->values();
            $top = $q()->whereIn('status', ['unexcused', 'late'])->groupBy('student_id')->orderByDesc(DB::raw("SUM(status='unexcused')"))->orderByDesc(DB::raw('COUNT(*)'))->limit(12)
                ->selectRaw("student_id, SUM(status='unexcused') u, SUM(status='late') l")->get();
            $facts = $this->d->facts($c);
            $topAbsent = $top->map(fn ($x) => ['id' => (int) $x->student_id, 'name' => $facts[$x->student_id]['name'] ?? '?', 'class_name' => $facts[$x->student_id]['class_name'] ?? '', 'unexcused' => (int) $x->u, 'late' => (int) $x->l]);
            // Bản đồ nhiệt: lớp × 14 ngày gần nhất có dữ liệu
            $heatDates = $trend->pluck('date')->slice(-14)->values();
            $heat = $q()->whereIn('att_date', $heatDates)->groupBy('class_id', 'att_date')->selectRaw("class_id, att_date d, COUNT(*) n, SUM(status='present') p, SUM(status='late') l")->get()
                ->groupBy('class_id')->map(fn ($g) => $g->mapWithKeys(fn ($x) => [$x->d => $this->d->pct($pr($x), $x->n)]));
            $heatRows = $names->map(fn ($k) => ['id' => $k['id'], 'name' => $k['name'], 'cells' => $heatDates->map(fn ($d) => $heat[$k['id']][$d] ?? null)->all()])->values();
            $leaves = DB::table('sm_leave_requests as l')->join('sm_students as s', 's.id', '=', 'l.student_id')->where('l.status', 'pending')->orderByDesc('l.created_at')->limit(8)
                ->get(['l.id', 's.id as student_id', 's.full_name', 'l.from_date', 'l.to_date', 'l.reason', 'l.created_at'])
                ->map(fn ($l) => (array) $l + ['class_name' => $facts[$l->student_id]['class_name'] ?? '']);
            return ['ref' => $ref, 'from' => $from, 'to' => $to, 'days' => $days, 'trend' => $trend, 'status' => $status, 'weekday' => $wd, 'by_class' => $byClass,
                'top_absent' => $topAbsent, 'heat' => ['dates' => $heatDates, 'rows' => $heatRows], 'pending_leaves' => $leaves, 'late_counts_as_present' => $late];
        });
        return $this->d->ok($data, $this->d->metaCtx($c));
    }

    /* ---------------------------------------------------------------- HỌC PHÍ */
    public function finance(Request $r)
    {
        $c = $this->d->ctx($r);
        $data = $this->d->remember($c, 'finance', 120, function () use ($c) {
            $facts = $this->d->facts($c);
            $inv = DB::table('sm_invoices as i')->leftJoin(DB::raw("(SELECT invoice_id, SUM(amount) paid FROM sm_payments WHERE status='confirmed' GROUP BY invoice_id) p"), 'p.invoice_id', '=', 'i.id')
                ->where('i.school_year_id', $c['year'])->get(['i.id', 'i.student_id', 'i.term', 'i.title', 'i.total', 'i.due_date', DB::raw('COALESCE(p.paid,0) paid')]);
            $billed = (int) $inv->sum('total'); $paid = (int) $inv->sum('paid');
            $terms = $inv->groupBy('term')->map(fn ($g, $k) => ['term' => $k, 'title' => $g->first()->title, 'billed' => (int) $g->sum('total'), 'paid' => (int) $g->sum('paid'), 'invoices' => $g->count(), 'full' => $g->filter(fn ($i) => $i->paid >= $i->total)->count()])->values();
            $today = now(); $aging = ['0-30' => 0, '31-60' => 0, '61-90' => 0, '>90' => 0]; $agingN = $aging;
            foreach ($inv as $i) {
                $left = $i->total - $i->paid; if ($left <= 0 || ! $i->due_date) continue;
                $over = (int) Carbon::parse($i->due_date)->diffInDays($today, false); if ($over <= 0) continue;
                $b = $over <= 30 ? '0-30' : ($over <= 60 ? '31-60' : ($over <= 90 ? '61-90' : '>90')); $aging[$b] += $left; $agingN[$b]++;
            }
            $byMethod = DB::table('sm_payments as p')->join('sm_invoices as i', 'i.id', '=', 'p.invoice_id')->where('i.school_year_id', $c['year'])->where('p.status', 'confirmed')
                ->groupBy('p.method')->selectRaw('p.method, COUNT(*) n, SUM(p.amount) amount')->get();
            $monthly = DB::table('sm_payments as p')->join('sm_invoices as i', 'i.id', '=', 'p.invoice_id')->where('i.school_year_id', $c['year'])->where('p.status', 'confirmed')
                ->groupBy(DB::raw("DATE_FORMAT(p.paid_at,'%Y-%m')"))->orderBy(DB::raw("DATE_FORMAT(p.paid_at,'%Y-%m')"))->selectRaw("DATE_FORMAT(p.paid_at,'%Y-%m') m, COUNT(*) n, SUM(p.amount) amount")->get();
            $classes = collect($this->d->classes($c))->map(fn ($k) => ['id' => $k['id'], 'name' => $k['name'], 'gvcn' => $k['gvcn']['name'] ?? null, 'billed' => $k['billed'], 'debt' => $k['debt'], 'paid_pct' => $k['paid_pct']])->sortByDesc('debt')->values();
            $debtors = array_values(array_filter($facts, fn ($f) => $f['debt'] > 0)); usort($debtors, fn ($a, $b) => $b['debt'] <=> $a['debt']);
            $pending = DB::table('sm_payments as p')->join('sm_students as s', 's.id', '=', 'p.student_id')->where('p.status', 'pending')->orderByDesc('p.created_at')->limit(15)
                ->get(['p.id', 'p.receipt_code', 'p.amount', 'p.method', 'p.created_at', 's.id as student_id', 's.full_name'])->map(fn ($p) => (array) $p + ['class_name' => $facts[$p->student_id]['class_name'] ?? '']);
            return ['billed' => $billed, 'paid' => $paid, 'debt' => max(0, $billed - $paid), 'paid_pct' => $this->d->pct($paid, $billed), 'terms' => $terms, 'aging' => $aging, 'aging_n' => $agingN,
                'by_method' => $byMethod, 'monthly' => $monthly, 'classes' => $classes, 'debtors' => array_map([$this, 'slim'], array_slice($debtors, 0, 20)), 'debtor_total' => count($debtors),
                'pending_payments' => $pending, 'pending_total' => DB::table('sm_payments')->where('status', 'pending')->count()];
        });
        return $this->d->ok($data, $this->d->metaCtx($c));
    }

    /* ---------------------------------------------------------------- KỶ LUẬT – KHEN THƯỞNG – THI ĐUA */
    public function discipline(Request $r)
    {
        $c = $this->d->ctx($r);
        $data = $this->d->remember($c, 'discipline', 120, function () use ($c) {
            $facts = $this->d->facts($c); $classes = collect($this->d->classes($c))->keyBy('id');
            $rec = fn () => DB::table('sm_disc_records as d')->where('d.school_year_id', $c['year']);
            $status = $rec()->groupBy('d.status')->selectRaw('d.status, COUNT(*) n')->pluck('n', 'status');
            $cats = $rec()->join('sm_disc_categories as k', 'k.id', '=', 'd.category_id')->groupBy('k.id', 'k.name', 'k.group_name', 'k.severity')->orderByDesc(DB::raw('COUNT(*)'))
                ->selectRaw('k.name, k.group_name, k.severity, COUNT(*) n, SUM(d.points) pts')->limit(10)->get();
            $monthly = $rec()->groupBy(DB::raw("DATE_FORMAT(d.occurred_at,'%Y-%m')"))->orderBy(DB::raw("DATE_FORMAT(d.occurred_at,'%Y-%m')"))->selectRaw("DATE_FORMAT(d.occurred_at,'%Y-%m') m, COUNT(*) n")->get();
            $byClass = $rec()->groupBy('d.class_id')->selectRaw('d.class_id, COUNT(*) n, SUM(d.points) pts')->get()->map(fn ($x) => ['id' => (int) $x->class_id, 'name' => $classes[$x->class_id]['name'] ?? '?', 'n' => (int) $x->n, 'points' => (int) $x->pts])->sortByDesc('n')->values();
            $pending = $rec()->join('sm_disc_categories as k', 'k.id', '=', 'd.category_id')->where('d.status', 'pending')->orderByDesc('d.occurred_at')->limit(20)
                ->get(['d.id', 'd.code', 'd.student_id', 'd.occurred_at', 'k.name as category', 'k.severity', 'd.points', 'd.reported_by_name'])->map(fn ($p) => (array) $p + ['student' => $facts[$p->student_id]['name'] ?? '?', 'class_name' => $facts[$p->student_id]['class_name'] ?? '']);
            $repeat = array_values(array_filter($facts, fn ($f) => $f['disc_n'] >= 2)); usort($repeat, fn ($a, $b) => $b['disc_points'] <=> $a['disc_points']);
            $comm = DB::table('sm_disc_commendations')->where('school_year_id', $c['year'])->groupBy('kind', 'status')->selectRaw('kind, status, COUNT(*) n, SUM(points) pts')->get();
            $commList = DB::table('sm_disc_commendations')->where('school_year_id', $c['year'])->orderByDesc('awarded_date')->limit(8)->get(['student_id', 'kind', 'title', 'points', 'awarded_date', 'status'])
                ->map(fn ($x) => (array) $x + ['student' => $facts[$x->student_id]['name'] ?? '?', 'class_name' => $facts[$x->student_id]['class_name'] ?? '']);
            $race = $classes->map(fn ($k) => ['id' => $k['id'], 'name' => $k['name'], 'gvcn' => $k['gvcn']['name'] ?? null, 'points' => $k['rw_points'], 'records' => $k['rw_n']])->sortByDesc('points')->values();
            return ['status' => $status, 'total' => (int) $status->sum(), 'categories' => $cats, 'monthly' => $monthly, 'by_class' => $byClass, 'pending' => $pending,
                'repeat' => array_map([$this, 'slim'], array_slice($repeat, 0, 10)), 'commendations' => $comm, 'commendation_list' => $commList, 'emulation' => $race];
        });
        return $this->d->ok($data, $this->d->metaCtx($c));
    }
}
