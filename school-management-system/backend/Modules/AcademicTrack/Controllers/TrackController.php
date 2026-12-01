<?php

namespace Modules\AcademicTrack\Controllers;

use App\Http\Controllers\Controller;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Http\Response;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;
use Modules\AcademicTrack\Services\TrackService;

class TrackController extends Controller
{
    public function __construct(private TrackService $svc)
    {
    }

    /** Học kỳ: 1 | 2 | 'year' */
    private function semOf(Request $r, int $yearId)
    {
        $s = (string) $r->query('semester', '');
        return $s === 'year' ? 'year' : (in_array($s, ['1', '2'], true) ? (int) $s : $this->svc->defaultSemester($yearId));
    }

    private function semLabel($sem, object $year): string
    {
        return ($sem === 'year' ? 'Cả năm học' : 'Học kỳ ' . $sem) . ' ' . $year->label;
    }

    /** Điểm TB từng môn (theo học kỳ hoặc cả năm), có thể giới hạn theo nhóm lớp */
    private function subjectAverages(int $yearId, $sem, ?array $classIds = null): array
    {
        if ($sem === 'year') {
            $q = DB::table('sm_grades as a')->join('sm_grades as b', fn ($j) => $j->on('b.student_id', '=', 'a.student_id')->on('b.subject_id', '=', 'a.subject_id')
                ->on('b.school_year_id', '=', 'a.school_year_id')->where('b.semester', 2))
                ->where('a.school_year_id', $yearId)->where('a.semester', 1)->whereNotNull('a.tbm')->whereNotNull('b.tbm')
                ->selectRaw('a.subject_id, AVG((a.tbm + 2 * b.tbm) / 3) AS avg')->groupBy('a.subject_id');
            if ($classIds !== null) {
                $q->whereIn('a.class_id', $classIds ?: [0]);
            }
        } else {
            $q = DB::table('sm_grades')->where('school_year_id', $yearId)->where('semester', $sem)->whereNotNull('tbm')->selectRaw('subject_id, AVG(tbm) AS avg')->groupBy('subject_id');
            if ($classIds !== null) {
                $q->whereIn('class_id', $classIds ?: [0]);
            }
        }
        return $q->pluck('avg', 'subject_id')->map(fn ($v) => round((float) $v, 2))->all();
    }

    /* ===================== Meta ===================== */

    public function meta(Request $r): JsonResponse
    {
        $u = $r->user();
        $y = $this->svc->year((int) $r->input('year_id') ?: null);
        abort_if(!$y, 404, 'Chưa có năm học trong hệ thống.');
        $classes = $this->svc->classesFor($u, (int) $y->id);
        $mine = collect($classes)->firstWhere('is_mine', true);
        return response()->json([
            'year' => ['id' => (int) $y->id, 'label' => $y->label], 'years' => DB::table('sm_school_years')->orderByDesc('id')->get(['id', 'label']),
            'classes' => $classes, 'default_semester' => $this->svc->defaultSemester((int) $y->id),
            'me' => ['name' => $u->name, 'role' => $u->role, 'is_bgh' => $u->is_bgh, 'teacher_id' => $u->teacher_id, 'homeroom_class_id' => $mine['id'] ?? null,
                'can_write' => !$u->is_bgh && (bool) $mine],
            'subjects' => array_values(array_map(fn ($s) => ['id' => $s->id, 'code' => $s->code, 'name' => $s->name, 'assessed' => $s->assessed], $this->svc->subjects())),
            'key_subject_ids' => $this->svc->keyIds(), 'levels' => TrackService::LEVELS,
        ]);
    }

    /* ===================== Cảnh báo sớm ===================== */

    private function buildAlerts(object $class, int $yearId, $sem): array
    {
        $board = $this->svc->board((int) $class->id, $yearId, $sem);
        $prev = $sem === 2 ? collect($this->svc->board((int) $class->id, $yearId, 1))->keyBy('id') : null;

        $abs = DB::table('sm_att_lessons')->where('class_id', $class->id)->where('school_year_id', $yearId)->where('status', '<>', 'present')
            ->when(in_array($sem, [1, 2], true), fn ($q) => $q->where('semester', $sem))
            ->selectRaw("student_id, SUM(status='unexcused') AS un, SUM(status='excused') AS ex, SUM(status='late') AS late")->groupBy('student_id')->get()->keyBy('student_id');
        $plans = DB::table('sm_pt_plans')->where('class_id', $class->id)->where('school_year_id', $yearId)->get(['student_id', 'status'])->groupBy('student_id');

        $out = [];
        foreach ($board as $b) {
            if ($b['avg'] === null) {
                continue;
            }
            $rs = [];
            if ($b['level'] === 'chua') {
                $rs[] = ['code' => 'level', 'sev' => 3, 'text' => 'Học lực Chưa đạt'];
            } elseif ($b['level'] === 'dat' && $b['avg'] < 5.5) {
                $rs[] = ['code' => 'low_avg', 'sev' => 1, 'text' => 'Học lực Đạt nhưng ĐTB thấp (' . number_format($b['avg'], 2, ',', '') . ')'];
            }
            if ($b['below35'] > 0) {
                $rs[] = ['code' => 'below35', 'sev' => 3, 'text' => $b['below35'] . ' môn dưới 3,5'];
            }
            if ($b['below5'] >= 3) {
                $rs[] = ['code' => 'below5', 'sev' => 2, 'text' => $b['below5'] . ' môn dưới 5,0'];
            } elseif ($b['below5'] > 0) {
                $rs[] = ['code' => 'below5', 'sev' => 1, 'text' => $b['below5'] . ' môn dưới 5,0'];
            }
            if ($prev && ($p = $prev->get($b['id'])) && $p['avg'] !== null && $b['avg'] - $p['avg'] <= -0.5) {
                $rs[] = ['code' => 'drop', 'sev' => 2, 'text' => 'ĐTB giảm ' . number_format($p['avg'] - $b['avg'], 2, ',', '') . ' so với HK1'];
            }
            $un = (int) ($abs[$b['id']]->un ?? 0);
            if ($un >= 10) {
                $rs[] = ['code' => 'absent', 'sev' => 2, 'text' => "Vắng không phép $un tiết"];
            }
            if ($b['conduct'] === 'Chưa đạt') {
                $rs[] = ['code' => 'conduct', 'sev' => 2, 'text' => 'Hạnh kiểm Chưa đạt'];
            }
            if (!$rs) {
                continue;
            }
            $score = array_sum(array_column($rs, 'sev'));
            $pl = $plans->get($b['id'], collect());
            $out[] = ['student_id' => $b['id'], 'code' => $b['code'], 'full_name' => $b['full_name'], 'avg' => $b['avg'], 'level' => $b['level'], 'rank' => $b['rank'],
                'reasons' => $rs, 'score' => $score, 'severity' => $score >= 4 ? 'high' : ($score >= 2 ? 'mid' : 'low'),
                'plans_total' => $pl->count(), 'plans_open' => $pl->where('status', '<>', 'done')->count()];
        }
        usort($out, fn ($a, $b) => [$b['score'], $a['avg']] <=> [$a['score'], $b['avg']]);
        return $out;
    }

    public function alerts(Request $r): JsonResponse
    {
        $c = $this->svc->classOrFail((int) $r->query('class_id'), $r->user());
        $y = $this->svc->year((int) $c->school_year_id);
        $sem = $this->semOf($r, (int) $y->id);
        $list = $this->buildAlerts($c, (int) $y->id, $sem);
        return response()->json([
            'period' => $this->semLabel($sem, $y), 'data' => $list,
            'summary' => ['total' => count($list), 'high' => count(array_filter($list, fn ($a) => $a['severity'] === 'high')), 'mid' => count(array_filter($list, fn ($a) => $a['severity'] === 'mid')),
                'low' => count(array_filter($list, fn ($a) => $a['severity'] === 'low')), 'no_plan' => count(array_filter($list, fn ($a) => $a['plans_open'] === 0))],
        ]);
    }

    /* ===================== Tổng quan ===================== */

    public function overview(Request $r): JsonResponse
    {
        $u = $r->user();
        $c = $this->svc->classOrFail((int) $r->query('class_id'), $u);
        $y = $this->svc->year((int) $c->school_year_id);
        $yid = (int) $y->id;
        $sem = $this->semOf($r, $yid);
        $board = $this->svc->board((int) $c->id, $yid, $sem);
        $subjects = $this->svc->subjects();

        $withAvg = array_values(array_filter($board, fn ($b) => $b['avg'] !== null));
        $n = count($withAvg);
        $lv = ['tot' => 0, 'kha' => 0, 'dat' => 0, 'chua' => 0];
        foreach ($withAvg as $b) {
            $lv[$b['level']]++;
        }
        $classAvg = $n ? round(array_sum(array_column($withAvg, 'avg')) / $n, 2) : null;

        // So sánh khối, toàn trường, xếp hạng lớp
        $sum = $this->svc->classSummaries($yid, $sem);
        $grade = $this->svc->levels($sum, (int) $c->grade);
        $school = $this->svc->levels($sum);
        $inGrade = array_values(array_filter($sum, fn ($s) => $s['grade'] === (int) $c->grade && $s['avg'] !== null));
        usort($inGrade, fn ($a, $b) => $b['avg'] <=> $a['avg']);
        $all = array_values(array_filter($sum, fn ($s) => $s['avg'] !== null));
        usort($all, fn ($a, $b) => $b['avg'] <=> $a['avg']);
        $pos = fn (array $list) => (int) (array_search((int) $c->id, array_column($list, 'class_id'), true) + 1);

        $prevAvg = $sem === 2 ? ($this->svc->classSummaries($yid, 1)[(int) $c->id]['avg'] ?? null) : null;

        $dist = [];
        foreach (TrackService::LEVELS as $k => $label) {
            $dist[] = ['level' => $k, 'label' => $label, 'count' => $lv[$k], 'pct' => $n ? round($lv[$k] / $n * 100, 1) : 0,
                'grade_pct' => $grade['avg_n'] ? round($grade[$k] / $grade['avg_n'] * 100, 1) : 0, 'school_pct' => $school['avg_n'] ? round($school[$k] / $school['avg_n'] * 100, 1) : 0];
        }

        // Điểm TB từng môn: lớp / khối / trường
        $classIdsOfGrade = array_column(array_filter($sum, fn ($s) => $s['grade'] === (int) $c->grade), 'class_id');
        $gAvg = $this->subjectAverages($yid, $sem, array_map('intval', $classIdsOfGrade));
        $sAvg = $this->subjectAverages($yid, $sem);
        $cAvg = $this->subjectAverages($yid, $sem, [(int) $c->id]);
        $subj = [];
        foreach ($subjects as $s) {
            if ($s->assessed || !isset($cAvg[$s->id])) {
                continue;
            }
            $vals = array_filter(array_map(fn ($b) => $b['cells'][$s->id]['tbm'] ?? null, $board), fn ($v) => $v !== null);
            $subj[] = ['subject_id' => $s->id, 'name' => $s->name, 'code' => $s->code, 'avg' => $cAvg[$s->id], 'grade_avg' => $gAvg[$s->id] ?? null, 'school_avg' => $sAvg[$s->id] ?? null,
                'below5_pct' => $vals ? round(count(array_filter($vals, fn ($v) => $v < 5)) / count($vals) * 100, 1) : 0];
        }

        // Tiến trình qua các kỳ của đúng nhóm học sinh trong lớp này
        $ids = array_column($board, 'id');
        $trend = DB::table('sm_grades as g')->join('sm_school_years as yy', 'yy.id', '=', 'g.school_year_id')->whereIn('g.student_id', $ids ?: [0])->whereNotNull('g.tbm')
            ->selectRaw('g.school_year_id, yy.label, g.semester, ROUND(AVG(g.tbm), 2) AS avg, COUNT(DISTINCT g.student_id) AS n')
            ->groupBy('g.school_year_id', 'yy.label', 'g.semester')->orderBy('g.school_year_id')->orderBy('g.semester')->get();
        $schoolTrend = DB::table('sm_grades')->whereNotNull('tbm')->selectRaw('school_year_id, semester, ROUND(AVG(tbm), 2) AS avg')->groupBy('school_year_id', 'semester')->get()
            ->keyBy(fn ($x) => $x->school_year_id . '-' . $x->semester);

        // Tiến bộ / sụt giảm so với HK1
        $improved = [];
        $declined = [];
        if ($sem === 2) {
            $p = collect($this->svc->board((int) $c->id, $yid, 1))->keyBy('id');
            $d = [];
            foreach ($withAvg as $b) {
                if (($pp = $p->get($b['id'])) && $pp['avg'] !== null) {
                    $d[] = ['id' => $b['id'], 'full_name' => $b['full_name'], 'avg' => $b['avg'], 'prev' => $pp['avg'], 'delta' => round($b['avg'] - $pp['avg'], 2)];
                }
            }
            usort($d, fn ($a, $b) => $b['delta'] <=> $a['delta']);
            $improved = array_slice($d, 0, 5);
            $declined = array_slice(array_reverse($d), 0, 5);
        }

        // Hạnh kiểm và bảng chéo học lực × hạnh kiểm
        $conduct = ['Tốt' => 0, 'Khá' => 0, 'Đạt' => 0, 'Chưa đạt' => 0];
        $cross = [];
        foreach ($board as $b) {
            if ($b['conduct'] && isset($conduct[$b['conduct']])) {
                $conduct[$b['conduct']]++;
                if ($b['level']) {
                    $cross[$b['level']][$b['conduct']] = ($cross[$b['level']][$b['conduct']] ?? 0) + 1;
                }
            }
        }

        $alerts = $this->buildAlerts($c, $yid, $sem);
        $top = $withAvg;
        usort($top, fn ($a, $b) => $b['avg'] <=> $a['avg']);

        return response()->json([
            'class' => ['id' => (int) $c->id, 'name' => $c->name, 'grade' => (int) $c->grade, 'homeroom_name' => $c->homeroom_name], 'period' => $this->semLabel($sem, $y), 'semester' => $sem,
            'kpi' => ['students' => count($board), 'evaluated' => $n, 'avg' => $classAvg, 'prev_avg' => $prevAvg, 'grade_avg' => $grade['avg'], 'school_avg' => $school['avg'],
                'tot' => $lv['tot'], 'kha' => $lv['kha'], 'dat' => $lv['dat'], 'chua' => $lv['chua'], 'alerts' => count($alerts), 'alerts_high' => count(array_filter($alerts, fn ($a) => $a['severity'] === 'high')),
                'plans_open' => (int) DB::table('sm_pt_plans')->where('class_id', $c->id)->where('school_year_id', $yid)->where('status', '<>', 'done')->count()],
            'ranking' => ['in_grade' => $pos($inGrade), 'grade_total' => count($inGrade), 'in_school' => $pos($all), 'school_total' => count($all)],
            'distribution' => $dist, 'subjects' => $subj,
            'trend' => $trend->map(fn ($t) => ['label' => 'HK' . $t->semester . ' ' . $t->label, 'year_id' => (int) $t->school_year_id, 'semester' => (int) $t->semester, 'avg' => (float) $t->avg, 'n' => (int) $t->n,
                'school_avg' => isset($schoolTrend[$t->school_year_id . '-' . $t->semester]) ? (float) $schoolTrend[$t->school_year_id . '-' . $t->semester]->avg : null]),
            'top' => array_map(fn ($b) => ['id' => $b['id'], 'full_name' => $b['full_name'], 'avg' => $b['avg'], 'level' => $b['level']], array_slice($top, 0, 5)),
            'improved' => $improved, 'declined' => $declined, 'attention' => array_slice($alerts, 0, 6),
            'conduct' => $conduct, 'cross' => $cross,
        ]);
    }

    /* ===================== Bảng điểm lớp ===================== */

    public function gradebook(Request $r): JsonResponse
    {
        $c = $this->svc->classOrFail((int) $r->query('class_id'), $r->user());
        $y = $this->svc->year((int) $c->school_year_id);
        $sem = $this->semOf($r, (int) $y->id);
        $board = $this->svc->board((int) $c->id, (int) $y->id, $sem);

        $subs = array_values(array_map(fn ($s) => ['id' => $s->id, 'code' => $s->code, 'name' => $s->name, 'assessed' => $s->assessed], $this->svc->subjects()));
        $avgBy = [];
        foreach ($subs as $s) {
            $vals = array_filter(array_map(fn ($b) => $b['cells'][$s['id']]['tbm'] ?? null, $board), fn ($v) => $v !== null);
            $avgBy[$s['id']] = $vals ? round(array_sum($vals) / count($vals), 2) : null;
        }
        $rows = array_map(function ($b) {
            $cells = [];
            foreach ($b['cells'] as $sid => $c) {
                $cells[$sid] = ['tbm' => $c['tbm'], 'assessment' => $c['assessment']];
            }
            return ['id' => $b['id'], 'code' => $b['code'], 'full_name' => $b['full_name'], 'gender' => $b['gender'], 'cells' => $cells, 'avg' => $b['avg'], 'level' => $b['level'],
                'rank' => $b['rank'], 'conduct' => $b['conduct'], 'below5' => $b['below5'], 'below35' => $b['below35']];
        }, $board);

        return response()->json(['period' => $this->semLabel($sem, $y), 'semester' => $sem, 'subjects' => $subs, 'class_avg' => $avgBy, 'data' => $rows]);
    }

    /* ===================== Phân tích từng môn ===================== */

    public function subjects(Request $r): JsonResponse
    {
        $c = $this->svc->classOrFail((int) $r->query('class_id'), $r->user());
        $y = $this->svc->year((int) $c->school_year_id);
        $yid = (int) $y->id;
        $sem = $this->semOf($r, $yid);
        $board = $this->svc->board((int) $c->id, $yid, $sem);
        $sum = $this->svc->classSummaries($yid, $sem);
        $gAvg = $this->subjectAverages($yid, $sem, array_map('intval', array_column(array_filter($sum, fn ($s) => $s['grade'] === (int) $c->grade), 'class_id')));
        $sAvg = $this->subjectAverages($yid, $sem);
        $teachers = DB::table('sm_class_subjects as cs')->leftJoin('sm_teachers as t', 't.id', '=', 'cs.teacher_id')->where('cs.class_id', $c->id)->pluck('t.full_name', 'cs.subject_id');

        $out = [];
        foreach ($this->svc->subjects() as $s) {
            $vals = [];
            foreach ($board as $b) {
                if (($cell = $b['cells'][$s->id] ?? null)) {
                    $vals[] = ['id' => $b['id'], 'name' => $b['full_name'], 'tbm' => $cell['tbm'], 'as' => $cell['assessment']];
                }
            }
            if ($s->assessed) {
                $out[] = ['subject_id' => $s->id, 'name' => $s->name, 'code' => $s->code, 'assessed' => true, 'teacher' => $teachers[$s->id] ?? null,
                    'pass' => count(array_filter($vals, fn ($v) => $v['as'] === 'Đạt')), 'fail' => count(array_filter($vals, fn ($v) => $v['as'] === 'Chưa đạt')), 'fail_students' => array_values(array_map(fn ($v) => ['id' => $v['id'], 'name' => $v['name']], array_filter($vals, fn ($v) => $v['as'] === 'Chưa đạt')))];
                continue;
            }
            $nums = array_values(array_filter($vals, fn ($v) => $v['tbm'] !== null));
            if (!$nums) {
                continue;
            }
            $v = array_column($nums, 'tbm');
            $bk = ['lt35' => 0, 'b35_5' => 0, 'b5_65' => 0, 'b65_8' => 0, 'gte8' => 0];
            foreach ($v as $x) {
                $bk[$x < 3.5 ? 'lt35' : ($x < 5 ? 'b35_5' : ($x < 6.5 ? 'b5_65' : ($x < 8 ? 'b65_8' : 'gte8')))]++;
            }
            usort($nums, fn ($a, $b) => $a['tbm'] <=> $b['tbm']);
            $out[] = ['subject_id' => $s->id, 'name' => $s->name, 'code' => $s->code, 'assessed' => false, 'teacher' => $teachers[$s->id] ?? null,
                'avg' => round(array_sum($v) / count($v), 2), 'grade_avg' => $gAvg[$s->id] ?? null, 'school_avg' => $sAvg[$s->id] ?? null, 'min' => min($v), 'max' => max($v),
                'pass_rate' => round(count(array_filter($v, fn ($x) => $x >= 5)) / count($v) * 100, 1), 'buckets' => $bk,
                'weakest' => array_map(fn ($x) => ['id' => $x['id'], 'name' => $x['name'], 'tbm' => $x['tbm']], array_slice($nums, 0, 5)),
                'strongest' => array_map(fn ($x) => ['id' => $x['id'], 'name' => $x['name'], 'tbm' => $x['tbm']], array_slice(array_reverse($nums), 0, 5))];
        }
        return response()->json(['period' => $this->semLabel($sem, $y), 'semester' => $sem, 'data' => $out]);
    }

    /* ===================== Kiểm tra dữ liệu: không trùng giữa các học sinh ===================== */

    public function integrity(Request $r): JsonResponse
    {
        $u = $r->user();
        $c = $this->svc->classOrFail((int) $r->query('class_id'), $u);
        $y = $this->svc->year((int) $c->school_year_id);
        $yid = (int) $y->id;
        $mine = DB::table('sm_enrollments')->where('class_id', $c->id)->where('school_year_id', $yid)->pluck('student_id')->map(fn ($i) => (int) $i)->all();
        $names = DB::table('sm_students')->whereIn('id', $mine ?: [0])->pluck('full_name', 'id');
        $subjectCount = count($this->svc->subjects());
        $checks = [];

        // 1) Một học sinh – một môn – một học kỳ chỉ có đúng 1 dòng điểm
        $dup = DB::table('sm_grades')->where('school_year_id', $yid)->whereIn('student_id', $mine ?: [0])->selectRaw('student_id, semester, subject_id, COUNT(*) AS c')
            ->groupBy('student_id', 'semester', 'subject_id')->havingRaw('COUNT(*) > 1')->limit(20)->get();
        $checks[] = ['key' => 'dup_rows', 'label' => 'Dòng điểm bị lặp (cùng học sinh, môn, học kỳ)', 'count' => $dup->count(), 'status' => $dup->count() ? 'bad' : 'ok',
            'detail' => $dup->map(fn ($d) => ($names[$d->student_id] ?? '#' . $d->student_id) . ' · môn #' . $d->subject_id . ' · HK' . $d->semester . ' (' . $d->c . ' dòng)')->all()];

        // 2) Hai học sinh khác nhau có cùng một bộ điểm giống hệt (so sánh toàn trường)
        $same = [];
        foreach ([1, 2] as $s) {
            $groups = DB::select("SELECT n, ids FROM (SELECT COUNT(*) AS n, GROUP_CONCAT(student_id) AS ids FROM (
                SELECT student_id, MD5(GROUP_CONCAT(CONCAT_WS(',', subject_id, tx1, tx2, tx3, tx4, gk, ck) ORDER BY subject_id SEPARATOR ';')) AS prof
                FROM sm_grades WHERE school_year_id = ? AND semester = ? GROUP BY student_id) x GROUP BY prof HAVING COUNT(*) > 1) z LIMIT 50", [$yid, $s]);
            foreach ($groups as $g) {
                $idsAll = array_map('intval', explode(',', $g->ids));
                $inMine = array_values(array_intersect($idsAll, $mine));
                if ($inMine || $u->is_bgh) {
                    $same[] = 'HK' . $s . ': ' . (int) $g->n . ' học sinh có bộ điểm giống hệt' . ($inMine ? ' (gồm ' . implode(', ', array_map(fn ($i) => $names[$i] ?? '#' . $i, $inMine)) . ')' : '');
                }
            }
        }
        $checks[] = ['key' => 'same_profile', 'label' => 'Hai học sinh có bộ điểm giống hệt nhau', 'count' => count($same), 'status' => $same ? 'bad' : 'ok', 'detail' => array_slice($same, 0, 20)];

        // 3) Điểm phải gắn đúng lớp mà học sinh học trong năm đó
        $wrong = DB::table('sm_grades as g')->join('sm_enrollments as e', fn ($j) => $j->on('e.student_id', '=', 'g.student_id')->on('e.school_year_id', '=', 'g.school_year_id'))
            ->where('g.school_year_id', $yid)->whereIn('g.student_id', $mine ?: [0])->whereColumn('e.class_id', '<>', 'g.class_id')->limit(20)->get(['g.student_id', 'g.class_id', 'e.class_id as enrolled']);
        $checks[] = ['key' => 'wrong_class', 'label' => 'Điểm gắn sai lớp', 'count' => $wrong->count(), 'status' => $wrong->count() ? 'bad' : 'ok',
            'detail' => $wrong->map(fn ($w) => ($names[$w->student_id] ?? '#' . $w->student_id) . ': điểm ghi ở lớp #' . $w->class_id . ' nhưng học lớp #' . $w->enrolled)->all()];

        // 4) TBM đã lưu phải khớp công thức (TX1..TX4 + 2×GK + 3×CK) / 9
        $mm = DB::table('sm_grades')->where('school_year_id', $yid)->whereIn('student_id', $mine ?: [0])->whereNotNull('tbm')
            ->whereRaw('ABS(tbm - ROUND((COALESCE(tx1,0) + COALESCE(tx2,0) + COALESCE(tx3,0) + COALESCE(tx4,0) + 2 * gk + 3 * ck) / 9, 1)) > 0.11')->limit(20)->get(['student_id', 'semester', 'subject_id', 'tbm']);
        $checks[] = ['key' => 'formula', 'label' => 'TBM không khớp công thức tính', 'count' => $mm->count(), 'status' => $mm->count() ? 'warn' : 'ok',
            'detail' => $mm->map(fn ($m) => ($names[$m->student_id] ?? '#' . $m->student_id) . ' · môn #' . $m->subject_id . ' · HK' . $m->semester . ': TBM lưu ' . $m->tbm)->all()];

        // 5) Điểm ngoài khoảng 0–10
        $oor = DB::table('sm_grades')->where('school_year_id', $yid)->whereIn('student_id', $mine ?: [0])
            ->where(fn ($q) => $q->where('tx1', '<', 0)->orWhere('tx1', '>', 10)->orWhere('tx2', '<', 0)->orWhere('tx2', '>', 10)->orWhere('tx3', '<', 0)->orWhere('tx3', '>', 10)
                ->orWhere('tx4', '<', 0)->orWhere('tx4', '>', 10)->orWhere('gk', '<', 0)->orWhere('gk', '>', 10)->orWhere('ck', '<', 0)->orWhere('ck', '>', 10))->limit(20)->get(['student_id', 'semester', 'subject_id']);
        $checks[] = ['key' => 'range', 'label' => 'Điểm ngoài khoảng 0–10', 'count' => $oor->count(), 'status' => $oor->count() ? 'bad' : 'ok',
            'detail' => $oor->map(fn ($o) => ($names[$o->student_id] ?? '#' . $o->student_id) . ' · môn #' . $o->subject_id . ' · HK' . $o->semester)->all()];

        // 6) Mỗi học sinh phải đủ điểm tất cả môn cả 2 học kỳ
        $miss = DB::table('sm_grades')->where('school_year_id', $yid)->whereIn('student_id', $mine ?: [0])->selectRaw('student_id, COUNT(*) AS n')->groupBy('student_id')->havingRaw('COUNT(*) < ?', [$subjectCount * 2])->get();
        $noRows = array_values(array_diff($mine, DB::table('sm_grades')->where('school_year_id', $yid)->whereIn('student_id', $mine ?: [0])->distinct()->pluck('student_id')->map(fn ($i) => (int) $i)->all()));
        $checks[] = ['key' => 'missing', 'label' => 'Học sinh thiếu điểm', 'count' => $miss->count() + count($noRows), 'status' => ($miss->count() + count($noRows)) ? 'warn' : 'ok',
            'detail' => array_merge($miss->map(fn ($m) => ($names[$m->student_id] ?? '#' . $m->student_id) . ': có ' . $m->n . '/' . ($subjectCount * 2) . ' dòng điểm')->all(), array_map(fn ($i) => ($names[$i] ?? '#' . $i) . ': chưa có điểm nào', $noRows))];

        $bad = count(array_filter($checks, fn ($k) => $k['status'] === 'bad'));
        $warn = count(array_filter($checks, fn ($k) => $k['status'] === 'warn'));
        return response()->json(['students' => count($mine), 'rows' => (int) DB::table('sm_grades')->where('school_year_id', $yid)->whereIn('student_id', $mine ?: [0])->count(),
            'checks' => $checks, 'summary' => ['ok' => count($checks) - $bad - $warn, 'warn' => $warn, 'bad' => $bad]]);
    }

    /* ===================== Xuất CSV ===================== */

    public function export(Request $r): Response
    {
        $c = $this->svc->classOrFail((int) $r->query('class_id'), $r->user());
        $y = $this->svc->year((int) $c->school_year_id);
        $sem = $this->semOf($r, (int) $y->id);
        $board = $this->svc->board((int) $c->id, (int) $y->id, $sem);
        $subjects = $this->svc->subjects();

        $h = fopen('php://temp', 'r+');
        fwrite($h, "\xEF\xBB\xBF");
        fputcsv($h, array_merge(['STT', 'Mã HS', 'Họ và tên'], array_map(fn ($s) => $s->name, $subjects), ['ĐTB', 'Học lực', 'Hạnh kiểm', 'Hạng']));
        foreach ($board as $i => $b) {
            $row = [$i + 1, $b['code'], $b['full_name']];
            foreach ($subjects as $s) {
                $cell = $b['cells'][$s->id] ?? null;
                $row[] = $cell ? ($cell['tbm'] !== null ? number_format($cell['tbm'], 1, ',', '') : ($cell['assessment'] ?? '')) : '';
            }
            fputcsv($h, array_merge($row, [$b['avg'] !== null ? number_format($b['avg'], 2, ',', '') : '', $b['level'] ? TrackService::LEVELS[$b['level']] : '', $b['conduct'] ?? '', $b['rank'] ?? '']));
        }
        rewind($h);
        $csv = stream_get_contents($h);
        fclose($h);
        $name = 'hoc-luc-lop-' . preg_replace('/[^A-Za-z0-9]/', '', $c->name) . '-' . ($sem === 'year' ? 'ca-nam' : 'hk' . $sem) . '.csv';
        return response($csv, 200, ['Content-Type' => 'text/csv; charset=UTF-8', 'Content-Disposition' => "attachment; filename=\"$name\""]);
    }

    public function logs(Request $r): JsonResponse
    {
        $c = $this->svc->classOrFail((int) $r->query('class_id'), $r->user());
        return response()->json(DB::table('sm_pt_logs')->where('class_id', $c->id)->orderByDesc('id')->paginate(25, ['id', 'user_name', 'action', 'description', 'created_at']));
    }
}
