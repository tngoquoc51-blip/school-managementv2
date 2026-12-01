<?php

namespace Modules\Statistics\Controllers;

use App\Core\Traits\ApiResponse;
use Illuminate\Http\Request;
use Illuminate\Routing\Controller;
use Illuminate\Support\Facades\DB;
use Modules\Statistics\Middleware\ReportAccess;
use Modules\Statistics\Services\StatService;

/** Báo cáo thống kê — toàn bộ số liệu lấy trực tiếp từ các bảng sm_* trong school_db. */
class StatisticsController extends Controller
{
    use ApiResponse;

    public function __construct(private StatService $st) {}

    /* ============ META: dữ liệu cho bộ lọc ============ */
    public function meta(Request $r)
    {
        [$y, $s] = $this->st->context($r);
        return $this->success([
            'years' => $this->st->years(),
            'year' => $y, 'semester' => $s,
            'classes' => DB::table('sm_classes')->orderBy('school_year_id')->orderBy('grade')->orderBy('name')->get(['id', 'name', 'grade', 'school_year_id']),
            'subjects' => DB::table('sm_subjects')->where('kind', 'score')->orderBy('sort_order')->get(['id', 'code', 'name']),
            'thresholds' => $this->st->thresholds(),
            'can_finance' => $r->user()->hasAnyRole(ReportAccess::FINANCE_ROLES),
        ]);
    }

    /* ============ 1. TỔNG QUAN ============ */
    public function overview(Request $r)
    {
        [$y, $s] = $this->st->context($r);
        $t = $this->st->thresholds();
        $late = $this->st->lateCounts();

        $students = (int) DB::table('sm_enrollments')->where('school_year_id', $y)->distinct()->count('student_id');
        $classes  = (int) DB::table('sm_classes')->where('school_year_id', $y)->count();
        $teachers = (int) DB::table('sm_teachers')->count();

        $byGrade = DB::table('sm_enrollments as e')->join('sm_classes as c', 'c.id', '=', 'e.class_id')
            ->where('e.school_year_id', $y)->groupBy('c.grade')->orderBy('c.grade')
            ->selectRaw('c.grade as label, COUNT(*) as value')->get()
            ->map(fn ($x) => ['label' => 'Khối ' . $x->label, 'value' => (int) $x->value]);

        $gender = DB::table('sm_enrollments as e')->join('sm_students as st', 'st.id', '=', 'e.student_id')
            ->where('e.school_year_id', $y)->groupBy('st.gender')->selectRaw('st.gender as label, COUNT(*) as value')->get()
            ->map(fn ($x) => ['label' => $x->label, 'value' => (int) $x->value]);

        // học lực kỳ đang chọn
        $sub = $this->st->gradeQuery($y, $s)->groupBy('g.student_id')->select('g.student_id', DB::raw('AVG(g.tbm) as a'));
        $lv = DB::table(DB::raw('(' . $sub->toSql() . ') as t'))->mergeBindings($sub)
            ->selectRaw($this->st->levelCase($t) . ' as lv, COUNT(*) as c')->groupBy('lv')->pluck('c', 'lv');
        $levels = collect(StatService::LEVELS)->map(fn ($n) => ['label' => $n, 'value' => (int) ($lv[$n] ?? 0)])->values();
        $avg = $this->st->r1($this->st->gradeQuery($y, $s)->avg('g.tbm'), 2);

        // chuyên cần: 14 ngày có dữ liệu gần nhất
        // Bỏ qua ngày điểm danh chưa đủ (ít hơn 50% số lượt của ngày đầy đủ nhất) để biểu đồ không tụt giả
        $dayCounts = DB::table('sm_att_records')->where('school_year_id', $y)->groupBy('att_date')->orderByDesc('att_date')->limit(45)
            ->selectRaw('att_date as d, COUNT(*) as n')->get();
        $maxN = (int) $dayCounts->max('n');
        $dates = $dayCounts->filter(fn ($x) => $x->n >= $maxN * 0.5)->take(14)->pluck('d')->sort()->values();
        $trend = [];
        $rate30 = null;
        if ($dates->count()) {
            $rows = DB::table('sm_att_records')->where('school_year_id', $y)->whereBetween('att_date', [$dates->first(), $dates->last()])
                ->groupBy('att_date')->havingRaw('COUNT(*) >= ?', [$maxN * 0.5])->orderBy('att_date')
                ->selectRaw("att_date as d, ROUND((SUM(status='present') + $late*SUM(status='late'))/COUNT(*)*100,1) as v")->get();
            $trend = $rows->map(fn ($x) => ['label' => date('d/m', strtotime($x->d)), 'value' => (float) $x->v])->all();
            $end = $dates->last();
            $a = DB::table('sm_att_records')->where('school_year_id', $y)->whereBetween('att_date', [date('Y-m-d', strtotime("$end -29 days")), $end])
                ->selectRaw("(SUM(status='present') + $late*SUM(status='late'))/COUNT(*)*100 as v")->value('v');
            $rate30 = $this->st->r1($a);
        }

        // tài chính
        $canFin = $r->user()->hasAnyRole(ReportAccess::FINANCE_ROLES);
        $fin = $canFin ? $this->financeTotals($y) : ['billed' => 0, 'collected' => 0, 'debt' => 0, 'rate' => null, 'pending' => 0];

        // cảnh báo
        $alerts = [];
        $lowClass = $this->attendanceByClass($y, $late, $dates->count() ? date('Y-m-d', strtotime($dates->last() . ' -29 days')) : null, $dates->last(), null, null)->take(3);
        foreach ($lowClass as $c) if ($c['rate'] < 90) $alerts[] = ['level' => 'warn', 'text' => "Lớp {$c['label']} chuyên cần thấp: {$c['rate']}%", 'go' => 'attendance'];
        if (($fin['debt'] ?? 0) > 0) $alerts[] = ['level' => 'info', 'text' => 'Còn ' . number_format($fin['debt'], 0, ',', '.') . ' đ học phí chưa thu', 'go' => 'finance'];
        if ($fin['pending'] > 0) $alerts[] = ['level' => 'warn', 'text' => "{$fin['pending']} khoản thanh toán đang chờ xác nhận", 'go' => 'finance'];
        $weak = (int) ($lv['Yếu'] ?? 0) + (int) ($lv['Kém'] ?? 0);
        if ($weak > 0) $alerts[] = ['level' => 'warn', 'text' => "$weak học sinh học lực Yếu/Kém học kỳ $s", 'go' => 'academic'];
        $leave = (int) DB::table('sm_leave_requests')->where('status', 'pending')->count();
        if ($leave > 0) $alerts[] = ['level' => 'info', 'text' => "$leave đơn xin nghỉ đang chờ duyệt", 'go' => 'attendance'];

        return $this->success([
            'year' => $y, 'semester' => $s,
            'kpi' => ['students' => $students, 'teachers' => $teachers, 'classes' => $classes, 'attendance_rate' => $rate30, 'avg_score' => $avg,
                      'collect_rate' => $fin['rate'], 'debt' => $fin['debt']],
            'by_grade' => $byGrade, 'gender' => $gender, 'levels' => $levels, 'attendance_trend' => $trend,
            'monthly_collection' => $canFin ? $this->monthlyCollection($y) : [], 'alerts' => $alerts,
        ]);
    }

    /* ============ 2. HỌC SINH ============ */
    public function students(Request $r)
    {
        [$y] = $this->st->context($r);
        $grade = $r->query('grade');

        $q = DB::table('sm_classes as c')
            ->leftJoin('sm_enrollments as e', function ($j) use ($y) { $j->on('e.class_id', '=', 'c.id')->where('e.school_year_id', '=', $y); })
            ->leftJoin('sm_students as st', 'st.id', '=', 'e.student_id')
            ->where('c.school_year_id', $y)->groupBy('c.id', 'c.name', 'c.grade', 'c.capacity', 'c.homeroom_teacher_id')->orderBy('c.grade')->orderBy('c.name')
            ->selectRaw("c.id, c.name, c.grade, c.capacity, c.homeroom_teacher_id, COUNT(st.id) as total, SUM(st.gender='Nam') as male, SUM(st.gender<>'Nam') as female");
        if ($grade) $q->where('c.grade', (int) $grade);
        $teachers = DB::table('sm_teachers')->pluck('full_name', 'id');
        $classes = $q->get()->map(fn ($c) => [
            'id' => $c->id, 'name' => $c->name, 'grade' => (int) $c->grade, 'capacity' => (int) $c->capacity, 'total' => (int) $c->total,
            'male' => (int) $c->male, 'female' => (int) $c->female, 'fill' => $c->capacity ? round($c->total / $c->capacity * 100) : 0,
            'homeroom' => $teachers[$c->homeroom_teacher_id] ?? null,
        ]);

        $base = DB::table('sm_enrollments as e')->join('sm_students as st', 'st.id', '=', 'e.student_id')->join('sm_classes as c', 'c.id', '=', 'e.class_id')->where('e.school_year_id', $y);
        if ($grade) $base->where('c.grade', (int) $grade);

        $birth = (clone $base)->groupBy(DB::raw('YEAR(st.birth_date)'))->orderBy(DB::raw('YEAR(st.birth_date)'))
            ->selectRaw('YEAR(st.birth_date) as label, COUNT(*) as value')->get()->map(fn ($x) => ['label' => (string) $x->label, 'value' => (int) $x->value]);
        $admission = (clone $base)->groupBy('st.admission_year')->orderBy('st.admission_year')
            ->selectRaw('st.admission_year as label, COUNT(*) as value')->get()->map(fn ($x) => ['label' => 'Khóa ' . $x->label, 'value' => (int) $x->value]);
        $gender = (clone $base)->groupBy('st.gender')->selectRaw('st.gender as label, COUNT(*) as value')->get()->map(fn ($x) => ['label' => $x->label, 'value' => (int) $x->value]);

        return $this->success([
            'kpi' => ['total' => $classes->sum('total'), 'classes' => $classes->count(), 'capacity' => $classes->sum('capacity'),
                      'avg_size' => $classes->count() ? round($classes->sum('total') / $classes->count(), 1) : 0,
                      'male' => $classes->sum('male'), 'female' => $classes->sum('female')],
            'classes' => $classes, 'gender' => $gender, 'birth_year' => $birth, 'admission' => $admission,
        ]);
    }

    /** Chi tiết 1 lớp: danh sách học sinh + điểm TB + vắng + hạnh kiểm */
    public function classDetail(Request $r, int $id)
    {
        [$y, $s] = $this->st->context($r);
        $cls = DB::table('sm_classes')->find($id);
        if (! $cls) return $this->error('Không tìm thấy lớp', 404);

        $avg = $this->st->gradeQuery($y, $s, null, $id)->groupBy('g.student_id')->selectRaw('g.student_id, AVG(g.tbm) as a')->pluck('a', 'student_id');
        $abs = DB::table('sm_att_records')->where('school_year_id', $y)->where('class_id', $id)
            ->groupBy('student_id')->selectRaw("student_id, SUM(status='excused') as ex, SUM(status='unexcused') as un, SUM(status='late') as lt")->get()->keyBy('student_id');
        $con = DB::table('sm_conduct')->where('school_year_id', $y)->pluck('year_result', 'student_id');

        $rows = DB::table('sm_enrollments as e')->join('sm_students as st', 'st.id', '=', 'e.student_id')
            ->where('e.school_year_id', $y)->where('e.class_id', $id)->orderBy('st.full_name')
            ->get(['st.id', 'st.code', 'st.full_name', 'st.gender', 'st.birth_date'])
            ->map(fn ($x) => [
                'id' => $x->id, 'code' => $x->code, 'name' => $x->full_name, 'gender' => $x->gender, 'birth_date' => $x->birth_date,
                'avg' => isset($avg[$x->id]) ? round($avg[$x->id], 2) : null,
                'excused' => (int) ($abs[$x->id]->ex ?? 0), 'unexcused' => (int) ($abs[$x->id]->un ?? 0), 'late' => (int) ($abs[$x->id]->lt ?? 0),
                'conduct' => $con[$x->id] ?? null,
            ]);
        return $this->success(['class' => ['id' => $cls->id, 'name' => $cls->name, 'grade' => $cls->grade], 'semester' => $s, 'students' => $rows]);
    }

    /* ============ 3. HỌC TẬP ============ */
    public function academic(Request $r)
    {
        [$y, $s] = $this->st->context($r);
        $grade = $r->query('grade'); $classId = $r->query('class_id'); $subjectId = $r->query('subject_id');
        $t = $this->st->thresholds();
        $gq = fn () => $this->st->gradeQuery($y, $s, $grade, $classId, $subjectId);

        $perStudent = $gq()->groupBy('g.student_id')->select('g.student_id', DB::raw('MAX(g.class_id) as class_id'), DB::raw('AVG(g.tbm) as a'));
        $total = (int) DB::table(DB::raw('(' . $perStudent->toSql() . ') as t'))->mergeBindings($perStudent)->count();
        $lvRaw = DB::table(DB::raw('(' . $perStudent->toSql() . ') as t'))->mergeBindings($perStudent)
            ->selectRaw($this->st->levelCase($t) . ' as lv, COUNT(*) as c')->groupBy('lv')->pluck('c', 'lv');
        $levels = collect(StatService::LEVELS)->map(fn ($n) => ['label' => $n, 'value' => (int) ($lvRaw[$n] ?? 0)])->values();

        $passN = (int) DB::table(DB::raw('(' . $perStudent->toSql() . ') as t'))->mergeBindings($perStudent)->where('a', '>=', $t['pass'])->count();
        $exN   = (int) DB::table(DB::raw('(' . $perStudent->toSql() . ') as t'))->mergeBindings($perStudent)->where('a', '>=', $t['excellent'])->count();

        $bySubject = $gq()->groupBy('sb.id', 'sb.name', 'sb.sort_order')->orderBy('sb.sort_order')
            ->selectRaw('sb.name as label, ROUND(AVG(g.tbm),2) as value, COUNT(*) as n, MIN(g.tbm) as mn, MAX(g.tbm) as mx')->get()
            ->map(fn ($x) => ['label' => $x->label, 'value' => (float) $x->value, 'n' => (int) $x->n, 'min' => (float) $x->mn, 'max' => (float) $x->mx]);

        $byClass = $gq()->groupBy('c.id', 'c.name', 'c.grade')->orderBy('c.grade')->orderBy('c.name')
            ->selectRaw('c.id, c.name as label, c.grade, ROUND(AVG(g.tbm),2) as value, COUNT(DISTINCT g.student_id) as students')->get()
            ->map(fn ($x) => ['id' => $x->id, 'label' => $x->label, 'grade' => (int) $x->grade, 'value' => (float) $x->value, 'students' => (int) $x->students]);

        $hist = $gq()->groupBy(DB::raw('LEAST(FLOOR(g.tbm),9)'))->orderBy(DB::raw('LEAST(FLOOR(g.tbm),9)'))
            ->selectRaw('LEAST(FLOOR(g.tbm),9) as b, COUNT(*) as c')->pluck('c', 'b');
        $histogram = collect(range(0, 9))->map(fn ($i) => ['label' => $i . '–' . ($i + 1), 'value' => (int) ($hist[$i] ?? 0)])->values();

        $names = fn ($ids) => DB::table('sm_students')->whereIn('id', $ids)->pluck('full_name', 'id');
        $cnames = DB::table('sm_classes')->pluck('name', 'id');
        $topRows = DB::table(DB::raw('(' . $perStudent->toSql() . ') as t'))->mergeBindings($perStudent)->orderByDesc('a')->limit(10)->get();
        $lowRows = DB::table(DB::raw('(' . $perStudent->toSql() . ') as t'))->mergeBindings($perStudent)->where('a', '<', $t['pass'])->orderBy('a')->limit(10)->get();
        $nm = $names($topRows->pluck('student_id')->merge($lowRows->pluck('student_id'))->all());
        $fmt = fn ($x) => ['id' => $x->student_id, 'name' => $nm[$x->student_id] ?? '—', 'class' => $cnames[$x->class_id] ?? '—', 'avg' => round($x->a, 2)];

        // hạnh kiểm
        $col = $s === 2 ? 'cd.hk2' : 'cd.hk1';
        $cq = DB::table('sm_conduct as cd')
            ->join('sm_enrollments as e', function ($j) { $j->on('e.student_id', '=', 'cd.student_id')->on('e.school_year_id', '=', 'cd.school_year_id'); })
            ->join('sm_classes as c', 'c.id', '=', 'e.class_id')->where('cd.school_year_id', $y);
        if ($grade) $cq->where('c.grade', (int) $grade);
        if ($classId) $cq->where('e.class_id', (int) $classId);
        $order = ['Tốt', 'Khá', 'Đạt', 'Chưa đạt'];
        $conduct = (clone $cq)->groupBy($col)->selectRaw("$col as lv, COUNT(*) as c")->pluck('c', 'lv');
        $conductY = (clone $cq)->groupBy('cd.year_result')->selectRaw('cd.year_result as lv, COUNT(*) as c')->pluck('c', 'lv');
        $mk = fn ($m) => collect($order)->map(fn ($n) => ['label' => $n, 'value' => (int) ($m[$n] ?? 0)])->values();

        // tiến độ nhập điểm theo lớp
        $filled = DB::table('sm_grades as g')->join('sm_classes as c', 'c.id', '=', 'g.class_id')->join('sm_subjects as sb', 'sb.id', '=', 'g.subject_id')
            ->where('g.school_year_id', $y)->where('g.semester', $s)->whereNotNull('g.tbm')->where('sb.kind', 'score')->groupBy('g.class_id')
            ->selectRaw('g.class_id, COUNT(*) as n')->pluck('n', 'class_id');
        $enr = DB::table('sm_enrollments')->where('school_year_id', $y)->groupBy('class_id')->selectRaw('class_id, COUNT(*) as n')->pluck('n', 'class_id');
        $subj = DB::table('sm_class_subjects as cs')->join('sm_subjects as sb', 'sb.id', '=', 'cs.subject_id')->where('sb.kind', 'score')->groupBy('cs.class_id')
            ->selectRaw('cs.class_id, COUNT(*) as n')->pluck('n', 'class_id');
        $pq = DB::table('sm_classes')->where('school_year_id', $y)->orderBy('grade')->orderBy('name');
        if ($grade) $pq->where('grade', (int) $grade);
        if ($classId) $pq->where('id', (int) $classId);
        $progress = $pq->get(['id', 'name', 'grade'])->map(function ($c) use ($filled, $enr, $subj) {
            $exp = (int) ($enr[$c->id] ?? 0) * (int) ($subj[$c->id] ?? 0);
            $f = (int) ($filled[$c->id] ?? 0);
            return ['label' => $c->name, 'filled' => $f, 'expected' => $exp, 'value' => $exp ? min(100, round($f / $exp * 100, 1)) : 0];
        });

        return $this->success([
            'semester' => $s,
            'kpi' => ['students' => $total, 'avg' => $this->st->r1($gq()->avg('g.tbm'), 2), 'pass_rate' => $total ? round($passN / $total * 100, 1) : null,
                      'excellent_rate' => $total ? round($exN / $total * 100, 1) : null, 'weak' => (int) ($lvRaw['Yếu'] ?? 0) + (int) ($lvRaw['Kém'] ?? 0)],
            'levels' => $levels, 'by_subject' => $bySubject, 'by_class' => $byClass, 'histogram' => $histogram,
            'top' => $topRows->map($fmt)->values(), 'support' => $lowRows->map($fmt)->values(),
            'conduct' => $mk($conduct), 'conduct_year' => $mk($conductY), 'progress' => $progress,
        ]);
    }

    /* ============ 4. CHUYÊN CẦN ============ */
    public function attendance(Request $r)
    {
        [$y] = $this->st->context($r);
        $late = $this->st->lateCounts();
        $grade = $r->query('grade'); $classId = $r->query('class_id');
        $max = DB::table('sm_att_records')->where('school_year_id', $y)->max('att_date');
        $to = $r->query('to') ?: $max;
        $from = $r->query('from') ?: ($to ? date('Y-m-d', strtotime("$to -29 days")) : null);
        if (! $to) return $this->success(['empty' => true, 'range' => ['from' => null, 'to' => null]]);

        $base = fn () => $this->attBase($y, $from, $to, $grade, $classId);
        $k = $base()->selectRaw("COUNT(*) as total, SUM(r.status='present') as present, SUM(r.status='late') as late, SUM(r.status='excused') as excused, SUM(r.status='unexcused') as unexcused")->first();
        $total = (int) $k->total;
        $rate = $total ? round(((int) $k->present + $late * (int) $k->late) / $total * 100, 1) : null;

        $days = $base()->groupBy('r.att_date')->orderBy('r.att_date')
            ->selectRaw("r.att_date as d, COUNT(*) as n, ROUND((SUM(r.status='present') + $late*SUM(r.status='late'))/COUNT(*)*100,1) as v, SUM(r.status IN ('excused','unexcused')) as a")->get();
        $maxDay = (int) $days->max('n');
        $partial = $days->filter(fn ($x) => $x->n < $maxDay * 0.5)->count(); // ngày điểm danh chưa đủ, không vẽ lên biểu đồ
        $trend = $days->filter(fn ($x) => $x->n >= $maxDay * 0.5)
            ->map(fn ($x) => ['label' => date('d/m', strtotime($x->d)), 'value' => (float) $x->v, 'absent' => (int) $x->a])->values();

        $weekday = $base()->groupBy(DB::raw('WEEKDAY(r.att_date)'))->orderBy(DB::raw('WEEKDAY(r.att_date)'))
            ->selectRaw("WEEKDAY(r.att_date) as w, ROUND((SUM(r.status='present') + $late*SUM(r.status='late'))/COUNT(*)*100,1) as v")->get();
        $wn = ['Thứ 2', 'Thứ 3', 'Thứ 4', 'Thứ 5', 'Thứ 6', 'Thứ 7', 'CN'];
        $weekday = $weekday->map(fn ($x) => ['label' => $wn[$x->w], 'value' => (float) $x->v]);

        $byClass = $this->attendanceByClass($y, $late, $from, $to, $grade, $classId);

        $top = $base()->groupBy('r.student_id')->havingRaw("SUM(r.status IN ('excused','unexcused')) > 0")
            ->orderByRaw("SUM(r.status='unexcused') DESC, SUM(r.status='excused') DESC")->limit(15)
            ->selectRaw("r.student_id, MAX(r.class_id) as class_id, SUM(r.status='excused') as ex, SUM(r.status='unexcused') as un, SUM(r.status='late') as lt")->get();
        $nm = DB::table('sm_students')->whereIn('id', $top->pluck('student_id'))->pluck('full_name', 'id');
        $cn = DB::table('sm_classes')->pluck('name', 'id');
        $topOut = $top->map(fn ($x) => ['id' => $x->student_id, 'name' => $nm[$x->student_id] ?? '—', 'class' => $cn[$x->class_id] ?? '—', 'excused' => (int) $x->ex, 'unexcused' => (int) $x->un, 'late' => (int) $x->lt]);

        return $this->success([
            'range' => ['from' => $from, 'to' => $to, 'max' => $max],
            'kpi' => ['total' => $total, 'rate' => $rate, 'present' => (int) $k->present, 'late' => (int) $k->late, 'excused' => (int) $k->excused, 'unexcused' => (int) $k->unexcused,
                      'leave_pending' => (int) DB::table('sm_leave_requests')->where('status', 'pending')->count(), 'late_counts_present' => (bool) $late],
            'status' => [['label' => 'Có mặt', 'value' => (int) $k->present], ['label' => 'Đi muộn', 'value' => (int) $k->late],
                         ['label' => 'Vắng có phép', 'value' => (int) $k->excused], ['label' => 'Vắng không phép', 'value' => (int) $k->unexcused]],
            'partial_days' => $partial, 'trend' => $trend, 'weekday' => $weekday, 'by_class' => $byClass->values(), 'top_absent' => $topOut,
        ]);
    }

    private function attBase(int $y, $from, $to, $grade, $classId)
    {
        $q = DB::table('sm_att_records as r')->join('sm_classes as c', 'c.id', '=', 'r.class_id')->where('r.school_year_id', $y);
        if ($from) $q->where('r.att_date', '>=', $from);
        if ($to) $q->where('r.att_date', '<=', $to);
        if ($grade) $q->where('c.grade', (int) $grade);
        if ($classId) $q->where('r.class_id', (int) $classId);
        return $q;
    }

    /** Tỷ lệ chuyên cần theo lớp, sắp xếp thấp → cao */
    private function attendanceByClass(int $y, int $late, $from, $to, $grade, $classId)
    {
        if (! $to) return collect();
        return $this->attBase($y, $from, $to, $grade, $classId)->groupBy('c.id', 'c.name')
            ->selectRaw("c.id, c.name as label, ROUND((SUM(r.status='present') + $late*SUM(r.status='late'))/COUNT(*)*100,1) as rate, SUM(r.status='unexcused') as un, SUM(r.status='excused') as ex")
            ->get()->map(fn ($x) => ['id' => $x->id, 'label' => $x->label, 'rate' => (float) $x->rate, 'value' => (float) $x->rate, 'unexcused' => (int) $x->un, 'excused' => (int) $x->ex])
            ->sortBy('rate')->values();
    }

    /* ============ 5. TÀI CHÍNH ============ */
    private function denyFinance(Request $r)
    {
        return $r->user()->hasAnyRole(ReportAccess::FINANCE_ROLES) ? null : $this->error('Bạn không có quyền xem báo cáo tài chính.', 403);
    }

    private const INV = "(SELECT i.id, i.student_id, i.term, i.total, i.discount, i.subtotal, i.school_year_id,
        COALESCE((SELECT SUM(p.amount) FROM sm_payments p WHERE p.invoice_id=i.id AND p.status='confirmed'),0) AS paid
        FROM sm_invoices i WHERE i.status='issued' AND i.school_year_id = ?) AS x";

    private function financeTotals(int $y): array
    {
        $r = DB::selectOne('SELECT COALESCE(SUM(total),0) billed, COALESCE(SUM(LEAST(paid,total)),0) collected, COALESCE(SUM(GREATEST(total-paid,0)),0) debt, COALESCE(SUM(discount),0) discount, COUNT(*) n FROM ' . self::INV, [$y]);
        $pending = (int) DB::selectOne("SELECT COUNT(*) c FROM sm_payments p JOIN sm_invoices i ON i.id=p.invoice_id WHERE p.status='pending' AND i.school_year_id=?", [$y])->c;
        $billed = (int) $r->billed;
        return ['billed' => $billed, 'collected' => (int) $r->collected, 'debt' => (int) $r->debt, 'discount' => (int) $r->discount, 'invoices' => (int) $r->n,
                'rate' => $billed ? round($r->collected / $billed * 100, 1) : null, 'pending' => $pending];
    }

    private function monthlyCollection(int $y)
    {
        return collect(DB::select("SELECT DATE_FORMAT(p.paid_at,'%Y-%m') m, SUM(p.amount) v FROM sm_payments p JOIN sm_invoices i ON i.id=p.invoice_id
            WHERE p.status='confirmed' AND i.school_year_id=? GROUP BY m ORDER BY m", [$y]))
            ->map(fn ($x) => ['label' => substr($x->m, 5, 2) . '/' . substr($x->m, 2, 2), 'value' => (int) $x->v]);
    }

    public function finance(Request $r)
    {
        if ($d = $this->denyFinance($r)) return $d;
        [$y] = $this->st->context($r);
        $tot = $this->financeTotals($y);

        $terms = ['YEAR' => 'Đầu năm', 'HK1' => 'Học kỳ 1', 'HK2' => 'Học kỳ 2'];
        $byTerm = collect(DB::select('SELECT term, SUM(total) billed, SUM(LEAST(paid,total)) collected, SUM(GREATEST(total-paid,0)) debt, COUNT(*) n FROM ' . self::INV . ' GROUP BY term ORDER BY FIELD(term,"YEAR","HK1","HK2")', [$y]))
            ->map(fn ($x) => ['label' => $terms[$x->term] ?? $x->term, 'billed' => (int) $x->billed, 'collected' => (int) $x->collected, 'debt' => (int) $x->debt, 'invoices' => (int) $x->n,
                              'rate' => $x->billed ? round($x->collected / $x->billed * 100, 1) : null]);

        $mth = ['cash' => 'Tiền mặt', 'bank_transfer' => 'Chuyển khoản', 'card' => 'Thẻ', 'ewallet' => 'Ví điện tử'];
        $byMethod = collect(DB::select("SELECT p.method, SUM(p.amount) v, COUNT(*) n FROM sm_payments p JOIN sm_invoices i ON i.id=p.invoice_id WHERE p.status='confirmed' AND i.school_year_id=? GROUP BY p.method", [$y]))
            ->map(fn ($x) => ['label' => $mth[$x->method] ?? $x->method, 'value' => (int) $x->v, 'count' => (int) $x->n]);

        $byGrade = collect(DB::select('SELECT c.grade, SUM(x.total) billed, SUM(LEAST(x.paid,x.total)) collected, SUM(GREATEST(x.total-x.paid,0)) debt
            FROM ' . self::INV . ' JOIN sm_enrollments e ON e.student_id=x.student_id AND e.school_year_id=x.school_year_id JOIN sm_classes c ON c.id=e.class_id GROUP BY c.grade ORDER BY c.grade', [$y]))
            ->map(fn ($x) => ['label' => 'Khối ' . $x->grade, 'billed' => (int) $x->billed, 'collected' => (int) $x->collected, 'debt' => (int) $x->debt,
                              'rate' => $x->billed ? round($x->collected / $x->billed * 100, 1) : null]);

        $debtors = DB::select('SELECT x.student_id, SUM(GREATEST(x.total-x.paid,0)) debt, COUNT(*) n FROM ' . self::INV . ' GROUP BY x.student_id HAVING debt > 0 ORDER BY debt DESC LIMIT 15', [$y]);
        $ids = collect($debtors)->pluck('student_id')->all();
        $nm = DB::table('sm_students')->whereIn('id', $ids)->pluck('full_name', 'id');
        $code = DB::table('sm_students')->whereIn('id', $ids)->pluck('code', 'id');
        $cls = DB::table('sm_enrollments as e')->join('sm_classes as c', 'c.id', '=', 'e.class_id')->where('e.school_year_id', $y)->whereIn('e.student_id', $ids)->pluck('c.name', 'e.student_id');
        $top = collect($debtors)->map(fn ($x) => ['id' => $x->student_id, 'code' => $code[$x->student_id] ?? '', 'name' => $nm[$x->student_id] ?? '—', 'class' => $cls[$x->student_id] ?? '—', 'debt' => (int) $x->debt, 'invoices' => (int) $x->n]);
        $debtStudents = (int) DB::selectOne('SELECT COUNT(*) c FROM (SELECT x.student_id, SUM(GREATEST(x.total-x.paid,0)) d FROM ' . self::INV . ' GROUP BY x.student_id HAVING d > 0) q', [$y])->c;

        return $this->success([
            'kpi' => $tot + ['debt_students' => $debtStudents],
            'by_term' => $byTerm, 'by_method' => $byMethod, 'by_grade' => $byGrade, 'monthly' => $this->monthlyCollection($y), 'debtors' => $top,
        ]);
    }

    /* ============ 6. GIÁO VIÊN ============ */
    public function teachers(Request $r)
    {
        [$y] = $this->st->context($r);
        $subjects = DB::table('sm_subjects')->pluck('name', 'id');

        $bySubject = DB::table('sm_teachers')->groupBy('main_subject_id')->selectRaw('main_subject_id as sid, COUNT(*) as n')->get()
            ->map(fn ($x) => ['label' => $subjects[$x->sid] ?? 'Khác', 'value' => (int) $x->n])->sortByDesc('value')->values();
        $gender = DB::table('sm_teachers')->groupBy('gender')->selectRaw('gender as label, COUNT(*) as value')->get()->map(fn ($x) => ['label' => $x->label, 'value' => (int) $x->value]);

        $load = DB::table('sm_class_subjects as cs')->join('sm_classes as c', function ($j) use ($y) { $j->on('c.id', '=', 'cs.class_id')->where('c.school_year_id', '=', $y); })
            ->join('sm_subjects as sb', 'sb.id', '=', 'cs.subject_id')->groupBy('cs.teacher_id')
            ->selectRaw('cs.teacher_id, COUNT(DISTINCT cs.class_id) as classes, COUNT(DISTINCT cs.subject_id) as subjects, SUM(sb.periods_per_week) as periods')->get()->keyBy('teacher_id');
        $home = DB::table('sm_classes')->where('school_year_id', $y)->whereNotNull('homeroom_teacher_id')->pluck('name', 'homeroom_teacher_id');
        $limit = 20;

        $rows = DB::table('sm_teachers')->orderBy('full_name')->get(['id', 'code', 'full_name', 'gender', 'main_subject_id'])->map(function ($t) use ($load, $home, $subjects, $limit) {
            $l = $load[$t->id] ?? null; $p = (int) ($l->periods ?? 0);
            return ['id' => $t->id, 'code' => $t->code, 'name' => $t->full_name, 'gender' => $t->gender, 'subject' => $subjects[$t->main_subject_id] ?? '—',
                    'classes' => (int) ($l->classes ?? 0), 'subjects' => (int) ($l->subjects ?? 0), 'periods' => $p, 'homeroom' => $home[$t->id] ?? null,
                    'status' => $p === 0 ? 'none' : ($p > $limit ? 'over' : 'ok')];
        })->sortByDesc('periods')->values();

        return $this->success([
            'kpi' => ['total' => $rows->count(), 'assigned' => $rows->where('periods', '>', 0)->count(), 'unassigned' => $rows->where('periods', 0)->count(),
                      'over' => $rows->where('status', 'over')->count(), 'avg_periods' => $rows->where('periods', '>', 0)->count() ? round($rows->where('periods', '>', 0)->avg('periods'), 1) : 0,
                      'homeroom' => $rows->whereNotNull('homeroom')->count(), 'limit' => $limit],
            'by_subject' => $bySubject, 'gender' => $gender, 'rows' => $rows,
            'periods_chart' => $rows->where('periods', '>', 0)->take(12)->map(fn ($x) => ['label' => $x['name'], 'value' => $x['periods']])->values(),
        ]);
    }
}
