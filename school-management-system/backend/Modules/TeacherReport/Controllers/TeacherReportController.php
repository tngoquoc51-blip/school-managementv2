<?php

namespace Modules\TeacherReport\Controllers;

use Illuminate\Routing\Controller;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Modules\TeacherReport\Services\TrService as T;

class TeacherReportController extends Controller
{
    /** Giáo viên đang xem + học kỳ/năm học. Trả về [tid, year, sem] hoặc response lỗi. */
    private function ctx(Request $r)
    {
        $tid = T::teacherId($r);
        if (! $tid) {
            return T::fail(T::isReviewer(T::actor($r)) && $r->filled('teacher_id')
                ? 'Bạn không có quyền xem giáo viên này.'
                : 'Tài khoản này chưa liên kết hồ sơ giáo viên (bảng sm_teacher_users).', 403);
        }
        $y = T::year($r);
        return [$tid, $y, T::semester($r, $y)];
    }

    public function meta(Request $r)
    {
        $u = T::actor($r);
        $y = T::year($r);
        $mine = T::myTeacherId($u);
        $reviewer = T::isReviewer($u);
        $tid = $r->filled('teacher_id') ? (int) $r->query('teacher_id') : $mine;
        if ($tid && $tid !== $mine && ! T::canView($u, $tid)) $tid = $mine;
        $teachers = $reviewer ? T::teachersFor($u) : collect();
        if (! $tid && $teachers->isNotEmpty()) $tid = (int) $teachers->first()->id;
        $teacher = $tid ? DB::table('sm_teachers as t')->leftJoin('sm_subjects as s', 's.id', '=', 't.main_subject_id')
            ->where('t.id', $tid)->first(['t.id', 't.code', 't.full_name as name', 't.gender', 's.name as subject']) : null;
        return T::ok([
            'year' => $y,
            'semester' => T::semester($r, $y),
            'years' => DB::table('sm_school_years')->orderByDesc('id')->get(['id', 'label', 'is_current']),
            'my_teacher_id' => $mine,
            'teacher' => $teacher,
            'teachers' => $teachers,
            'can_review' => $reviewer,
            'classes' => $tid ? T::scope($tid, $y) : [],
        ]);
    }

    public function overview(Request $r)
    {
        $c = $this->ctx($r); if (! is_array($c)) return $c; [$tid, $y, $s] = $c;
        $rows = T::classRows($tid, $y, $s);
        $k = T::kpi($rows, $tid, $y);

        // Xu hướng chuyên cần theo ngày (14 ngày gần nhất có dữ liệu)
        $csIds = array_column($rows, 'cs_id');
        $trend = [];
        if ($csIds) {
            $trend = DB::table('sm_att_lessons')->whereIn('class_subject_id', $csIds)->where('school_year_id', $y)->where('semester', $s)
                ->selectRaw("att_date d, ROUND(SUM(status IN ('present','late'))/COUNT(*)*100,1) v")->groupBy('att_date')->orderByDesc('att_date')->limit(14)->get()
                ->reverse()->values()->map(fn ($x) => ['label' => date('d/m', strtotime($x->d)), 'value' => (float) $x->v])->all();
        }
        $dist = ['Giỏi' => 0, 'Khá' => 0, 'Trung bình' => 0, 'Yếu' => 0, 'Kém' => 0];
        foreach ($rows as $x) { $dist['Giỏi'] += $x['gioi']; $dist['Khá'] += $x['kha']; $dist['Trung bình'] += $x['tb']; $dist['Yếu'] += $x['yeu']; $dist['Kém'] += $x['kem']; }

        // Thời khóa biểu hôm nay (tiết dạy)
        $wd = (int) date('N'); // 1..7
        $today = [];
        if ($csIds) {
            $today = DB::table('sm_timetable as t')->join('sm_class_subjects as cs', 'cs.id', '=', 't.class_subject_id')
                ->join('sm_classes as c', 'c.id', '=', 't.class_id')->join('sm_subjects as sb', 'sb.id', '=', 'cs.subject_id')
                ->whereIn('t.class_subject_id', $csIds)->where('t.weekday', $wd)->orderBy('t.period')
                ->get(['t.period', 'c.name as class', 'sb.name as subject', 't.class_subject_id as cs_id']);
        }
        return T::ok([
            'kpi' => $k,
            'classes' => $rows,
            'dist' => collect($dist)->map(fn ($v, $l) => ['label' => $l, 'value' => $v])->values(),
            'trend' => $trend,
            'today' => $today,
            'weekday' => $wd,
            'alerts' => T::alerts($rows, $k, $tid),
        ]);
    }

    public function results(Request $r)
    {
        $c = $this->ctx($r); if (! is_array($c)) return $c; [$tid, $y, $s] = $c;
        $rows = T::classRows($tid, $y, $s);
        $csIds = array_column($rows, 'cs_id');

        // Phổ điểm 0-10 theo khoảng
        $hist = array_fill(0, 10, 0);
        $prev = [];
        if ($rows) {
            $classIds = array_unique(array_column($rows, 'class_id'));
            $subIds = array_unique(array_column($rows, 'subject_id'));
            $q = DB::table('sm_grades')->where('school_year_id', $y)->whereIn('class_id', $classIds)->whereIn('subject_id', $subIds)->whereNotNull('tbm');
            $pairs = collect($rows)->map(fn ($x) => $x['class_id'] . '-' . $x['subject_id'])->flip();
            foreach ((clone $q)->where('semester', $s)->selectRaw('class_id, subject_id, FLOOR(LEAST(tbm,9.99)) b, COUNT(*) n')->groupBy('class_id', 'subject_id', 'b')->get() as $h) {
                if ($pairs->has($h->class_id . '-' . $h->subject_id)) $hist[(int) $h->b] += (int) $h->n;
            }
            foreach ((clone $q)->selectRaw('class_id, subject_id, semester, AVG(tbm) av')->groupBy('class_id', 'subject_id', 'semester')->get() as $p) {
                if ($pairs->has($p->class_id . '-' . $p->subject_id)) $prev[$p->class_id . '-' . $p->subject_id][(int) $p->semester] = round((float) $p->av, 2);
            }
        }
        foreach ($rows as &$x) { $pp = $prev[$x['class_id'] . '-' . $x['subject_id']] ?? []; $x['avg_hk1'] = $pp[1] ?? null; $x['avg_hk2'] = $pp[2] ?? null; }
        return T::ok([
            'rows' => $rows,
            'hist' => collect($hist)->map(fn ($v, $i) => ['label' => $i . '-' . ($i + 1), 'value' => $v])->values(),
        ]);
    }

    public function resultDetail(Request $r, $csId)
    {
        $c = $this->ctx($r); if (! is_array($c)) return $c; [$tid, $y, $s] = $c;
        $cs = T::scope($tid, $y, (int) $csId)->first();
        if (! $cs) return T::fail('Không tìm thấy lớp-môn thuộc phân công của giáo viên.', 404);

        $att = DB::table('sm_att_lessons')->where('class_subject_id', $cs->cs_id)->where('school_year_id', $y)->where('semester', $s)
            ->selectRaw("student_id, SUM(status='excused') ex, SUM(status='unexcused') un, SUM(status='late') la, COUNT(*) total")->groupBy('student_id')->get()->keyBy('student_id');
        $students = DB::table('sm_enrollments as e')->join('sm_students as st', 'st.id', '=', 'e.student_id')
            ->leftJoin('sm_grades as g', fn ($j) => $j->on('g.student_id', '=', 'e.student_id')->where('g.school_year_id', $y)->where('g.semester', $s)->where('g.subject_id', $cs->subject_id))
            ->where('e.class_id', $cs->class_id)->where('e.school_year_id', $y)->orderBy('st.full_name')
            ->get(['st.id', 'st.code', 'st.full_name as name', 'st.gender', 'g.tx1', 'g.tx2', 'g.tx3', 'g.tx4', 'g.gk', 'g.ck', 'g.tbm', 'g.assessment'])
            ->map(function ($x) use ($att) {
                $a = $att[$x->id] ?? null;
                $x->absent = (int) (($a->ex ?? 0) + ($a->un ?? 0)); $x->unexcused = (int) ($a->un ?? 0); $x->late = (int) ($a->la ?? 0);
                $x->level = $x->tbm === null ? null : ($x->tbm >= 8 ? 'Giỏi' : ($x->tbm >= 6.5 ? 'Khá' : ($x->tbm >= 5 ? 'Trung bình' : ($x->tbm >= 3.5 ? 'Yếu' : 'Kém'))));
                return $x;
            });
        return T::ok(['cs' => $cs, 'students' => $students]);
    }

    public function attendance(Request $r)
    {
        $c = $this->ctx($r); if (! is_array($c)) return $c; [$tid, $y, $s] = $c;
        $rows = T::classRows($tid, $y, $s);
        $csIds = array_column($rows, 'cs_id');
        if ($r->filled('cs_id')) $csIds = array_values(array_intersect($csIds, [(int) $r->query('cs_id')]));
        $empty = ['rows' => $rows, 'by_period' => [], 'by_weekday' => [], 'trend' => [], 'top_absent' => [], 'summary' => ['total' => 0, 'present' => 0, 'late' => 0, 'excused' => 0, 'unexcused' => 0]];
        if (! $csIds) return T::ok($empty);

        $base = fn () => DB::table('sm_att_lessons as a')->whereIn('a.class_subject_id', $csIds)->where('a.school_year_id', $y)->where('a.semester', $s)
            ->when($r->filled('from'), fn ($q) => $q->whereDate('a.att_date', '>=', $r->query('from')))
            ->when($r->filled('to'), fn ($q) => $q->whereDate('a.att_date', '<=', $r->query('to')));

        $sum = $base()->selectRaw("COUNT(*) total, SUM(status='present') present, SUM(status='late') late, SUM(status='excused') excused, SUM(status='unexcused') unexcused")->first();
        $byPeriod = $base()->selectRaw("period p, ROUND(SUM(status IN ('present','late'))/COUNT(*)*100,1) v")->groupBy('period')->orderBy('period')->get()
            ->map(fn ($x) => ['label' => 'Tiết ' . $x->p, 'value' => (float) $x->v])->values();
        $names = [2 => 'Thứ 2', 3 => 'Thứ 3', 4 => 'Thứ 4', 5 => 'Thứ 5', 6 => 'Thứ 6', 7 => 'Thứ 7', 1 => 'CN'];
        $byWd = $base()->selectRaw("DAYOFWEEK(att_date) w, ROUND(SUM(status IN ('present','late'))/COUNT(*)*100,1) v")->groupBy('w')->orderBy('w')->get()
            ->map(fn ($x) => ['label' => $names[$x->w], 'value' => (float) $x->v, 'o' => $x->w == 1 ? 8 : $x->w])->sortBy('o')->values();
        $trend = $base()->selectRaw("att_date d, ROUND(SUM(status IN ('present','late'))/COUNT(*)*100,1) v")->groupBy('att_date')->orderByDesc('att_date')->limit(30)->get()
            ->reverse()->values()->map(fn ($x) => ['label' => date('d/m', strtotime($x->d)), 'value' => (float) $x->v]);
        $top = $base()->join('sm_students as st', 'st.id', '=', 'a.student_id')->join('sm_enrollments as e', fn ($j) => $j->on('e.student_id', '=', 'st.id')->where('e.school_year_id', $y))
            ->join('sm_classes as c', 'c.id', '=', 'e.class_id')->whereIn('a.status', ['excused', 'unexcused'])
            ->selectRaw("st.id, st.code, st.full_name name, c.name class, COUNT(*) absent, SUM(a.status='unexcused') unexcused")
            ->groupBy('st.id', 'st.code', 'st.full_name', 'c.name')->orderByDesc('absent')->orderByDesc('unexcused')->limit(15)->get();
        return T::ok(['rows' => $rows, 'by_period' => $byPeriod, 'by_weekday' => $byWd, 'trend' => $trend, 'top_absent' => $top,
            'summary' => ['total' => (int) $sum->total, 'present' => (int) $sum->present, 'late' => (int) $sum->late, 'excused' => (int) $sum->excused, 'unexcused' => (int) $sum->unexcused]]);
    }

    public function homework(Request $r)
    {
        $c = $this->ctx($r); if (! is_array($c)) return $c; [$tid, $y, $s] = $c;
        $rows = T::classRows($tid, $y, $s);
        $csIds = array_column($rows, 'cs_id');
        if ($r->filled('cs_id')) $csIds = array_values(array_intersect($csIds, [(int) $r->query('cs_id')]));
        if (! $csIds) return T::ok(['rows' => $rows, 'items' => [], 'pending' => 0]);
        [$from, $to] = T::semRange($y, $s);
        $q = DB::table('sm_homework as h')->join('sm_class_subjects as cs', 'cs.id', '=', 'h.class_subject_id')->join('sm_classes as c', 'c.id', '=', 'cs.class_id')
            ->join('sm_subjects as sb', 'sb.id', '=', 'cs.subject_id')
            ->leftJoin('sm_homework_submissions as sub', 'sub.homework_id', '=', 'h.id')
            ->whereIn('h.class_subject_id', $csIds)->where('h.status', '!=', 'draft')
            ->when($from, fn ($x) => $x->whereDate('h.due_at', '>=', $from))->when($to, fn ($x) => $x->whereDate('h.due_at', '<=', $to))
            ->selectRaw("h.id, h.title, h.type, h.due_at, h.max_score, c.name class, sb.name subject, cs.class_id, cs.id cs_id,
                (SELECT COUNT(*) FROM sm_enrollments e WHERE e.class_id = cs.class_id AND e.school_year_id = ?) size,
                COUNT(DISTINCT sub.student_id) subs, SUM(sub.is_late) late, SUM(sub.score IS NOT NULL) graded, SUM(sub.id IS NOT NULL AND sub.score IS NULL) pending, AVG(sub.score) av", [$y])
            ->groupBy('h.id', 'h.title', 'h.type', 'h.due_at', 'h.max_score', 'c.name', 'sb.name', 'cs.class_id', 'cs.id')
            ->orderByDesc('h.due_at')->limit(120)->get()
            ->map(function ($x) {
                $x->submit_rate = $x->size ? round(min(100, $x->subs / $x->size * 100), 1) : null;
                $x->av = $x->av !== null ? round((float) $x->av, 2) : null;
                $x->overdue = strtotime($x->due_at) < time();
                return $x;
            });
        return T::ok(['rows' => $rows, 'items' => $q, 'pending' => (int) $q->sum('pending')]);
    }

    public function plans(Request $r)
    {
        $c = $this->ctx($r); if (! is_array($c)) return $c; [$tid] = $c;
        $items = DB::table('sm_lesson_plans as p')->leftJoin('sm_subjects as s', 's.id', '=', 'p.subject_id')->where('p.teacher_id', $tid)
            ->orderByDesc('p.submitted_at')->limit(100)
            ->get(['p.id', 'p.title', 'p.grade', 'p.week_no', 'p.status', 'p.reviewer_name', 'p.review_note', 'p.submitted_at', 'p.reviewed_at', 's.name as subject']);
        $sum = ['pending' => 0, 'approved' => 0, 'rejected' => 0];
        foreach ($items as $i) if (isset($sum[$i->status])) $sum[$i->status]++;
        $byWeek = $items->groupBy('week_no')->sortKeys()->map(fn ($g, $w) => ['label' => 'Tuần ' . $w, 'value' => $g->count()])->values();
        return T::ok(['items' => $items, 'summary' => $sum, 'by_week' => $byWeek]);
    }

    public function export(Request $r, string $type)
    {
        $c = $this->ctx($r); if (! is_array($c)) return $c; [$tid, $y, $s] = $c;
        $rows = T::classRows($tid, $y, $s);
        $day = date('Y-m-d');
        if ($type === 'summary') {
            return T::csv("chuyen-mon-tong-hop-$day.csv",
                ['Lớp', 'Môn', 'Sĩ số', 'Điểm TB', 'Giỏi', 'Khá', 'TB', 'Yếu', 'Kém', '% đạt', '% khá giỏi', '% nhập điểm', 'Chuyên cần %', 'Bài tập', 'Tỷ lệ nộp %'],
                array_map(fn ($x) => [$x['class'], $x['subject'], $x['students'], $x['avg'], $x['gioi'], $x['kha'], $x['tb'], $x['yeu'], $x['kem'], $x['pass_rate'], $x['good_rate'], $x['fill'], $x['att_rate'], $x['hw'], $x['hw_submit_rate']], $rows));
        }
        if ($type === 'grades') {
            $csIds = $r->filled('cs_id') ? [(int) $r->query('cs_id')] : array_column($rows, 'cs_id');
            $out = [];
            foreach ($csIds as $id) {
                $cs = T::scope($tid, $y, $id)->first(); if (! $cs) continue;
                $list = DB::table('sm_enrollments as e')->join('sm_students as st', 'st.id', '=', 'e.student_id')
                    ->leftJoin('sm_grades as g', fn ($j) => $j->on('g.student_id', '=', 'e.student_id')->where('g.school_year_id', $y)->where('g.semester', $s)->where('g.subject_id', $cs->subject_id))
                    ->where('e.class_id', $cs->class_id)->where('e.school_year_id', $y)->orderBy('st.full_name')
                    ->get(['st.code', 'st.full_name', 'g.tx1', 'g.tx2', 'g.tx3', 'g.tx4', 'g.gk', 'g.ck', 'g.tbm', 'g.assessment']);
                foreach ($list as $x) $out[] = [$cs->class_name, $cs->subject_name, $x->code, $x->full_name, $x->tx1, $x->tx2, $x->tx3, $x->tx4, $x->gk, $x->ck, $x->tbm, $x->assessment];
            }
            return T::csv("bang-diem-hk$s-$day.csv", ['Lớp', 'Môn', 'Mã HS', 'Họ tên', 'TX1', 'TX2', 'TX3', 'TX4', 'GK', 'CK', 'TBM', 'Nhận xét'], $out);
        }
        if ($type === 'attendance') {
            $csIds = $r->filled('cs_id') ? [(int) $r->query('cs_id')] : array_column($rows, 'cs_id');
            $list = DB::table('sm_att_lessons as a')->join('sm_students as st', 'st.id', '=', 'a.student_id')->join('sm_class_subjects as cs', 'cs.id', '=', 'a.class_subject_id')
                ->join('sm_classes as c', 'c.id', '=', 'cs.class_id')->join('sm_subjects as sb', 'sb.id', '=', 'cs.subject_id')
                ->whereIn('a.class_subject_id', $csIds ?: [0])->where('a.school_year_id', $y)->where('a.semester', $s)
                ->selectRaw("c.name cls, sb.name sbj, st.code, st.full_name nm, COUNT(*) total, SUM(a.status='present') pr, SUM(a.status='late') la, SUM(a.status='excused') ex, SUM(a.status='unexcused') un")
                ->groupBy('c.name', 'sb.name', 'st.code', 'st.full_name')->orderBy('c.name')->orderBy('st.full_name')->get()
                ->map(fn ($x) => [$x->cls, $x->sbj, $x->code, $x->nm, $x->total, $x->pr, $x->la, $x->ex, $x->un, $x->total ? round(($x->pr + $x->la) / $x->total * 100, 1) : '']);
            return T::csv("chuyen-can-hk$s-$day.csv", ['Lớp', 'Môn', 'Mã HS', 'Họ tên', 'Tổng tiết', 'Có mặt', 'Muộn', 'Vắng có phép', 'Vắng không phép', 'Chuyên cần %'], $list);
        }
        if ($type === 'homework') {
            $res = $this->homework($r)->getData(true)['data']['items'] ?? [];
            return T::csv("bai-tap-hk$s-$day.csv", ['Tiêu đề', 'Lớp', 'Môn', 'Hạn nộp', 'Sĩ số', 'Đã nộp', 'Nộp muộn', 'Đã chấm', 'Chưa chấm', 'Điểm TB'],
                array_map(fn ($x) => [$x['title'], $x['class'], $x['subject'], $x['due_at'], $x['size'], $x['subs'], $x['late'], $x['graded'], $x['pending'], $x['av']], $res));
        }
        return T::fail('Loại xuất không hợp lệ.', 404);
    }
}
