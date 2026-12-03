<?php

namespace Modules\StudentDash\Controllers;

use App\Http\Controllers\Controller;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;
use Modules\StudentDash\Support\StudentCtx;

/** Trang chủ Cổng Học sinh: tổng hợp học tập, chuyên cần, bài tập, học phí, thông báo của CHÍNH học sinh đang đăng nhập. */
class HomeController extends Controller
{
    use StudentCtx;

    public function dashboard(Request $r)
    {
        $c = $this->me($r);
        $acad = $this->academic($c);
        $att = $this->attendance($c);
        $hw = $this->homework($c);
        $fees = $this->fees($c);
        $exams = $this->exams($c);
        $notices = $this->notices($c);
        $inbox = $this->inbox($c);
        $ach = $this->achievements($c);
        $tt = $this->timetable($c);
        $plan = $this->planner($c, $acad);
        $teacher = $c['cls']->homeroom_teacher_id ? DB::table('sm_teachers')->where('id', $c['cls']->homeroom_teacher_id)->value('full_name') : null;
        $birthday = null;
        if ($c['st']->birth_date) {
            $next = date('Y') . substr($c['st']->birth_date, 4);
            if ($next < date('Y-m-d')) $next = (date('Y') + 1) . substr($c['st']->birth_date, 4);
            $d = (int) round((strtotime($next) - strtotime(date('Y-m-d'))) / 86400);
            if ($d <= 7) $birthday = ['in_days' => $d, 'age' => (int) date('Y', strtotime($next)) - (int) substr($c['st']->birth_date, 0, 4)];
        }
        return response()->json(['data' => [
            'student' => ['id' => $c['sid'], 'code' => $c['st']->code, 'full_name' => $c['st']->full_name, 'gender' => $c['st']->gender, 'birth_date' => $c['st']->birth_date],
            'class' => ['id' => $c['cid'], 'name' => $c['cls']->name, 'grade' => (int) $c['cls']->grade, 'homeroom_teacher' => $teacher], 'year' => $c['year'], 'birthday' => $birthday,
            'server_now' => date('Y-m-d H:i:s'), 'academic' => $acad, 'attendance' => $att, 'homework' => $hw, 'fees' => $fees, 'exams' => $exams, 'notices' => $notices, 'inbox' => $inbox,
            'achievements' => $ach, 'timetable' => $tt, 'planner' => $plan,
            'insights' => $this->insights($c, $acad, $att, $hw, $fees, $exams, $notices, $plan, $birthday),
        ]]);
    }

    // ---------------------------------------------------------------- HỌC TẬP
    private function academic(array $c): array
    {
        $subjects = DB::table('sm_subjects')->get(['id', 'name', 'sort_order'])->keyBy('id');
        $G = [];   // lớp: [student][subject][semester] = tbm
        $mine = []; // chi tiết điểm của riêng học sinh
        foreach (DB::table('sm_grades')->where('class_id', $c['cid'])->where('school_year_id', $c['sy'])->get(['student_id', 'subject_id', 'semester', 'tx1', 'tx2', 'tx3', 'tx4', 'gk', 'ck', 'tbm']) as $g) {
            $G[$g->student_id][$g->subject_id][(int) $g->semester] = $g->tbm === null ? null : (float) $g->tbm;
            if ((int) $g->student_id === $c['sid']) $mine[$g->subject_id][(int) $g->semester] = $g;
        }
        $avgs = function (array $byStudent): array {   // [student] => [h1, h2, year]
            $o = [];
            foreach ($byStudent as $sid => $subs) {
                $h1 = $h2 = $yr = [];
                foreach ($subs as $by) {
                    $a = $by[1] ?? null; $b = $by[2] ?? null;
                    if ($a !== null) $h1[] = $a;
                    if ($b !== null) $h2[] = $b;
                    $y = $this->yearTbm($a, $b);
                    if ($y !== null) $yr[] = $y;
                }
                $o[$sid] = [$this->mean($h1), $this->mean($h2), $this->mean($yr)];
            }
            return $o;
        };
        $classAvg = $avgs($G);
        $me = $classAvg[$c['sid']] ?? [null, null, null];
        $yearAll = array_values(array_filter(array_map(fn ($a) => $a[2], $classAvg), fn ($x) => $x !== null));

        // toàn khối (cùng năm học) để xếp hạng khối
        $grade = [];
        foreach (DB::select("SELECT g.student_id, g.subject_id, g.semester, g.tbm FROM sm_grades g JOIN sm_classes c ON c.id = g.class_id WHERE c.grade = ? AND g.school_year_id = ? AND g.tbm IS NOT NULL", [$c['cls']->grade, $c['sy']]) as $g) {
            $grade[$g->student_id][$g->subject_id][(int) $g->semester] = (float) $g->tbm;
        }
        $gradeAvg = $avgs($grade);
        $gradeYear = array_values(array_filter(array_map(fn ($a) => $a[2], $gradeAvg), fn ($x) => $x !== null));

        // từng môn
        $list = [];
        foreach ($mine as $sid => $by) {
            $h1 = isset($by[1]->tbm) ? (float) $by[1]->tbm : null;
            $h2 = isset($by[2]->tbm) ? (float) $by[2]->tbm : null;
            $yr = $this->yearTbm($h1, $h2);
            $colYear = [];
            foreach ($G as $stu => $subs) {
                if (isset($subs[$sid])) { $y = $this->yearTbm($subs[$sid][1] ?? null, $subs[$sid][2] ?? null); if ($y !== null) $colYear[] = $y; }
            }
            $cm = $colYear ? array_sum($colYear) / count($colYear) : null;
            $list[] = [
                'id' => (int) $sid, 'name' => $subjects[$sid]->name ?? '', 'sort' => (int) ($subjects[$sid]->sort_order ?? 0), 'hk1' => $h1, 'hk2' => $h2, 'year' => $yr === null ? null : round($yr, 2),
                'class_avg' => $cm === null ? null : round($cm, 2), 'diff' => ($yr !== null && $cm !== null) ? round($yr - $cm, 2) : null,
                'rank' => $yr === null ? null : $this->rankIn($yr, $colYear), 'rank_of' => count($colYear),
            ];
        }
        usort($list, fn ($a, $b) => $a['sort'] <=> $b['sort']);
        $rated = array_values(array_filter($list, fn ($s) => $s['year'] !== null));
        $byDiff = $rated; usort($byDiff, fn ($a, $b) => ($b['diff'] ?? 0) <=> ($a['diff'] ?? 0));
        $byScore = $rated; usort($byScore, fn ($a, $b) => $b['year'] <=> $a['year']);

        // lịch sử các năm học trước
        $hist = [];
        foreach (DB::select("SELECT g.school_year_id, y.label, g.subject_id, g.semester, g.tbm FROM sm_grades g JOIN sm_school_years y ON y.id = g.school_year_id WHERE g.student_id = ? AND g.school_year_id <> ? AND g.tbm IS NOT NULL", [$c['sid'], $c['sy']]) as $g) {
            $hist[$g->school_year_id]['label'] = $g->label;
            $hist[$g->school_year_id]['s'][$g->subject_id][(int) $g->semester] = (float) $g->tbm;
        }
        $history = [];
        foreach ($hist as $yid => $h) {
            $ys = array_filter(array_map(fn ($by) => $this->yearTbm($by[1] ?? null, $by[2] ?? null), $h['s']), fn ($x) => $x !== null);
            $a = $ys ? array_sum($ys) / count($ys) : null;
            $history[] = ['year_id' => (int) $yid, 'label' => $h['label'], 'avg' => $a === null ? null : round($a, 2), 'rank_label' => $this->rankOf($a)];
        }
        usort($history, fn ($a, $b) => $a['year_id'] <=> $b['year_id']);

        $co = DB::table('sm_conduct')->where('student_id', $c['sid'])->where('school_year_id', $c['sy'])->first(['hk1', 'hk2', 'year_result']);
        $yr = $me[2];
        return [
            'avg1' => $me[0] === null ? null : round($me[0], 2), 'avg2' => $me[1] === null ? null : round($me[1], 2), 'avg_year' => $yr === null ? null : round($yr, 2),
            'delta' => ($me[0] !== null && $me[1] !== null) ? round($me[1] - $me[0], 2) : null, 'rank_label' => $this->rankOf($yr),
            'class_avg' => $yearAll ? round(array_sum($yearAll) / count($yearAll), 2) : null, 'grade_avg' => $gradeYear ? round(array_sum($gradeYear) / count($gradeYear), 2) : null,
            'rank_class' => $yr === null ? null : $this->rankIn($yr, $yearAll), 'class_size' => count($yearAll),
            'rank_grade' => $yr === null ? null : $this->rankIn($yr, $gradeYear), 'grade_size' => count($gradeYear),
            'subjects' => $list, 'best' => array_map(fn ($s) => $s['id'], array_slice($byScore, 0, 3)), 'strong' => array_map(fn ($s) => $s['id'], array_slice($byDiff, 0, 3)),
            'weak' => array_map(fn ($s) => $s['id'], array_slice(array_reverse($byDiff), 0, 3)),
            'conduct' => $co ? ['hk1' => $co->hk1, 'hk2' => $co->hk2, 'year' => $co->year_result] : null, 'history' => $history,
        ];
    }

    /** Chi tiết một môn: điểm thành phần, so với lớp, bài tập của môn. */
    public function subject(Request $r, int $id)
    {
        $c = $this->me($r);
        $sub = DB::table('sm_subjects')->where('id', $id)->first(['id', 'name']);
        abort_unless($sub, 404, 'Không tìm thấy môn học.');
        $cs = DB::table('sm_class_subjects as cs')->leftJoin('sm_teachers as t', 't.id', '=', 'cs.teacher_id')->where('cs.class_id', $c['cid'])->where('cs.subject_id', $id)->first(['cs.id', 't.full_name as teacher']);
        abort_unless($cs, 404, 'Lớp của em không học môn này.');
        $mine = DB::table('sm_grades')->where('student_id', $c['sid'])->where('school_year_id', $c['sy'])->where('subject_id', $id)->get()->keyBy('semester');
        $cls = [];
        foreach (DB::table('sm_grades')->where('class_id', $c['cid'])->where('school_year_id', $c['sy'])->where('subject_id', $id)->whereNotNull('tbm')->get(['student_id', 'semester', 'tbm']) as $g) {
            $cls[$g->semester][] = (float) $g->tbm;
        }
        $sem = function ($k) use ($mine, $cls) {
            $g = $mine[$k] ?? null;
            $col = $cls[$k] ?? [];
            return $g ? ['tx' => array_values(array_filter([$g->tx1, $g->tx2, $g->tx3, $g->tx4], fn ($v) => $v !== null)), 'gk' => $g->gk, 'ck' => $g->ck, 'tbm' => $g->tbm, 'assessment' => $g->assessment ?? null,
                'class_avg' => $col ? round(array_sum($col) / count($col), 2) : null, 'rank' => $g->tbm === null ? null : $this->rankIn((float) $g->tbm, $col), 'rank_of' => count($col),
                'class_max' => $col ? max($col) : null, 'class_min' => $col ? min($col) : null] : null;
        };
        $hw = DB::select("SELECT h.id, h.title, h.type, h.max_score, h.due_at, sub.status AS sub_status, sub.score FROM sm_homework h
            LEFT JOIN sm_homework_submissions sub ON sub.homework_id = h.id AND sub.student_id = ? AND sub.attempt = (SELECT MAX(x.attempt) FROM sm_homework_submissions x WHERE x.homework_id = h.id AND x.student_id = ?)
            WHERE h.class_subject_id = ? AND h.status = 'published' ORDER BY h.due_at DESC LIMIT 8", [$c['sid'], $c['sid'], $cs->id]);
        return response()->json(['data' => ['subject' => $sub, 'teacher' => $cs->teacher, 'hk1' => $sem(1), 'hk2' => $sem(2), 'homework' => $hw]]);
    }

    // ---------------------------------------------------------------- CHUYÊN CẦN
    private function attendance(array $c): array
    {
        $rows = DB::table('sm_att_records')->where('student_id', $c['sid'])->where('school_year_id', $c['sy'])->orderByDesc('att_date')->get(['att_date', 'status']);
        $n = $rows->count();
        $cnt = ['present' => 0, 'late' => 0, 'excused' => 0, 'unexcused' => 0];
        foreach ($rows as $x) { if (isset($cnt[$x->status])) $cnt[$x->status]++; }
        $streak = 0;
        foreach ($rows as $x) { if (in_array($x->status, ['present', 'late'], true)) $streak++; else break; }
        $cls = DB::selectOne("SELECT COUNT(*) AS t, COALESCE(SUM(status IN ('present','late')), 0) AS g FROM sm_att_records WHERE class_id = ? AND school_year_id = ?", [$c['cid'], $c['sy']]);
        $months = DB::select("SELECT DATE_FORMAT(att_date, '%Y-%m') AS ym, COUNT(*) AS total, SUM(status IN ('present','late')) AS good FROM sm_att_records WHERE student_id = ? AND school_year_id = ? GROUP BY ym ORDER BY ym DESC LIMIT 6", [$c['sid'], $c['sy']]);
        $leaves = DB::table('sm_att_leaves')->where('student_id', $c['sid'])->orderByDesc('id')->limit(5)->get(['id', 'leave_type', 'from_date', 'to_date', 'reason', 'status', 'reviewer_note', 'created_at']);
        return [
            'total' => $n, 'rate' => $n ? round(100 * ($cnt['present'] + $cnt['late']) / $n, 1) : null, 'counts' => $cnt, 'streak' => $streak, 'last_date' => $rows->first()->att_date ?? null,
            'class_rate' => $cls->t ? round(100 * $cls->g / $cls->t, 1) : null,
            'strip' => $rows->take(30)->reverse()->values()->map(fn ($x) => ['date' => $x->att_date, 'status' => $x->status])->all(),
            'months' => array_reverse(array_map(fn ($m) => ['ym' => $m->ym, 'rate' => $m->total ? round(100 * $m->good / $m->total, 1) : null], $months)),
            'leaves' => $leaves, 'pending_leaves' => $leaves->where('status', 'pending')->count(),
        ];
    }

    // ---------------------------------------------------------------- BÀI TẬP
    private function homework(array $c): array
    {
        $rows = DB::select("SELECT h.id, h.title, h.type, h.priority, h.max_score, h.due_at, s.name AS subject, sub.status AS sub_status, sub.score, sub.is_late, sub.submitted_at, st.progress
            FROM sm_homework h JOIN sm_class_subjects cs ON cs.id = h.class_subject_id JOIN sm_subjects s ON s.id = cs.subject_id
            LEFT JOIN sm_homework_submissions sub ON sub.homework_id = h.id AND sub.student_id = ? AND sub.attempt = (SELECT MAX(x.attempt) FROM sm_homework_submissions x WHERE x.homework_id = h.id AND x.student_id = ?)
            LEFT JOIN sm_homework_student_state st ON st.homework_id = h.id AND st.student_id = ?
            WHERE cs.class_id = ? AND h.status = 'published' ORDER BY h.due_at", [$c['sid'], $c['sid'], $c['sid'], $c['cid']]);
        $now = date('Y-m-d H:i:s');
        $cnt = ['total' => count($rows), 'graded' => 0, 'submitted' => 0, 'overdue' => 0, 'upcoming' => 0];
        $scores = [];
        $due = $over = [];
        foreach ($rows as $h) {
            $h = (array) $h;
            if ($h['sub_status'] === 'graded') { $cnt['graded']++; if ($h['score'] !== null && (float) $h['max_score'] > 0) $scores[] = 10 * (float) $h['score'] / (float) $h['max_score']; }
            elseif ($h['sub_status']) $cnt['submitted']++;
            elseif ($h['due_at'] < $now) { $cnt['overdue']++; $h['state'] = 'overdue'; $over[] = $h; }
            else { $cnt['upcoming']++; $h['state'] = 'upcoming'; $due[] = $h; }
        }
        usort($over, fn ($a, $b) => strcmp($b['due_at'], $a['due_at']));
        return ['counts' => $cnt, 'avg_score' => $scores ? round(array_sum($scores) / count($scores), 2) : null, 'pending' => array_slice(array_merge($due, $over), 0, 8)];
    }

    // ---------------------------------------------------------------- HỌC PHÍ & VÍ
    private function fees(array $c): array
    {
        $inv = DB::select("SELECT i.id, i.code, i.title, i.due_date, i.total, COALESCE((SELECT SUM(p.amount) FROM sm_payments p WHERE p.invoice_id = i.id AND p.status = 'confirmed'), 0) AS paid,
            COALESCE((SELECT SUM(p.amount) FROM sm_payments p WHERE p.invoice_id = i.id AND p.status = 'pending'), 0) AS pending
            FROM sm_invoices i WHERE i.student_id = ? AND i.status <> 'cancelled' ORDER BY i.due_date", [$c['sid']]);
        $today = date('Y-m-d');
        $out = $over = $paid = 0; $overN = 0; $unpaid = [];
        foreach ($inv as $i) {
            $o = max(0, (int) $i->total - (int) $i->paid);
            $paid += (int) $i->paid;
            if ($o > 0) {
                $out += $o;
                $isOver = $i->due_date !== null && $i->due_date < $today;
                if ($isOver) { $over += $o; $overN++; }
                $unpaid[] = ['id' => (int) $i->id, 'code' => $i->code, 'title' => $i->title, 'due_date' => $i->due_date, 'total' => (int) $i->total, 'paid' => (int) $i->paid, 'outstanding' => $o, 'pending' => (int) $i->pending, 'overdue' => $isOver];
            }
        }
        $wallet = Schema::hasTable('sm_wallets') ? DB::table('sm_wallets')->where('student_code', $c['st']->code)->value('balance') : null;
        return ['invoices' => count($inv), 'outstanding' => $out, 'overdue_amount' => $over, 'overdue_count' => $overN, 'paid_total' => $paid, 'unpaid' => array_slice($unpaid, 0, 5), 'wallet' => $wallet === null ? null : (int) $wallet];
    }

    // ---------------------------------------------------------------- LỊCH THI
    private function exams(array $c): array
    {
        $q = fn ($op) => DB::select("SELECT e.exam_date, e.start_time, e.duration_minutes, e.exam_format, s.name AS subject, p.name AS period, p.semester FROM sm_exam_schedules e
            JOIN sm_exam_periods p ON p.id = e.exam_period_id JOIN sm_subjects s ON s.id = e.subject_id WHERE e.grade = ? AND e.exam_date $op ? ORDER BY e.exam_date " . ($op === '>=' ? 'ASC' : 'DESC') . ', e.start_time LIMIT 6', [$c['cls']->grade, date('Y-m-d')]);
        $up = $q('>=');
        return ['upcoming' => $up, 'recent' => $up ? [] : $q('<')];
    }

    // ---------------------------------------------------------------- THÔNG BÁO
    private function notices(array $c): array
    {
        if (! Schema::hasTable('sm_nt_notices')) return ['items' => [], 'unread' => 0];
        $rows = DB::select("SELECT n.id, n.title, n.body, n.category, n.priority, n.pinned, n.require_ack, n.sent_at, (SELECT r.read_at FROM sm_nt_reads r WHERE r.notice_id = n.id AND r.user_type = 'student' AND r.user_key = ?) AS read_at
            FROM sm_nt_notices n WHERE n.status = 'sent' AND n.to_students = 1 AND (n.expires_at IS NULL OR n.expires_at > UTC_TIMESTAMP())
              AND ((n.grades = '' AND n.class_ids = '') OR FIND_IN_SET(?, n.grades) OR FIND_IN_SET(?, n.class_ids))
            ORDER BY n.pinned DESC, FIELD(n.priority, 'urgent', 'high', 'normal'), n.sent_at DESC LIMIT 6", [$c['st']->code, $c['cls']->grade, $c['cid']]);
        $items = array_map(fn ($x) => ['id' => (int) $x->id, 'title' => $x->title, 'body' => mb_substr(strip_tags((string) $x->body), 0, 240), 'category' => $x->category, 'priority' => $x->priority, 'pinned' => (int) $x->pinned,
            'require_ack' => (int) $x->require_ack, 'sent_at' => $x->sent_at, 'read' => $x->read_at !== null], $rows);
        return ['items' => $items, 'unread' => count(array_filter($items, fn ($i) => ! $i['read']))];
    }

    private function inbox(array $c): array
    {
        if (! Schema::hasTable('notifications') || ! $c['account_id']) return ['items' => [], 'unread' => 0];
        $q = DB::table('notifications')->where('user_id', $c['account_id']);
        return ['unread' => (clone $q)->where('is_read', 0)->count(), 'items' => (clone $q)->orderByDesc('created_at')->limit(5)->get(['id', 'title', 'body', 'type', 'link', 'is_read', 'created_at'])];
    }

    // ---------------------------------------------------------------- THÀNH TÍCH
    private function achievements(array $c): array
    {
        $q = DB::table('sm_disc_commendations')->where('student_id', $c['sid'])->where('status', 'approved');
        $comments = Schema::hasTable('sm_student_comments') ? DB::table('sm_student_comments as k')->leftJoin('sm_subjects as s', 's.id', '=', 'k.subject_id')->leftJoin('sm_teachers as t', 't.id', '=', 'k.teacher_id')
            ->where('k.student_id', $c['sid'])->where('k.status', 'published')->orderByDesc('k.published_at')->limit(3)->get(['k.id', 'k.kind', 'k.content', 'k.rating', 'k.published_at', 's.name as subject', 't.full_name as teacher']) : collect();
        return ['commendations_total' => (clone $q)->count(), 'commendations' => (clone $q)->orderByDesc('awarded_date')->limit(5)->get(['id', 'kind', 'title', 'description', 'points', 'awarded_date', 'semester']), 'comments' => $comments];
    }

    // ---------------------------------------------------------------- THỜI KHÓA BIỂU
    private function timetable(array $c): array
    {
        $day = function (string $date) use ($c) {
            $rows = DB::select("SELECT t.period, p.start_time, p.end_time, s.name AS subject, te.full_name AS teacher FROM sm_timetable t JOIN sm_class_subjects cs ON cs.id = t.class_subject_id
                JOIN sm_subjects s ON s.id = cs.subject_id LEFT JOIN sm_teachers te ON te.id = cs.teacher_id LEFT JOIN sm_periods p ON p.id = t.period
                WHERE t.class_id = ? AND t.weekday = ? ORDER BY t.period", [$c['cid'], (int) date('N', strtotime($date)) + 1]);
            return ['date' => $date, 'rows' => $rows];
        };
        $today = date('Y-m-d');
        $next = $today;
        do { $next = date('Y-m-d', strtotime($next . ' +1 day')); } while ((int) date('N', strtotime($next)) === 7);
        return ['today' => $day($today), 'next' => $day($next), 'is_sunday' => (int) date('N') === 7];
    }

    // ---------------------------------------------------------------- MỤC TIÊU, KẾ HOẠCH, TỰ HỌC
    private function planner(array $c, array $acad): array
    {
        $goals = [];
        foreach (DB::table('sm_st_goals')->where('student_id', $c['sid'])->where('school_year_id', $c['sy'])->get() as $g) {
            $cur = null; $name = 'Điểm trung bình chung';
            if ((int) $g->subject_id === 0) {
                $cur = $g->semester == 1 ? $acad['avg1'] : ($g->semester == 2 ? $acad['avg2'] : $acad['avg_year']);
            } else {
                $s = collect($acad['subjects'])->firstWhere('id', (int) $g->subject_id);
                $name = $s['name'] ?? 'Môn học';
                $cur = $s ? ($g->semester == 1 ? $s['hk1'] : ($g->semester == 2 ? $s['hk2'] : $s['year'])) : null;
            }
            $goals[] = ['id' => (int) $g->id, 'subject_id' => (int) $g->subject_id, 'name' => $name, 'semester' => (int) $g->semester, 'target' => (float) $g->target, 'current' => $cur === null ? null : round((float) $cur, 2), 'note' => $g->note];
        }
        $todos = DB::table('sm_st_todos as t')->leftJoin('sm_subjects as s', 's.id', '=', 't.subject_id')->where('t.student_id', $c['sid'])->where('t.status', 'open')
            ->orderByRaw('t.due_date IS NULL')->orderBy('t.due_date')->orderByRaw("FIELD(t.priority,'high','normal','low')")->limit(12)->get(['t.id', 't.title', 't.note', 't.subject_id', 't.homework_id', 't.priority', 't.due_date', 's.name as subject']);
        $week = [];
        for ($i = 6; $i >= 0; $i--) $week[date('Y-m-d', strtotime("-$i day"))] = 0;
        $logs = DB::table('sm_st_study')->where('student_id', $c['sid'])->where('studied_on', '>=', array_key_first($week))->get(['studied_on', 'minutes']);
        foreach ($logs as $l) { if (isset($week[$l->studied_on])) $week[$l->studied_on] += (int) $l->minutes; }
        $days = DB::table('sm_st_study')->where('student_id', $c['sid'])->where('studied_on', '<=', date('Y-m-d'))->distinct()->orderByDesc('studied_on')->limit(60)->pluck('studied_on')->all();
        $streak = 0; $cur = date('Y-m-d');
        if ($days && $days[0] !== $cur) $cur = date('Y-m-d', strtotime('-1 day'));   // chưa học hôm nay thì vẫn giữ chuỗi của hôm qua
        foreach ($days as $d) { if ($d === $cur) { $streak++; $cur = date('Y-m-d', strtotime($cur . ' -1 day')); } elseif ($d < $cur) break; }
        $recent = DB::table('sm_st_study as t')->leftJoin('sm_subjects as s', 's.id', '=', 't.subject_id')->where('t.student_id', $c['sid'])->orderByDesc('t.studied_on')->orderByDesc('t.id')->limit(5)->get(['t.id', 't.minutes', 't.studied_on', 't.note', 's.name as subject']);
        return ['goals' => $goals, 'todos' => $todos, 'study' => ['week' => array_map(fn ($d, $m) => ['date' => $d, 'minutes' => $m], array_keys($week), array_values($week)), 'week_minutes' => array_sum($week), 'streak' => $streak, 'recent' => $recent]];
    }

    // ---------------------------------------------------------------- GỢI Ý THÔNG MINH
    private function insights(array $c, array $acad, array $att, array $hw, array $fees, array $exams, array $notices, array $plan, ?array $bd): array
    {
        $o = [];
        $money = fn ($n) => number_format((int) $n, 0, ',', '.') . ' đ';
        $name = fn ($id) => collect($acad['subjects'])->firstWhere('id', $id)['name'] ?? '';
        if ($bd && $bd['in_days'] === 0) $o[] = ['level' => 'good', 'title' => 'Chúc mừng sinh nhật em!', 'detail' => "Hôm nay em tròn {$bd['age']} tuổi. Chúc em một ngày thật vui và học tập thật tốt.", 'href' => null];
        if ($fees['overdue_count'] > 0) $o[] = ['level' => 'danger', 'title' => "Còn nợ học phí quá hạn {$money($fees['overdue_amount'])}", 'detail' => "{$fees['overdue_count']} khoản đã quá hạn. Em hoặc phụ huynh vui lòng thanh toán sớm.", 'href' => '/student/fees'];
        elseif ($fees['outstanding'] > 0) $o[] = ['level' => 'warn', 'title' => "Còn {$money($fees['outstanding'])} học phí chưa đóng", 'detail' => 'Chưa đến hạn, em có thể chủ động thanh toán trước.', 'href' => '/student/fees'];
        if ($hw['counts']['overdue'] > 0) $o[] = ['level' => 'warn', 'title' => "{$hw['counts']['overdue']} bài tập quá hạn chưa nộp", 'detail' => 'Liên hệ giáo viên bộ môn nếu em cần nộp bù.', 'href' => '/student/homework'];
        if ($hw['counts']['upcoming'] > 0) $o[] = ['level' => 'info', 'title' => "{$hw['counts']['upcoming']} bài tập sắp đến hạn", 'detail' => 'Lên kế hoạch làm bài trước hạn để không bị trừ điểm.', 'href' => '/student/homework'];
        if ($att['rate'] !== null && $att['rate'] < 90) $o[] = ['level' => 'warn', 'title' => "Chuyên cần của em là {$att['rate']}%", 'detail' => 'Dưới 90%. Hãy cố gắng đi học đầy đủ, nếu nghỉ hãy gửi đơn xin phép.', 'href' => '/student/attendance'];
        elseif ($att['streak'] >= 10) $o[] = ['level' => 'good', 'title' => "Chuỗi {$att['streak']} buổi đi học liên tiếp", 'detail' => 'Em đang giữ chuyên cần rất tốt, hãy tiếp tục nhé.', 'href' => null];
        $weak = $acad['weak'][0] ?? null;
        $ws = $weak ? collect($acad['subjects'])->firstWhere('id', $weak) : null;
        if ($ws && ($ws['diff'] ?? 0) <= -0.5) $o[] = ['level' => 'warn', 'title' => "{$ws['name']} thấp hơn trung bình lớp {$this->absd($ws['diff'])} điểm", 'detail' => "Điểm năm của em là {$ws['year']}, trung bình lớp {$ws['class_avg']}. Xem chi tiết môn để biết nên cải thiện phần nào.", 'href' => null, 'subject_id' => $ws['id']];
        $st = $acad['strong'][0] ?? null;
        $ss = $st ? collect($acad['subjects'])->firstWhere('id', $st) : null;
        if ($ss && ($ss['diff'] ?? 0) >= 1) $o[] = ['level' => 'good', 'title' => "{$ss['name']} là môn nổi bật của em", 'detail' => "Cao hơn trung bình lớp {$this->absd($ss['diff'])} điểm.", 'href' => null, 'subject_id' => $ss['id']];
        if ($acad['delta'] !== null && $acad['delta'] >= 0.3) $o[] = ['level' => 'good', 'title' => 'Điểm học kỳ 2 tiến bộ hơn học kỳ 1', 'detail' => 'Tăng ' . number_format($acad['delta'], 2, ',', '') . ' điểm trung bình. Rất đáng khen!', 'href' => null];
        elseif ($acad['delta'] !== null && $acad['delta'] <= -0.3) $o[] = ['level' => 'warn', 'title' => 'Điểm học kỳ 2 thấp hơn học kỳ 1', 'detail' => 'Giảm ' . number_format(abs($acad['delta']), 2, ',', '') . ' điểm trung bình. Em nên trao đổi với giáo viên chủ nhiệm.', 'href' => null];
        foreach ($plan['goals'] as $g) {
            if ((int) $g['subject_id'] === 0 && (int) $g['semester'] === 0 && $g['current'] !== null) {
                $gap = round($g['target'] - $g['current'], 2);
                $o[] = $gap <= 0 ? ['level' => 'good', 'title' => 'Em đã đạt mục tiêu điểm trung bình', 'detail' => "Mục tiêu {$g['target']}, hiện tại {$g['current']}.", 'href' => null]
                    : ['level' => 'info', 'title' => "Còn thiếu {$gap} điểm để đạt mục tiêu {$g['target']}", 'detail' => 'Dùng “Giả lập điểm” để biết cần đạt bao nhiêu ở học kỳ 2.', 'href' => null];
                break;
            }
        }
        $e = $exams['upcoming'][0] ?? null;
        if ($e) { $d = (int) round((strtotime($e->exam_date) - strtotime(date('Y-m-d'))) / 86400); if ($d <= 14) $o[] = ['level' => 'info', 'title' => "Sắp thi {$e->subject} ({$d} ngày nữa)", 'detail' => date('d/m/Y', strtotime($e->exam_date)) . ' · ' . substr((string) $e->start_time, 0, 5), 'href' => '/student/schedule']; }
        if ($notices['unread'] > 0) $o[] = ['level' => 'info', 'title' => "{$notices['unread']} thông báo mới từ nhà trường", 'detail' => 'Em nên đọc để không bỏ lỡ thông tin quan trọng.', 'href' => '/student/notifications'];
        if ($att['pending_leaves'] > 0) $o[] = ['level' => 'info', 'title' => "{$att['pending_leaves']} đơn xin nghỉ đang chờ duyệt", 'detail' => 'Giáo viên chủ nhiệm sẽ phản hồi sớm.', 'href' => '/student/attendance'];
        $order = ['danger' => 0, 'warn' => 1, 'info' => 2, 'good' => 3];
        usort($o, fn ($a, $b) => $order[$a['level']] <=> $order[$b['level']]);
        return array_slice($o, 0, 8);
    }

    private function absd($v): string
    {
        return number_format(abs((float) $v), 2, ',', '');
    }
}
