<?php

namespace Modules\Dashboard\Controllers;

use App\Http\Controllers\Controller;
use Carbon\Carbon;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Modules\Dashboard\Services\DashboardService;
use Modules\Statistics\Services\StatService;

class ClassController extends Controller
{
    public function __construct(private DashboardService $d, private StatService $st) {}

    /** 18 lớp + 18 giáo viên chủ nhiệm (dùng cho cả trang "Lớp" và trang "GVCN"). */
    public function index(Request $r)
    {
        $c = $this->d->ctx($r);
        return $this->d->ok($this->d->classes($c), $this->d->metaCtx($c));
    }

    /** Chi tiết một lớp: danh sách từng học sinh, điểm theo môn, giáo viên bộ môn, cán bộ lớp, chuyên cần. */
    public function show(Request $r, int $id)
    {
        $c = $this->d->ctx($r);
        $class = collect($this->d->classes($c))->firstWhere('id', $id);
        abort_if(! $class, 404, 'Không tìm thấy lớp trong năm học này.');

        $students = array_values(array_filter($this->d->facts($c), fn ($f) => $f['class_id'] === $id));
        $subjects = DB::table('sm_grades as g')->join('sm_subjects as s', 's.id', '=', 'g.subject_id')
            ->where('g.class_id', $id)->where('g.school_year_id', $c['year'])->where('g.semester', $c['sem'])->where('s.kind', 'score')
            ->groupBy('s.id', 's.name', 's.sort_order')->orderBy('s.sort_order')
            ->selectRaw('s.id, s.name, ROUND(AVG(g.tbm),2) avg, MIN(g.tbm) mn, MAX(g.tbm) mx, SUM(g.tbm < ?) low', [$this->d->thresholds()['pass']])->get();
        $teachers = DB::table('sm_class_subjects as cs')->join('sm_subjects as s', 's.id', '=', 'cs.subject_id')
            ->leftJoin('sm_teachers as t', 't.id', '=', 'cs.teacher_id')->where('cs.class_id', $id)->orderBy('s.sort_order')
            ->get(['s.name as subject', 't.id as teacher_id', 't.full_name as teacher']);
        $labels = ['monitor' => 'Lớp trưởng', 'deputy_study' => 'Lớp phó học tập', 'deputy_labor' => 'Lớp phó lao động', 'deputy_culture' => 'Lớp phó văn thể'];
        $officers = DB::table('sm_class_officers as o')->join('sm_students as s', 's.id', '=', 'o.student_id')
            ->where('o.class_id', $id)->get(['o.role', 's.id', 's.full_name', 's.code'])
            ->map(fn ($o) => ['role' => $labels[$o->role] ?? $o->role, 'id' => $o->id, 'name' => $o->full_name, 'code' => $o->code]);

        $ref = $this->d->attRef($c); $trend = [];
        if ($ref['ref']) {
            $trend = DB::table('sm_att_records')->where('class_id', $id)->where('school_year_id', $c['year'])
                ->whereBetween('att_date', [Carbon::parse($ref['ref'])->subDays(29)->toDateString(), $ref['ref']])
                ->groupBy('att_date')->orderBy('att_date')
                ->selectRaw("att_date date, COUNT(*) n, SUM(status IN ('present'".($this->st->lateCounts() ? ",'late'" : '').")) p, SUM(status='unexcused') u")->get()
                ->map(fn ($x) => ['date' => $x->date, 'rate' => $this->d->pct($x->p, $x->n), 'unexcused' => (int) $x->u]);
        }
        $notes = DB::table('sm_dash_notes')->where('entity_type', 'class')->where('entity_id', $id)->orderByDesc('pinned')->orderByDesc('id')->limit(10)->get();

        return $this->d->ok(['class' => $class, 'students' => $students, 'subjects' => $subjects, 'teachers' => $teachers,
            'officers' => $officers, 'attendance' => $trend, 'notes' => $notes], $this->d->metaCtx($c));
    }
}
