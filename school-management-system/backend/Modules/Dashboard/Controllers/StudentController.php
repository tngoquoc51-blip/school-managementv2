<?php

namespace Modules\Dashboard\Controllers;

use App\Http\Controllers\Controller;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Modules\Dashboard\Services\DashboardService;

class StudentController extends Controller
{
    public function __construct(private DashboardService $d) {}

    /** Danh sách học sinh có lọc, sắp xếp, phân trang – toàn bộ 720 học sinh. */
    public function index(Request $r)
    {
        $c = $this->d->ctx($r);
        $rows = array_values($this->d->facts($c));
        $q = mb_strtolower(trim((string) $r->query('q', '')));
        if ($q !== '') $rows = array_filter($rows, fn ($f) => str_contains(mb_strtolower($f['name'] . ' ' . $f['code']), $q));
        if ($v = $r->query('class_id')) $rows = array_filter($rows, fn ($f) => $f['class_id'] === (int) $v);
        if ($v = $r->query('grade')) $rows = array_filter($rows, fn ($f) => $f['grade'] === (int) $v);
        if ($v = $r->query('level')) $rows = array_filter($rows, fn ($f) => $f['level'] === $v);
        if ($v = $r->query('conduct')) $rows = array_filter($rows, fn ($f) => $f['conduct'] === $v);
        if ($v = $r->query('gender')) $rows = array_filter($rows, fn ($f) => $f['gender'] === $v);
        if ($r->boolean('risk')) $rows = array_filter($rows, fn ($f) => $f['risk'] >= 2);
        if ($v = $r->query('flag')) $rows = array_filter($rows, fn ($f) => in_array($v, $f['flags'], true));
        if ($r->boolean('debt')) $rows = array_filter($rows, fn ($f) => $f['debt'] > 0);

        $sort = in_array($r->query('sort'), ['name', 'avg', 'att_rate', 'debt', 'risk', 'unexcused', 'code', 'disc_points'], true) ? $r->query('sort') : 'code';
        $dir = $r->query('dir') === 'desc' ? -1 : 1;
        $rows = array_values($rows);
        usort($rows, fn ($a, $b) => $sort === 'name' ? $dir * strcmp(\Normalizer::normalize($a['name'], \Normalizer::FORM_D) ?: $a['name'], \Normalizer::normalize($b['name'], \Normalizer::FORM_D) ?: $b['name'])
            : $dir * (($a[$sort] ?? 0) <=> ($b[$sort] ?? 0)));

        $per = max(10, min(100, (int) $r->query('per_page', 25)));
        $total = count($rows); $page = max(1, min((int) $r->query('page', 1), max(1, (int) ceil($total / $per))));
        $items = array_map(fn ($f) => array_diff_key($f, ['billed' => 1, 'paid' => 1]), array_slice($rows, ($page - 1) * $per, $per));
        $dist = $this->d->dist($rows);

        return $this->d->ok(['items' => $items, 'total' => $total, 'page' => $page, 'pages' => (int) ceil($total / $per), 'per_page' => $per,
            'summary' => ['levels' => $dist['levels'], 'conduct' => $dist['conduct'], 'debt' => array_sum(array_column($rows, 'debt')),
                'at_risk' => count(array_filter($rows, fn ($f) => $f['risk'] >= 2))]], $this->d->metaCtx($c));
    }

    /** Hồ sơ theo dõi học lực của MỘT học sinh – chỉ gồm dữ liệu của chính em đó. */
    public function show(Request $r, int $id)
    {
        $c = $this->d->ctx($r);
        $f = $this->d->facts($c)[$id] ?? null;
        abort_if(! $f, 404, 'Không tìm thấy học sinh trong năm học này.');
        $t = $this->d->thresholds();

        $classAvg = DB::table('sm_grades')->where('class_id', $f['class_id'])->where('school_year_id', $c['year'])->groupBy('semester', 'subject_id')
            ->selectRaw('semester, subject_id, ROUND(AVG(tbm),2) a')->get()->mapWithKeys(fn ($x) => ["{$x->semester}-{$x->subject_id}" => (float) $x->a]);
        $scores = ['1' => [], '2' => []];
        foreach (DB::table('sm_grades as g')->join('sm_subjects as s', 's.id', '=', 'g.subject_id')->where('g.student_id', $id)->where('g.school_year_id', $c['year'])
            ->orderBy('s.sort_order')->get(['g.semester', 'g.subject_id', 's.name', 's.kind', 'g.tx1', 'g.tx2', 'g.tx3', 'g.tx4', 'g.gk', 'g.ck', 'g.tbm', 'g.assessment']) as $g) {
            $scores[(string) $g->semester][] = ['subject' => $g->name, 'kind' => $g->kind, 'tx' => array_values(array_filter([$g->tx1, $g->tx2, $g->tx3, $g->tx4], fn ($v) => $v !== null)),
                'gk' => $g->gk, 'ck' => $g->ck, 'tbm' => $g->tbm, 'assessment' => $g->assessment, 'class_avg' => $classAvg["{$g->semester}-{$g->subject_id}"] ?? null];
        }

        $history = DB::table('sm_enrollments as e')->join('sm_classes as k', 'k.id', '=', 'e.class_id')->join('sm_school_years as y', 'y.id', '=', 'e.school_year_id')
            ->leftJoin('sm_conduct as cd', fn ($j) => $j->on('cd.student_id', '=', 'e.student_id')->on('cd.school_year_id', '=', 'e.school_year_id'))
            ->where('e.student_id', $id)->orderBy('y.id')->get(['y.id as year_id', 'y.label', 'k.name as class_name', 'cd.hk1', 'cd.hk2', 'cd.year_result']);
        $yAvg = DB::table('sm_grades as g')->join('sm_subjects as s', fn ($j) => $j->on('s.id', '=', 'g.subject_id')->where('s.kind', 'score'))->where('g.student_id', $id)
            ->groupBy('g.school_year_id', 'g.semester')->selectRaw('g.school_year_id y, g.semester s, ROUND(AVG(g.tbm),2) a')->get();
        $history = $history->map(fn ($h) => (array) $h + ['hk1_avg' => optional($yAvg->first(fn ($a) => $a->y == $h->year_id && $a->s == 1))->a,
            'hk2_avg' => optional($yAvg->first(fn ($a) => $a->y == $h->year_id && $a->s == 2))->a]);

        $attMonth = DB::table('sm_att_records')->where('student_id', $id)->where('school_year_id', $c['year'])->groupBy(DB::raw("DATE_FORMAT(att_date,'%Y-%m')"))
            ->orderBy(DB::raw("DATE_FORMAT(att_date,'%Y-%m')"))->selectRaw("DATE_FORMAT(att_date,'%Y-%m') m, COUNT(*) n, SUM(status='present') p, SUM(status='late') l, SUM(status='excused') e, SUM(status='unexcused') u")->get();
        $absences = DB::table('sm_att_records')->where('student_id', $id)->where('school_year_id', $c['year'])->whereIn('status', ['unexcused', 'excused', 'late'])
            ->orderByDesc('att_date')->limit(12)->get(['att_date', 'status', 'note']);

        $disc = DB::table('sm_disc_records as d')->leftJoin('sm_disc_categories as k', 'k.id', '=', 'd.category_id')->where('d.student_id', $id)->where('d.school_year_id', $c['year'])
            ->orderByDesc('d.occurred_at')->get(['d.code', 'd.occurred_at', 'k.name as category', 'd.description', 'd.points', 'd.status', 'd.action_type']);
        $comm = DB::table('sm_disc_commendations')->where('student_id', $id)->where('school_year_id', $c['year'])->orderByDesc('awarded_date')->get(['kind', 'title', 'points', 'awarded_date', 'status']);

        $inv = DB::table('sm_invoices as i')->leftJoin(DB::raw("(SELECT invoice_id, SUM(amount) paid FROM sm_payments WHERE status='confirmed' GROUP BY invoice_id) p"), 'p.invoice_id', '=', 'i.id')
            ->where('i.student_id', $id)->where('i.school_year_id', $c['year'])->orderBy('i.issue_date')
            ->get(['i.code', 'i.term', 'i.title', 'i.due_date', 'i.total', DB::raw('COALESCE(p.paid,0) paid')]);

        $comments = DB::table('sm_student_comments as m')->leftJoin('sm_teachers as t', 't.id', '=', 'm.teacher_id')->leftJoin('sm_subjects as s', 's.id', '=', 'm.subject_id')
            ->where('m.student_id', $id)->where('m.school_year_id', $c['year'])->orderByDesc('m.created_at')->limit(6)
            ->get(['m.kind', 'm.rating', 'm.content', 'm.created_at', 't.full_name as teacher', 's.name as subject']);

        $unique = $this->uniqueness($c, $id);
        $notes = DB::table('sm_dash_notes')->where('entity_type', 'student')->where('entity_id', $id)->orderByDesc('pinned')->orderByDesc('id')->limit(20)->get();
        $acc = DB::table('sm_accounts')->where('student_id', $id)->first(['username', 'status', 'last_login_at', 'must_change_password']);
        $rank = $this->rankIn($c, $f);

        return $this->d->ok(['student' => $f, 'flag_labels' => array_map(fn ($k) => DashboardService::FLAG_LABELS[$k] ?? $k, $f['flags']),
            'scores' => $scores, 'history' => $history, 'attendance' => ['months' => $attMonth, 'recent' => $absences],
            'discipline' => $disc, 'commendations' => $comm, 'invoices' => $inv, 'comments' => $comments, 'notes' => $notes,
            'account' => $acc, 'rank' => $rank, 'uniqueness' => $unique], $this->d->metaCtx($c));
    }

    private function rankIn(array $c, array $f): array
    {
        $all = $this->d->facts($c);
        $cls = array_filter($all, fn ($x) => $x['class_id'] === $f['class_id'] && $x['avg'] !== null);
        $grd = array_filter($all, fn ($x) => $x['grade'] === $f['grade'] && $x['avg'] !== null);
        $pos = fn (array $set) => count(array_filter($set, fn ($x) => $x['avg'] > $f['avg'])) + 1;
        return ['in_class' => $f['avg'] !== null ? $pos($cls) : null, 'class_size' => count($cls), 'in_grade' => $f['avg'] !== null ? $pos($grd) : null, 'grade_size' => count($grd)];
    }

    /** Chữ ký bảng điểm: xác nhận không có học sinh nào khác có bộ điểm giống hệt. */
    private function uniqueness(array $c, int $id): array
    {
        $sigs = $this->d->remember($c, 'sigs', 300, fn () => DB::table('sm_grades')->where('school_year_id', $c['year'])->orderBy('student_id')->orderBy('semester')->orderBy('subject_id')
            ->selectRaw("student_id, MD5(GROUP_CONCAT(CONCAT_WS(',',semester,subject_id,tx1,tx2,tx3,tx4,gk,ck,tbm) ORDER BY semester, subject_id SEPARATOR '|')) sig")
            ->groupBy('student_id')->pluck('sig', 'student_id')->all());
        $mine = $sigs[$id] ?? null;
        $same = $mine ? array_keys(array_filter($sigs, fn ($s, $k) => $s === $mine && $k !== $id, ARRAY_FILTER_USE_BOTH)) : [];
        return ['signature' => $mine ? substr($mine, 0, 12) : null, 'unique' => $mine !== null && ! $same, 'duplicates' => $same, 'compared' => count($sigs)];
    }

    /* ---------------------------------------------------------------- ghi chú của quản trị viên */

    public function notes(Request $r, string $type, int $id)
    {
        abort_unless(in_array($type, ['student', 'class', 'teacher'], true), 404);
        return $this->d->ok(DB::table('sm_dash_notes')->where('entity_type', $type)->where('entity_id', $id)->orderByDesc('pinned')->orderByDesc('id')->get());
    }

    public function addNote(Request $r, string $type, int $id)
    {
        abort_unless(in_array($type, ['student', 'class', 'teacher'], true), 404);
        $v = $r->validate(['body' => 'required|string|max:1000', 'pinned' => 'sometimes|boolean']);
        $nid = DB::table('sm_dash_notes')->insertGetId(['entity_type' => $type, 'entity_id' => $id, 'body' => trim($v['body']), 'pinned' => (int) ($v['pinned'] ?? 0),
            'created_by' => $r->user()->id, 'created_by_name' => $r->user()->name, 'created_at' => now()]);
        return $this->d->ok(DB::table('sm_dash_notes')->find($nid));
    }

    public function pinNote(Request $r, int $noteId)
    {
        $n = DB::table('sm_dash_notes')->find($noteId); abort_if(! $n, 404);
        DB::table('sm_dash_notes')->where('id', $noteId)->update(['pinned' => $n->pinned ? 0 : 1, 'updated_at' => now()]);
        return $this->d->ok(DB::table('sm_dash_notes')->find($noteId));
    }

    public function deleteNote(Request $r, int $noteId)
    {
        DB::table('sm_dash_notes')->where('id', $noteId)->delete();
        return $this->d->ok(['deleted' => true]);
    }
}
