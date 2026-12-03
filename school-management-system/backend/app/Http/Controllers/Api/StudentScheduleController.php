<?php
// backend/app/Http/Controllers/Api/StudentScheduleController.php
// Lịch học học sinh – /api/student/sl/*  (đăng nhập bằng token của cổng Học sinh)
namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use Carbon\Carbon;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;

class StudentScheduleController extends Controller
{
    private const DEFAULT_PERIODS = [1 => ['07:00', '07:45'], 2 => ['07:50', '08:35'], 3 => ['08:55', '09:40'], 4 => ['09:45', '10:30'], 5 => ['10:35', '11:20'],
        6 => ['13:30', '14:15'], 7 => ['14:20', '15:05'], 8 => ['15:25', '16:10'], 9 => ['16:15', '17:00']];
    private const PALETTE = ['#1e88d9', '#0ea5a4', '#8b5cf6', '#f59e0b', '#e11d48', '#16a34a', '#ec4899', '#6366f1', '#0891b2', '#ea580c', '#65a30d', '#7c3aed'];
    private const COLORS = ['blue', 'teal', 'green', 'orange', 'rose', 'violet', 'slate'];
    private const WD = [2 => 'Thứ 2', 3 => 'Thứ 3', 4 => 'Thứ 4', 5 => 'Thứ 5', 6 => 'Thứ 6', 7 => 'Thứ 7', 8 => 'Chủ nhật'];

    /* ------------------------------------------------------------ xác thực & tiện ích */
    private ?object $meCache = null;

    /** Nhận diện học sinh đang đăng nhập (middleware StudentToken nếu có, hoặc tự tra token). */
    private function me(Request $r): object
    {
        if ($this->meCache) return $this->meCache;
        $sid = 0;
        foreach (['student', 'student_account', 'account', 'auth_student'] as $k) {
            $o = $r->attributes->get($k);
            if (is_object($o)) { $sid = (int) ($o->student_id ?? 0); if ($sid) break; }
        }
        if (!$sid && ($v = $r->attributes->get('student_id'))) $sid = (int) $v;
        if (!$sid && ($t = $r->bearerToken())) {
            $row = DB::table('sm_api_tokens as t')->join('sm_accounts as a', 'a.id', '=', 't.account_id')
                ->where('t.token_hash', hash('sha256', $t))->where('t.expires_at', '>', now())->whereNotNull('a.student_id')->first(['a.student_id']);
            if ($row) $sid = (int) $row->student_id;
        }
        abort_unless($sid, 401, 'Bạn cần đăng nhập bằng tài khoản học sinh.');
        $s = DB::table('sm_students')->find($sid);
        abort_unless($s, 401, 'Không tìm thấy học sinh.');
        $y = DB::table('sm_school_years')->where('is_current', 1)->first() ?: DB::table('sm_school_years')->orderByDesc('id')->first();
        $cid = (int) DB::table('sm_enrollments')->where('student_id', $sid)->where('school_year_id', $y->id ?? 0)->value('class_id') ?: (int) $s->class_id;
        $c = $cid ? DB::table('sm_classes as c')->leftJoin('sm_teachers as t', 't.id', '=', 'c.homeroom_teacher_id')->where('c.id', $cid)->first(['c.*', 't.full_name as hr_name', 't.phone as hr_phone', 't.email as hr_email']) : null;
        return $this->meCache = (object) ['id' => $sid, 'code' => $s->code, 'name' => $s->full_name, 'gender' => $s->gender, 'class_id' => $cid, 'class' => $c, 'year' => $y];
    }
    private function wd(string $d): int { return (int) date('N', strtotime($d)) + 1; }
    private function todayStr(): string { return Carbon::now()->toDateString(); }
    private function date(Request $r, string $k = 'date'): string { $d = (string) $r->query($k, ''); return preg_match('/^\d{4}-\d{2}-\d{2}$/', $d) && strtotime($d) ? $d : $this->todayStr(); }
    private function monday(string $d): string { return Carbon::parse($d)->startOfWeek(Carbon::MONDAY)->toDateString(); }
    private function addDays(string $d, int $n): string { return Carbon::parse($d)->addDays($n)->toDateString(); }

    private function periods(): array
    {
        $out = []; $rows = DB::table('sm_periods')->orderBy('id')->get();
        foreach ($rows as $p) $out[(int) $p->id] = [substr((string) $p->start_time, 0, 5), substr((string) $p->end_time, 0, 5)];
        return $out ?: self::DEFAULT_PERIODS;
    }
    private function color(?string $c, int $sid): string { return $c && preg_match('/^#[0-9a-f]{6}$/i', $c) ? $c : self::PALETTE[$sid % count(self::PALETTE)]; }

    /** Các tiết của lớp trong khoảng ngày [from, to], kèm bài giảng, điểm danh, đơn nghỉ, ghi chú. */
    private function slots(object $me, string $from, string $to): array
    {
        if (!$me->class_id) return [];
        $per = $this->periods();
        $tt = DB::select('SELECT t.id tt_id, t.weekday, t.period, cs.id class_subject_id, s.id subject_id, s.name subject, s.code subject_code, s.color, th.id teacher_id, th.full_name teacher, th.phone teacher_phone
            FROM sm_timetable t JOIN sm_class_subjects cs ON cs.id = t.class_subject_id JOIN sm_subjects s ON s.id = cs.subject_id LEFT JOIN sm_teachers th ON th.id = cs.teacher_id
            WHERE t.class_id = ? ORDER BY t.weekday, t.period', [$me->class_id]);
        $byWd = []; foreach ($tt as $r) $byWd[(int) $r->weekday][] = $r;
        $logs = []; foreach (DB::table('sm_lesson_logs')->where('class_id', $me->class_id)->whereBetween('lesson_date', [$from, $to])->get() as $l) $logs[$l->lesson_date . '|' . $l->period] = $l;
        $att = []; foreach (DB::table('sm_att_lessons')->where('student_id', $me->id)->whereBetween('att_date', [$from, $to])->get() as $a) $att[$a->att_date . '|' . $a->period] = $a;
        $leaves = DB::table('sm_att_leaves')->where('student_id', $me->id)->whereIn('status', ['pending', 'approved'])->where('from_date', '<=', $to)->where('to_date', '>=', $from)->get();
        $notes = []; foreach (DB::table('sl_notes')->where('student_id', $me->id)->whereBetween('note_date', [$from, $to])->whereNotNull('period')->get(['note_date', 'period']) as $n) { $k = $n->note_date . '|' . $n->period; $notes[$k] = ($notes[$k] ?? 0) + 1; }
        $done = DB::table('sl_hw_done')->where('student_id', $me->id)->pluck('lesson_log_id')->flip()->all();
        $now = Carbon::now(); $out = [];
        for ($d = $from; $d <= $to; $d = $this->addDays($d, 1)) {
            foreach ($byWd[$this->wd($d)] ?? [] as $r) {
                $p = (int) $r->period; [$st, $en] = $per[$p] ?? ['', ''];
                $k = $d . '|' . $p; $l = $logs[$k] ?? null; $a = $att[$k] ?? null; $lv = null;
                foreach ($leaves as $x) if ($x->from_date <= $d && $x->to_date >= $d) { $lv = $x->status; break; }
                $state = 'upcoming';
                if ($st && $en) { $s = Carbon::parse("$d $st"); $e = Carbon::parse("$d $en"); $state = $now->gt($e) ? 'done' : ($now->gte($s) ? 'now' : 'upcoming'); }
                $out[] = ['date' => $d, 'weekday' => (int) $r->weekday, 'period' => $p, 'start' => $st, 'end' => $en, 'state' => $state,
                    'class_subject_id' => (int) $r->class_subject_id, 'subject_id' => (int) $r->subject_id, 'subject' => $r->subject, 'subject_code' => $r->subject_code, 'color' => $this->color($r->color, (int) $r->subject_id),
                    'teacher_id' => $r->teacher_id ? (int) $r->teacher_id : null, 'teacher' => $r->teacher, 'room' => $me->class->room ?? null,
                    'lesson' => $l ? ['id' => (int) $l->id, 'no' => $l->lesson_no, 'title' => $l->title, 'homework' => $l->homework, 'hw_done' => isset($done[$l->id]), 'status' => $l->status] : null,
                    'att' => $a ? ['status' => $a->status, 'note' => $a->note] : null, 'leave' => $lv, 'notes' => $notes[$k] ?? 0];
            }
        }
        usort($out, fn ($x, $y) => [$x['date'], $x['period']] <=> [$y['date'], $y['period']]);
        return $out;
    }

    private function exams(object $me, ?string $from = null, ?string $to = null): array
    {
        if (!$me->class) return [];
        $q = DB::table('sm_exam_schedules as es')->join('sm_exam_periods as ep', 'ep.id', '=', 'es.exam_period_id')->leftJoin('sm_subjects as s', 's.id', '=', 'es.subject_id')
            ->where('ep.school_year_id', $me->year->id ?? 0)->where('es.grade', $me->class->grade);
        if ($from) $q->where('es.exam_date', '>=', $from); if ($to) $q->where('es.exam_date', '<=', $to);
        $t = $this->todayStr();
        return $q->orderBy('es.exam_date')->orderBy('es.start_time')->get(['es.id', 'es.exam_date', 'es.start_time', 'es.duration_minutes', 'es.exam_format', 'ep.name as period_name', 'ep.code as period_code', 's.id as subject_id', 's.name as subject', 's.color'])
            ->map(fn ($e) => ['id' => (int) $e->id, 'date' => $e->exam_date, 'start' => substr((string) $e->start_time, 0, 5), 'minutes' => (int) $e->duration_minutes, 'format' => $e->exam_format, 'period' => $e->period_name, 'code' => $e->period_code,
                'subject' => $e->subject, 'color' => $this->color($e->color, (int) $e->subject_id), 'days_left' => (int) round(Carbon::parse($t)->diffInDays(Carbon::parse($e->exam_date), false))])->all();
    }

    /* ------------------------------------------------------------ meta */
    public function meta(Request $r)
    {
        $m = $this->me($r); $c = $m->class;
        $subjects = $m->class_id ? DB::select('SELECT cs.id class_subject_id, s.id, s.name, s.code, s.color FROM sm_class_subjects cs JOIN sm_subjects s ON s.id = cs.subject_id WHERE cs.class_id = ? ORDER BY s.sort_order, s.name', [$m->class_id]) : [];
        $pf = DB::table('sl_prefs')->where('student_id', $m->id)->first();
        return response()->json([
            'student' => ['id' => $m->id, 'code' => $m->code, 'name' => $m->name, 'gender' => $m->gender],
            'class' => $c ? ['id' => (int) $c->id, 'name' => $c->name, 'grade' => (int) $c->grade, 'room' => $c->room, 'homeroom' => $c->hr_name, 'homeroom_phone' => $c->hr_phone, 'homeroom_email' => $c->hr_email] : null,
            'year' => ['id' => (int) ($m->year->id ?? 0), 'label' => $m->year->label ?? '', 'start' => $m->year->start_date ?? null, 'end' => $m->year->end_date ?? null],
            'periods' => collect($this->periods())->map(fn ($v, $k) => ['no' => $k, 'start' => $v[0], 'end' => $v[1]])->values(),
            'subjects' => collect($subjects)->map(fn ($s) => ['id' => (int) $s->id, 'class_subject_id' => (int) $s->class_subject_id, 'name' => $s->name, 'code' => $s->code, 'color' => $this->color($s->color, (int) $s->id)])->values(),
            'prefs' => $this->prefsOut($pf), 'today' => $this->todayStr(), 'now' => Carbon::now()->toIso8601String(), 'wd_labels' => self::WD,
        ]);
    }
    private function prefsOut($p): array
    {
        return ['default_view' => $p->default_view ?? 'today', 'show_sat' => (bool) ($p->show_sat ?? 1), 'compact' => (bool) ($p->compact ?? 0), 'show_room' => (bool) ($p->show_room ?? 1), 'show_teacher' => (bool) ($p->show_teacher ?? 1), 'remind_min' => (int) ($p->remind_min ?? 15)];
    }

    /* ------------------------------------------------------------ hôm nay */
    public function today(Request $r)
    {
        $m = $this->me($r); $t = $this->todayStr(); $mon = $this->monday($t); $sun = $this->addDays($mon, 6);
        $wk = $this->slots($m, $mon, $sun); $day = array_values(array_filter($wk, fn ($s) => $s['date'] === $t));
        $now = Carbon::now(); $cur = null; $next = null;
        foreach ($day as $s) { if ($s['state'] === 'now') $cur = $s; elseif ($s['state'] === 'upcoming' && !$next) $next = $s; }
        $nextAny = $next;
        if (!$nextAny) { for ($i = 1; $i <= 7 && !$nextAny; $i++) { $d = $this->addDays($t, $i); $x = $this->slots($m, $d, $d); if ($x) $nextAny = $x[0]; } }
        $count = null;
        if ($cur) $count = ['kind' => 'end', 'sec' => (int) max(0, -1 * Carbon::parse("{$cur['date']} {$cur['end']}")->diffInSeconds($now, false))];
        elseif ($nextAny) $count = ['kind' => 'start', 'sec' => (int) max(0, -1 * Carbon::parse("{$nextAny['date']} {$nextAny['start']}")->diffInSeconds($now, false))];
        $st = ['periods_week' => count($wk), 'periods_done' => count(array_filter($wk, fn ($s) => $s['state'] === 'done')), 'periods_today' => count($day),
            'absent' => count(array_filter($wk, fn ($s) => in_array($s['att']['status'] ?? '', ['unexcused', 'excused'], true))), 'late' => count(array_filter($wk, fn ($s) => ($s['att']['status'] ?? '') === 'late'))];
        $exams = $this->exams($m, $t, $this->addDays($t, 21));
        $hw = $this->homeworkList($m, 14, true);
        $notes = DB::table('sl_notes')->where('student_id', $m->id)->where('done', 0)->where(function ($q) use ($t) { $q->where('note_date', $t)->orWhere('pinned', 1)->orWhereDate('remind_at', $t); })->orderByDesc('pinned')->orderBy('remind_at')->limit(8)->get();
        $alerts = [];
        foreach ($exams as $e) if ($e['days_left'] <= 3) $alerts[] = ['key' => 'exam' . $e['id'], 'level' => $e['days_left'] <= 1 ? 'danger' : 'warn', 'title' => 'Sắp kiểm tra ' . $e['subject'], 'text' => ($e['days_left'] === 0 ? 'Hôm nay' : ($e['days_left'] === 1 ? 'Ngày mai' : "Còn {$e['days_left']} ngày")) . " · {$e['start']} · {$e['period']}", 'tab' => 'thi'];
        if ($hw) $alerts[] = ['key' => 'hw', 'level' => 'info', 'title' => count($hw) . ' bài tập về nhà chưa làm', 'text' => 'Mới nhất: ' . $hw[0]['subject'] . ' – ' . mb_substr((string) $hw[0]['homework'], 0, 60), 'tab' => 'baitap'];
        if (DB::table('sm_att_lessons')->where('student_id', $m->id)->where('status', 'unexcused')->whereBetween('att_date', [$mon, $sun])->exists()) $alerts[] = ['key' => 'abs', 'level' => 'warn', 'title' => 'Có tiết vắng không phép tuần này', 'text' => 'Nếu có lý do chính đáng hãy gửi đơn xin nghỉ.', 'tab' => 'chuyencan'];
        foreach (DB::table('sm_att_leaves')->where('student_id', $m->id)->whereIn('status', ['approved', 'rejected'])->where('reviewed_at', '>=', Carbon::now()->subDays(3))->get() as $lv)
            $alerts[] = ['key' => 'lv' . $lv->id, 'level' => $lv->status === 'approved' ? 'ok' : 'danger', 'title' => 'Đơn xin nghỉ ' . ($lv->status === 'approved' ? 'đã được duyệt' : 'bị từ chối'), 'text' => $this->fmt($lv->from_date) . ' – ' . $this->fmt($lv->to_date) . ($lv->reviewer_note ? ' · ' . $lv->reviewer_note : ''), 'tab' => 'chuyencan'];
        foreach (DB::table('sl_reports')->where('student_id', $m->id)->where('status', '!=', 'open')->where('updated_at', '>=', Carbon::now()->subDays(3))->get() as $rp)
            $alerts[] = ['key' => 'rp' . $rp->id, 'level' => $rp->status === 'done' ? 'ok' : 'info', 'title' => 'Giáo vụ đã phản hồi báo sai lịch', 'text' => $rp->reply ?: ($rp->status === 'done' ? 'Đã xử lý.' : 'Không chấp nhận.'), 'tab' => 'baosai'];
        if (!$wk) $alerts[] = ['key' => 'empty', 'level' => 'info', 'title' => 'Lớp chưa có thời khóa biểu', 'text' => 'Liên hệ Giáo vụ để được xếp lịch học.', 'tab' => 'baosai'];
        return response()->json(['date' => $t, 'now' => $now->toIso8601String(), 'timeline' => $day, 'current' => $cur, 'next' => $nextAny, 'countdown' => $count, 'stats' => $st, 'exams' => array_slice($exams, 0, 5), 'homework' => array_slice($hw, 0, 6),
            'notes' => $notes, 'alerts' => $alerts, 'week' => ['from' => $mon, 'to' => $sun, 'slots' => $wk]]);
    }
    private function fmt(?string $d): string { return $d ? Carbon::parse($d)->format('d/m') : ''; }

    /* ------------------------------------------------------------ tuần / tháng / ngày */
    public function week(Request $r)
    {
        $m = $this->me($r); $d = $this->date($r); $mon = $this->monday($d); $sun = $this->addDays($mon, 6);
        $slots = $this->slots($m, $mon, $sun); $days = [];
        for ($i = 0; $i < 7; $i++) { $x = $this->addDays($mon, $i); $days[] = ['date' => $x, 'weekday' => $i + 2, 'label' => self::WD[$i + 2], 'is_today' => $x === $this->todayStr()]; }
        $exams = $this->exams($m, $mon, $sun);
        $maxP = 0; foreach ($slots as $s) $maxP = max($maxP, $s['period']);
        return response()->json(['from' => $mon, 'to' => $sun, 'days' => $days, 'slots' => $slots, 'exams' => $exams, 'max_period' => $maxP ?: 5, 'has_sun' => (bool) array_filter($slots, fn ($s) => $s['weekday'] === 8)]);
    }

    public function month(Request $r)
    {
        $m = $this->me($r); $ym = (string) $r->query('ym', date('Y-m')); if (!preg_match('/^\d{4}-\d{2}$/', $ym)) $ym = date('Y-m');
        $from = "$ym-01"; $to = date('Y-m-t', strtotime($from)); $slots = $this->slots($m, $from, $to); $days = [];
        foreach ($slots as $s) {
            $x = &$days[$s['date']]; $x = $x ?? ['date' => $s['date'], 'lessons' => 0, 'absent' => 0, 'late' => 0, 'leave' => 0, 'notes' => 0, 'exam' => 0];
            $x['lessons']++; if (in_array($s['att']['status'] ?? '', ['unexcused', 'excused'], true)) $x['absent']++; if (($s['att']['status'] ?? '') === 'late') $x['late']++; if ($s['leave']) $x['leave']++; $x['notes'] += $s['notes']; unset($x);
        }
        foreach ($this->exams($m, $from, $to) as $e) { $x = &$days[$e['date']]; $x = $x ?? ['date' => $e['date'], 'lessons' => 0, 'absent' => 0, 'late' => 0, 'leave' => 0, 'notes' => 0, 'exam' => 0]; $x['exam']++; unset($x); }
        foreach (DB::table('sl_notes')->where('student_id', $m->id)->whereBetween('note_date', [$from, $to])->whereNull('period')->get(['note_date']) as $n) { $x = &$days[$n->note_date]; $x = $x ?? ['date' => $n->note_date, 'lessons' => 0, 'absent' => 0, 'late' => 0, 'leave' => 0, 'notes' => 0, 'exam' => 0]; $x['notes']++; unset($x); }
        return response()->json(['ym' => $ym, 'from' => $from, 'to' => $to, 'days' => array_values($days), 'total_lessons' => count($slots)]);
    }

    public function day(Request $r)
    {
        $m = $this->me($r); $d = $this->date($r);
        return response()->json(['date' => $d, 'weekday' => $this->wd($d), 'label' => self::WD[$this->wd($d)] ?? '', 'slots' => $this->slots($m, $d, $d), 'exams' => $this->exams($m, $d, $d),
            'notes' => DB::table('sl_notes')->where('student_id', $m->id)->where('note_date', $d)->whereNull('period')->orderByDesc('pinned')->get()]);
    }

    /* ------------------------------------------------------------ chi tiết một tiết */
    public function lesson(Request $r)
    {
        $m = $this->me($r); $d = $this->date($r); $p = (int) $r->query('period', 0);
        $slot = collect($this->slots($m, $d, $d))->firstWhere('period', $p);
        abort_unless($slot, 404, 'Không có tiết học này trong thời khóa biểu.');
        $log = DB::table('sm_lesson_logs')->where('class_id', $m->class_id)->where('lesson_date', $d)->where('period', $p)->first();
        $recent = DB::table('sm_lesson_logs')->where('class_id', $m->class_id)->where('subject_name', $slot['subject'])->where('lesson_date', '<', $d)->orderByDesc('lesson_date')->limit(5)
            ->get(['id', 'lesson_date', 'period', 'lesson_no', 'title', 'homework'])->map(fn ($l) => ['id' => (int) $l->id, 'date' => $l->lesson_date, 'period' => (int) $l->period, 'no' => $l->lesson_no, 'title' => $l->title, 'homework' => $l->homework])->all();
        $nextDate = null; $wd = $slot['weekday'];
        for ($i = 1; $i <= 14 && !$nextDate; $i++) { $x = $this->addDays($d, $i); if ($this->wd($x) !== $wd) continue; $nextDate = $x; }
        $notes = DB::table('sl_notes')->where('student_id', $m->id)->where('note_date', $d)->where('period', $p)->orderByDesc('id')->get();
        $total = DB::table('sm_enrollments')->where('class_id', $m->class_id)->where('school_year_id', $m->year->id ?? 0)->count();
        $teacher = $slot['teacher_id'] ? DB::table('sm_teachers')->where('id', $slot['teacher_id'])->first(['id', 'full_name', 'phone', 'email', 'degree']) : null;
        return response()->json(['slot' => $slot, 'log' => $log ? ['id' => (int) $log->id, 'no' => $log->lesson_no, 'title' => $log->title, 'content' => $log->content, 'equipment' => $log->equipment, 'homework' => $log->homework, 'rating' => $log->rating, 'remark' => $log->remark, 'status' => $log->status] : null,
            'recent' => $recent, 'next_date' => $nextDate, 'notes' => $notes, 'class_size' => $total, 'teacher' => $teacher, 'class_name' => $m->class->name ?? '']);
    }

    public function classmates(Request $r)
    {
        $m = $this->me($r); $q = trim((string) $r->query('q', ''));
        $y = $m->year->id ?? 0;
        $rows = DB::select('SELECT s.id, s.code, s.full_name, s.gender, s.birth_date FROM sm_enrollments e JOIN sm_students s ON s.id = e.student_id WHERE e.class_id = ? AND e.school_year_id = ? ORDER BY s.full_name', [$m->class_id, $y]);
        $off = DB::table('sm_class_officers')->where('class_id', $m->class_id)->where('school_year_id', $y)->pluck('role', 'student_id')->all();
        $grp = DB::select('SELECT gm.student_id, g.number FROM sm_class_group_members gm JOIN sm_class_groups g ON g.id = gm.group_id WHERE g.class_id = ?', [$m->class_id]); $gmap = []; foreach ($grp as $g) $gmap[$g->student_id] = (int) $g->number;
        $roles = ['monitor' => 'Lớp trưởng', 'deputy_study' => 'Lớp phó học tập', 'deputy_labor' => 'Lớp phó lao động', 'deputy_culture' => 'Lớp phó văn thể', 'secretary' => 'Bí thư chi đoàn', 'treasurer' => 'Thủ quỹ'];
        $i = 0; $out = [];
        foreach ($rows as $s) {
            if ($q !== '' && mb_stripos($s->full_name . ' ' . $s->code, $q) === false) continue;
            $out[] = ['stt' => ++$i, 'id' => (int) $s->id, 'code' => $s->code, 'name' => $s->full_name, 'gender' => $s->gender, 'birth_date' => $s->birth_date, 'role' => isset($off[$s->id]) ? ($roles[$off[$s->id]] ?? $off[$s->id]) : null, 'group_no' => $gmap[$s->id] ?? null, 'is_me' => (int) $s->id === $m->id];
        }
        return response()->json(['class' => $m->class->name ?? '', 'total' => count($rows), 'data' => $out]);
    }

    /* ------------------------------------------------------------ môn học */
    public function subjects(Request $r)
    {
        $m = $this->me($r); $y = $m->year->id ?? 0; $t = $this->todayStr();
        $rows = DB::select('SELECT cs.id, s.id subject_id, s.name, s.code, s.color, s.periods_per_week, th.full_name teacher, th.phone, th.email,
              (SELECT COUNT(*) FROM sm_timetable t WHERE t.class_subject_id = cs.id) slots FROM sm_class_subjects cs JOIN sm_subjects s ON s.id = cs.subject_id LEFT JOIN sm_teachers th ON th.id = cs.teacher_id
              WHERE cs.class_id = ? ORDER BY s.sort_order, s.name', [$m->class_id]);
        $avg = DB::table('sm_grades')->where('student_id', $m->id)->where('school_year_id', $y)->whereNotNull('tbm')->groupBy('subject_id')->selectRaw('subject_id, AVG(tbm) a')->pluck('a', 'subject_id')->all();
        $att = DB::table('sm_att_lessons')->where('student_id', $m->id)->where('school_year_id', $y)->groupBy('class_subject_id')->selectRaw("class_subject_id, COUNT(*) n, SUM(status IN ('present','late')) ok")->get()->keyBy('class_subject_id');
        $out = [];
        foreach ($rows as $s) {
            $next = null; $wds = DB::table('sm_timetable')->where('class_subject_id', $s->id)->orderBy('weekday')->orderBy('period')->get(['weekday', 'period']);
            for ($i = 0; $i <= 14 && !$next && $wds->count(); $i++) { $d = $this->addDays($t, $i); foreach ($wds as $w) if ((int) $w->weekday === $this->wd($d)) { $next = ['date' => $d, 'period' => (int) $w->period]; break; } }
            $last = DB::table('sm_lesson_logs')->where('class_id', $m->class_id)->where('subject_name', $s->name)->orderByDesc('lesson_date')->first(['lesson_date', 'title', 'homework']);
            $a = $att[$s->id] ?? null;
            $out[] = ['id' => (int) $s->id, 'subject_id' => (int) $s->subject_id, 'name' => $s->name, 'code' => $s->code, 'color' => $this->color($s->color, (int) $s->subject_id), 'teacher' => $s->teacher, 'phone' => $s->phone, 'email' => $s->email, 'slots' => (int) $s->slots,
                'avg' => isset($avg[$s->subject_id]) ? round((float) $avg[$s->subject_id], 2) : null, 'att_rate' => $a && $a->n ? round(100 * $a->ok / $a->n, 1) : null, 'att_n' => $a->n ?? 0, 'next' => $next, 'last' => $last ? ['date' => $last->lesson_date, 'title' => $last->title, 'homework' => $last->homework] : null,
                'days' => $wds->pluck('weekday')->unique()->values()];
        }
        return response()->json(['data' => $out, 'total_slots' => array_sum(array_column($out, 'slots'))]);
    }

    public function exams2(Request $r)
    {
        $m = $this->me($r); $all = $this->exams($m);
        return response()->json(['upcoming' => array_values(array_filter($all, fn ($e) => $e['days_left'] >= 0)), 'past' => array_reverse(array_values(array_filter($all, fn ($e) => $e['days_left'] < 0)))]);
    }

    /* ------------------------------------------------------------ chuyên cần & đơn nghỉ */
    public function attendance(Request $r)
    {
        $m = $this->me($r); $y = $m->year->id ?? 0; $from = $this->date($r, 'from'); if (!$r->query('from')) $from = $m->year->start_date ?? $from; $to = $r->query('to') ? $this->date($r, 'to') : $this->todayStr();
        $rows = DB::select('SELECT a.att_date, a.period, a.status, a.note, s.name subject, s.color, s.id sid FROM sm_att_lessons a LEFT JOIN sm_class_subjects cs ON cs.id = a.class_subject_id LEFT JOIN sm_subjects s ON s.id = cs.subject_id
            WHERE a.student_id = ? AND a.att_date BETWEEN ? AND ? ORDER BY a.att_date DESC, a.period', [$m->id, $from, $to]);
        $cnt = ['present' => 0, 'late' => 0, 'excused' => 0, 'unexcused' => 0]; $bySubj = []; $byWd = [];
        foreach ($rows as $a) {
            $cnt[$a->status] = ($cnt[$a->status] ?? 0) + 1; $k = $a->subject ?: 'Khác';
            $b = &$bySubj[$k]; $b = $b ?? ['subject' => $k, 'color' => $this->color($a->color, (int) $a->sid), 'n' => 0, 'ok' => 0, 'absent' => 0]; $b['n']++; if (in_array($a->status, ['present', 'late'], true)) $b['ok']++; else $b['absent']++; unset($b);
            $w = $this->wd($a->att_date); $x = &$byWd[$w]; $x = $x ?? ['weekday' => $w, 'label' => self::WD[$w] ?? '', 'n' => 0, 'absent' => 0]; $x['n']++; if (!in_array($a->status, ['present', 'late'], true)) $x['absent']++; unset($x);
        }
        $n = count($rows); $abs = $cnt['excused'] + $cnt['unexcused'];
        $day = DB::table('sm_ca_records')->where('student_id', $m->id)->where('school_year_id', $y)->whereNotIn('status', ['present', 'late'])->count();
        ksort($byWd);
        return response()->json(['from' => $from, 'to' => $to, 'total' => $n, 'counts' => $cnt, 'rate' => $n ? round(100 * ($n - $abs) / $n, 1) : null, 'absent_days' => $day,
            'by_subject' => array_values($bySubj), 'by_weekday' => array_values($byWd), 'recent_absent' => collect($rows)->filter(fn ($a) => !in_array($a->status, ['present', 'late'], true))->take(30)->map(fn ($a) => ['date' => $a->att_date, 'period' => (int) $a->period, 'status' => $a->status, 'subject' => $a->subject, 'note' => $a->note])->values(),
            'leaves' => $this->leavesOut($m)]);
    }
    private function leavesOut(object $m)
    {
        return DB::table('sm_att_leaves')->where('student_id', $m->id)->orderByDesc('id')->limit(50)->get()->map(fn ($l) => ['id' => (int) $l->id, 'type' => $l->leave_type, 'from' => $l->from_date, 'to' => $l->to_date, 'reason' => $l->reason, 'status' => $l->status, 'note' => $l->reviewer_note, 'created_at' => $l->created_at])->all();
    }
    public function leaves(Request $r) { return response()->json(['data' => $this->leavesOut($this->me($r))]); }
    public function leaveStore(Request $r)
    {
        $m = $this->me($r);
        $d = $r->validate(['leave_type' => 'required|in:sick,family,other', 'from_date' => 'required|date', 'to_date' => 'required|date|after_or_equal:from_date', 'reason' => 'required|string|min:5|max:500'], ['reason.min' => 'Lý do cần ít nhất 5 ký tự.', 'to_date.after_or_equal' => 'Ngày kết thúc phải sau hoặc bằng ngày bắt đầu.']);
        abort_if($d['from_date'] < $this->addDays($this->todayStr(), -3), 422, 'Chỉ xin nghỉ cho ngày hôm nay trở đi (hoặc bù trong vòng 3 ngày trước).');
        abort_if(Carbon::parse($d['from_date'])->diffInDays(Carbon::parse($d['to_date'])) > 30, 422, 'Đơn nghỉ không quá 31 ngày.');
        abort_if(DB::table('sm_att_leaves')->where('student_id', $m->id)->whereIn('status', ['pending', 'approved'])->where('from_date', '<=', $d['to_date'])->where('to_date', '>=', $d['from_date'])->exists(), 409, 'Đã có đơn nghỉ trùng khoảng ngày này.');
        $id = DB::table('sm_att_leaves')->insertGetId(['student_id' => $m->id, 'leave_type' => $d['leave_type'], 'from_date' => $d['from_date'], 'to_date' => $d['to_date'], 'reason' => trim($d['reason']), 'status' => 'pending', 'created_at' => now(), 'updated_at' => now()]);
        return response()->json(['id' => $id, 'message' => 'Đã gửi đơn xin nghỉ. Giáo viên chủ nhiệm sẽ xem xét.'], 201);
    }
    public function leaveCancel(Request $r, $id)
    {
        $m = $this->me($r); $l = DB::table('sm_att_leaves')->where('id', $id)->where('student_id', $m->id)->first(); abort_unless($l, 404, 'Không tìm thấy đơn.');
        abort_unless($l->status === 'pending', 409, 'Chỉ hủy được đơn đang chờ duyệt.');
        DB::table('sm_att_leaves')->where('id', $id)->update(['status' => 'cancelled', 'updated_at' => now()]);
        return response()->json(['message' => 'Đã hủy đơn xin nghỉ.']);
    }

    /* ------------------------------------------------------------ bài tập về nhà */
    private function homeworkList(object $m, int $days = 14, bool $onlyOpen = false): array
    {
        if (!$m->class_id) return [];
        $from = $this->addDays($this->todayStr(), -$days);
        $done = DB::table('sl_hw_done')->where('student_id', $m->id)->pluck('done_at', 'lesson_log_id')->all();
        $out = [];
        foreach (DB::table('sm_lesson_logs')->where('class_id', $m->class_id)->where('lesson_date', '>=', $from)->where('lesson_date', '<=', $this->todayStr())->whereNotNull('homework')->where('homework', '!=', '')->orderByDesc('lesson_date')->orderByDesc('period')->get() as $l) {
            $d = isset($done[$l->id]); if ($onlyOpen && $d) continue;
            $out[] = ['id' => (int) $l->id, 'date' => $l->lesson_date, 'period' => (int) $l->period, 'subject' => $l->subject_name, 'teacher' => $l->teacher_name, 'title' => $l->title, 'homework' => $l->homework, 'done' => $d, 'done_at' => $done[$l->id] ?? null];
        }
        return $out;
    }
    public function homework(Request $r) { $m = $this->me($r); $l = $this->homeworkList($m, (int) min(60, max(1, (int) $r->query('days', 21)))); return response()->json(['data' => $l, 'open' => count(array_filter($l, fn ($x) => !$x['done']))]); }
    public function homeworkToggle(Request $r, $id)
    {
        $m = $this->me($r); abort_unless(DB::table('sm_lesson_logs')->where('id', $id)->where('class_id', $m->class_id)->exists(), 404, 'Không tìm thấy bài tập.');
        $k = ['student_id' => $m->id, 'lesson_log_id' => $id];
        if (DB::table('sl_hw_done')->where($k)->exists()) { DB::table('sl_hw_done')->where($k)->delete(); return response()->json(['done' => false]); }
        DB::table('sl_hw_done')->insert($k + ['done_at' => now()]); return response()->json(['done' => true]);
    }

    /* ------------------------------------------------------------ ghi chú / nhắc việc */
    public function notes(Request $r)
    {
        $m = $this->me($r); $q = DB::table('sl_notes as n')->leftJoin('sm_class_subjects as cs', 'cs.id', '=', 'n.class_subject_id')->leftJoin('sm_subjects as s', 's.id', '=', 'cs.subject_id')->where('n.student_id', $m->id);
        if ($r->query('from')) $q->where('n.note_date', '>=', $this->date($r, 'from')); if ($r->query('to')) $q->where('n.note_date', '<=', $this->date($r, 'to'));
        if ($r->query('state') === 'open') $q->where('n.done', 0); elseif ($r->query('state') === 'done') $q->where('n.done', 1);
        if ($s = trim((string) $r->query('q', ''))) $q->where(fn ($w) => $w->where('n.title', 'like', "%$s%")->orWhere('n.content', 'like', "%$s%"));
        $rows = $q->orderByDesc('n.pinned')->orderBy('n.done')->orderByRaw('n.note_date IS NULL')->orderBy('n.note_date')->orderByDesc('n.id')->limit(300)->get(['n.*', 's.name as subject']);
        return response()->json(['data' => $rows, 'open' => $rows->where('done', 0)->count()]);
    }
    private function noteData(Request $r): array
    {
        $d = $r->validate(['title' => 'required|string|max:160', 'content' => 'nullable|string|max:2000', 'note_date' => 'nullable|date', 'period' => 'nullable|integer|min:1|max:12', 'class_subject_id' => 'nullable|integer',
            'color' => 'nullable|in:' . implode(',', self::COLORS), 'pinned' => 'nullable|boolean', 'remind_at' => 'nullable|date'], ['title.required' => 'Hãy nhập tiêu đề ghi chú.']);
        return ['title' => trim($d['title']), 'content' => $d['content'] ?? null, 'note_date' => $d['note_date'] ?? null, 'period' => $d['period'] ?? null, 'class_subject_id' => $d['class_subject_id'] ?? null,
            'color' => $d['color'] ?? 'blue', 'pinned' => !empty($d['pinned']) ? 1 : 0, 'remind_at' => $d['remind_at'] ?? null];
    }
    public function noteStore(Request $r)
    {
        $m = $this->me($r); abort_if(DB::table('sl_notes')->where('student_id', $m->id)->count() >= 300, 422, 'Bạn đã có quá nhiều ghi chú (tối đa 300). Hãy xóa bớt.');
        $id = DB::table('sl_notes')->insertGetId($this->noteData($r) + ['student_id' => $m->id, 'done' => 0, 'created_at' => now(), 'updated_at' => now()]);
        return response()->json(['id' => $id, 'message' => 'Đã lưu ghi chú.'], 201);
    }
    public function noteUpdate(Request $r, $id)
    {
        $m = $this->me($r); abort_unless(DB::table('sl_notes')->where('id', $id)->where('student_id', $m->id)->exists(), 404, 'Không tìm thấy ghi chú.');
        DB::table('sl_notes')->where('id', $id)->update($this->noteData($r) + ['updated_at' => now()]); return response()->json(['message' => 'Đã cập nhật ghi chú.']);
    }
    public function noteToggle(Request $r, $id)
    {
        $m = $this->me($r); $n = DB::table('sl_notes')->where('id', $id)->where('student_id', $m->id)->first(); abort_unless($n, 404, 'Không tìm thấy ghi chú.');
        DB::table('sl_notes')->where('id', $id)->update(['done' => $n->done ? 0 : 1, 'updated_at' => now()]); return response()->json(['done' => !$n->done]);
    }
    public function noteDelete(Request $r, $id)
    {
        $m = $this->me($r); abort_unless(DB::table('sl_notes')->where('id', $id)->where('student_id', $m->id)->delete(), 404, 'Không tìm thấy ghi chú.'); return response()->json(['message' => 'Đã xóa ghi chú.']);
    }

    /* ------------------------------------------------------------ tùy chọn, báo sai lịch, xuất lịch */
    public function prefs(Request $r) { $m = $this->me($r); return response()->json($this->prefsOut(DB::table('sl_prefs')->where('student_id', $m->id)->first())); }
    public function prefsSave(Request $r)
    {
        $m = $this->me($r);
        $d = $r->validate(['default_view' => 'required|in:today,week,month,subjects', 'show_sat' => 'boolean', 'compact' => 'boolean', 'show_room' => 'boolean', 'show_teacher' => 'boolean', 'remind_min' => 'integer|in:0,5,10,15,30,60']);
        $row = ['default_view' => $d['default_view'], 'show_sat' => (int) ($d['show_sat'] ?? 1), 'compact' => (int) ($d['compact'] ?? 0), 'show_room' => (int) ($d['show_room'] ?? 1), 'show_teacher' => (int) ($d['show_teacher'] ?? 1), 'remind_min' => (int) ($d['remind_min'] ?? 15), 'updated_at' => now()];
        if (DB::table('sl_prefs')->where('student_id', $m->id)->exists()) DB::table('sl_prefs')->where('student_id', $m->id)->update($row); else DB::table('sl_prefs')->insert($row + ['student_id' => $m->id]);
        return response()->json(['message' => 'Đã lưu tùy chọn hiển thị.']);
    }

    public function reports(Request $r)
    {
        $m = $this->me($r);
        return response()->json(['data' => DB::table('sl_reports')->where('student_id', $m->id)->orderByDesc('id')->limit(50)->get()->map(fn ($x) => ['id' => (int) $x->id, 'weekday' => $x->weekday, 'wd' => self::WD[$x->weekday] ?? null, 'period' => $x->period, 'kind' => $x->kind, 'content' => $x->content, 'status' => $x->status, 'reply' => $x->reply, 'created_at' => $x->created_at, 'updated_at' => $x->updated_at])]);
    }
    public function reportStore(Request $r)
    {
        $m = $this->me($r); abort_unless($m->class_id, 422, 'Bạn chưa được xếp lớp.');
        $d = $r->validate(['kind' => 'required|in:wrong,missing,room,teacher,other', 'content' => 'required|string|min:8|max:500', 'weekday' => 'nullable|integer|between:2,8', 'period' => 'nullable|integer|between:1,12'], ['content.min' => 'Hãy mô tả rõ hơn (ít nhất 8 ký tự).']);
        abort_if(DB::table('sl_reports')->where('student_id', $m->id)->where('status', 'open')->count() >= 10, 429, 'Bạn đang có quá nhiều báo cáo chưa xử lý.');
        $id = DB::table('sl_reports')->insertGetId(['student_id' => $m->id, 'class_id' => $m->class_id, 'weekday' => $d['weekday'] ?? null, 'period' => $d['period'] ?? null, 'kind' => $d['kind'], 'content' => trim($d['content']), 'status' => 'open', 'created_at' => now(), 'updated_at' => now()]);
        return response()->json(['id' => $id, 'message' => 'Đã gửi báo cáo tới Giáo vụ.'], 201);
    }

    public function export(Request $r)
    {
        $m = $this->me($r); $from = $this->date($r, 'from'); $to = $r->query('to') ? $this->date($r, 'to') : $this->addDays($from, 27);
        abort_if(Carbon::parse($from)->diffInDays(Carbon::parse($to)) > 120, 422, 'Chỉ xuất tối đa 120 ngày.');
        return response()->json(['class' => $m->class->name ?? '', 'student' => $m->name, 'slots' => $this->slots($m, $from, $to)]);
    }
}
