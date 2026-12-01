<?php

namespace Modules\TeacherReport\Services;

use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;

/**
 * Tính số liệu báo cáo chuyên môn của MỘT giáo viên từ dữ liệu thật:
 * sm_class_subjects (phân công) · sm_grades · sm_att_lessons · sm_homework(+_submissions) · sm_lesson_plans.
 */
class TrService
{
    public const REVIEW_ROLES = ['super_admin', 'principal', 'vice_principal', 'academic', 'department_head'];

    public static function ok($data, int $code = 200)
    {
        return response()->json(['success' => true, 'data' => $data], $code);
    }

    public static function fail(string $msg, int $code = 422)
    {
        return response()->json(['success' => false, 'message' => $msg], $code);
    }

    /* ---------------- Ngữ cảnh ---------------- */
    public static function year(Request $r): int
    {
        if ($r->filled('year')) return (int) $r->query('year');
        return (int) (DB::table('sm_school_years')->where('is_current', 1)->value('id')
            ?? DB::table('sm_school_years')->orderByDesc('id')->value('id') ?? 0);
    }

    public static function semester(Request $r, int $year): int
    {
        if ($r->filled('semester')) return in_array((int) $r->query('semester'), [1, 2]) ? (int) $r->query('semester') : 1;
        $c = DB::table('sm_semesters')->where('school_year_id', $year)->where('is_current', 1)->value('code');
        return $c ? (int) $c : 1;
    }

    public static function actor(Request $r): Actor
    {
        return $r->attributes->get('tr_actor');
    }

    public static function isReviewer($u): bool
    {
        return $u && $u->hasAnyRole(self::REVIEW_ROLES);
    }

    public static function myTeacherId($u): ?int
    {
        return $u->teacher_id ?: null;
    }

    /** Tổ trưởng chỉ xem GV cùng bộ môn chính; BGH/giáo vụ/super_admin xem tất cả. */
    public static function canView($u, int $tid): bool
    {
        $mine = self::myTeacherId($u);
        if ($mine === $tid) return true;
        if ($u->hasAnyRole(['super_admin', 'principal', 'vice_principal', 'academic'])) return true;
        if ($u->hasRole('department_head') && $mine) {
            $a = DB::table('sm_teachers')->where('id', $mine)->value('main_subject_id');
            $b = DB::table('sm_teachers')->where('id', $tid)->value('main_subject_id');
            return $a && $a === $b;
        }
        return false;
    }

    /** Giáo viên được xem: ?teacher_id (nếu có quyền) hoặc chính mình. */
    public static function teacherId(Request $r): ?int
    {
        $u = self::actor($r);
        $want = $r->filled('teacher_id') ? (int) $r->query('teacher_id') : null;
        if ($want && $want !== self::myTeacherId($u) && ! self::canView($u, $want)) return null;
        return $want ?: self::myTeacherId($u);
    }

    public static function teachersFor($u)
    {
        $q = DB::table('sm_teachers as t')->leftJoin('sm_subjects as s', 's.id', '=', 't.main_subject_id')->select('t.id', 't.code', 't.full_name as name', 's.name as subject', 't.main_subject_id');
        if (! $u->hasAnyRole(['super_admin', 'principal', 'vice_principal', 'academic']) && $u->hasRole('department_head')) {
            $mine = self::myTeacherId($u);
            $sub = $mine ? DB::table('sm_teachers')->where('id', $mine)->value('main_subject_id') : null;
            if ($sub) $q->where('t.main_subject_id', $sub);
        }
        return $q->orderBy('t.full_name')->get();
    }

    /* ---------------- Phân công ---------------- */
    public static function scope(int $tid, int $year, ?int $csId = null)
    {
        $q = DB::table('sm_class_subjects as cs')
            ->join('sm_classes as c', 'c.id', '=', 'cs.class_id')
            ->join('sm_subjects as s', 's.id', '=', 'cs.subject_id')
            ->where('cs.teacher_id', $tid)->where('c.school_year_id', $year)
            ->select('cs.id as cs_id', 'cs.class_id', 'cs.subject_id', 'c.name as class_name', 'c.grade', 's.name as subject_name', 's.kind', 's.periods_per_week')
            ->orderBy('c.grade')->orderBy('c.name');
        if ($csId) $q->where('cs.id', $csId);
        return $q->get();
    }

    public static function semRange(int $year, int $sem): array
    {
        $r = DB::table('sm_semesters')->where('school_year_id', $year)->where('code', $sem)->first(['start_date', 'end_date']);
        return [$r->start_date ?? null, $r->end_date ?? null];
    }

    /* ---------------- Số liệu chính ---------------- */
    public static function classRows(int $tid, int $year, int $sem): array
    {
        $cs = self::scope($tid, $year);
        if ($cs->isEmpty()) return [];
        $csIds = $cs->pluck('cs_id')->all();
        $classIds = $cs->pluck('class_id')->unique()->all();
        $subIds = $cs->pluck('subject_id')->unique()->all();

        $size = DB::table('sm_enrollments')->where('school_year_id', $year)->whereIn('class_id', $classIds)
            ->selectRaw('class_id, COUNT(*) n')->groupBy('class_id')->pluck('n', 'class_id');

        $g = DB::table('sm_grades')->where('school_year_id', $year)->where('semester', $sem)
            ->whereIn('class_id', $classIds)->whereIn('subject_id', $subIds)
            ->selectRaw('class_id, subject_id, COUNT(*) n, COUNT(tbm) nt, AVG(tbm) av,
                SUM(tbm>=8) gioi, SUM(tbm>=6.5 AND tbm<8) kha, SUM(tbm>=5 AND tbm<6.5) tb, SUM(tbm>=3.5 AND tbm<5) yeu, SUM(tbm<3.5) kem,
                COUNT(tx1) c1, COUNT(tx2) c2, COUNT(gk) cg, COUNT(ck) cc, MAX(updated_at) last_upd')
            ->groupBy('class_id', 'subject_id')->get()->keyBy(fn ($r) => $r->class_id . '-' . $r->subject_id);

        $bench = DB::table('sm_grades')->where('school_year_id', $year)->where('semester', $sem)->whereIn('subject_id', $subIds)
            ->selectRaw('subject_id, AVG(tbm) av')->groupBy('subject_id')->pluck('av', 'subject_id');

        $att = DB::table('sm_att_lessons')->where('school_year_id', $year)->where('semester', $sem)->whereIn('class_subject_id', $csIds)
            ->selectRaw("class_subject_id cs, COUNT(*) total, SUM(status='present') pr, SUM(status='late') la, SUM(status='excused') ex, SUM(status='unexcused') un, COUNT(DISTINCT att_date, period) lessons")
            ->groupBy('class_subject_id')->get()->keyBy('cs');

        [$from, $to] = self::semRange($year, $sem);
        $hq = DB::table('sm_homework as h')->leftJoin('sm_homework_submissions as s', 's.homework_id', '=', 'h.id')
            ->whereIn('h.class_subject_id', $csIds)->where('h.status', '!=', 'draft');
        if ($from) $hq->whereDate('h.due_at', '>=', $from);
        if ($to) $hq->whereDate('h.due_at', '<=', $to);
        $hw = $hq->selectRaw("h.class_subject_id cs, COUNT(DISTINCT h.id) hw, COUNT(DISTINCT CONCAT(s.homework_id,'-',s.student_id)) subs,
                SUM(s.is_late) late, SUM(s.id IS NOT NULL AND s.score IS NULL) pending, SUM(s.score IS NOT NULL) graded, AVG(s.score) av")
            ->groupBy('h.class_subject_id')->get()->keyBy('cs');

        $out = [];
        foreach ($cs as $c) {
            $n = (int) ($size[$c->class_id] ?? 0);
            $r = $g[$c->class_id . '-' . $c->subject_id] ?? null;
            $a = $att[$c->cs_id] ?? null;
            $h = $hw[$c->cs_id] ?? null;
            $nt = (int) ($r->nt ?? 0);
            $fillBase = max(1, $n * 4);
            $fill = $r ? round((($r->c1 + $r->c2 + $r->cg + $r->cc) / $fillBase) * 100, 1) : 0;
            $total = (int) ($a->total ?? 0);
            $hwN = (int) ($h->hw ?? 0);
            $expected = $hwN * $n;
            $out[] = [
                'cs_id' => (int) $c->cs_id, 'class_id' => (int) $c->class_id, 'class' => $c->class_name, 'grade' => (int) $c->grade,
                'subject_id' => (int) $c->subject_id, 'subject' => $c->subject_name, 'kind' => $c->kind, 'periods' => (int) $c->periods_per_week,
                'students' => $n,
                'scored' => $nt,
                'avg' => $nt ? round((float) $r->av, 2) : null,
                'bench' => isset($bench[$c->subject_id]) ? round((float) $bench[$c->subject_id], 2) : null,
                'gioi' => (int) ($r->gioi ?? 0), 'kha' => (int) ($r->kha ?? 0), 'tb' => (int) ($r->tb ?? 0), 'yeu' => (int) ($r->yeu ?? 0), 'kem' => (int) ($r->kem ?? 0),
                'pass_rate' => $nt ? round((($r->gioi + $r->kha + $r->tb) / $nt) * 100, 1) : null,
                'good_rate' => $nt ? round((($r->gioi + $r->kha) / $nt) * 100, 1) : null,
                'fill' => $fill,
                'last_update' => $r->last_upd ?? null,
                'att_total' => $total,
                'att_rate' => $total ? round((($a->pr + $a->la) / $total) * 100, 1) : null,
                'att_late' => (int) ($a->la ?? 0), 'att_excused' => (int) ($a->ex ?? 0), 'att_unexcused' => (int) ($a->un ?? 0),
                'lessons' => (int) ($a->lessons ?? 0),
                'hw' => $hwN,
                'hw_submit_rate' => $expected ? round(min(100, ((int) $h->subs / $expected) * 100), 1) : null,
                'hw_late' => (int) ($h->late ?? 0),
                'hw_pending' => (int) ($h->pending ?? 0),
                'hw_avg' => ($h && $h->av !== null) ? round((float) $h->av, 2) : null,
            ];
        }
        return $out;
    }

    public static function kpi(array $rows, int $tid, int $year): array
    {
        $students = 0; $sumAvg = 0; $nAvg = 0; $pass = 0; $good = 0; $nt = 0; $att = 0; $attTot = 0; $hwN = 0; $subs = 0; $exp = 0; $pend = 0; $periods = 0;
        foreach ($rows as $r) {
            $students += $r['students']; $periods += $r['periods'];
            if ($r['scored']) {
                $nt += $r['scored']; $sumAvg += $r['avg'] * $r['scored'];
                $pass += $r['gioi'] + $r['kha'] + $r['tb']; $good += $r['gioi'] + $r['kha'];
            }
            $att += round(($r['att_rate'] ?? 0) / 100 * $r['att_total']); $attTot += $r['att_total'];
            $hwN += $r['hw']; $pend += $r['hw_pending'];
            if ($r['hw_submit_rate'] !== null) { $exp += $r['hw'] * $r['students']; $subs += $r['hw_submit_rate'] / 100 * $r['hw'] * $r['students']; }
        }
        $plans = DB::table('sm_lesson_plans')->where('teacher_id', $tid)->selectRaw("COUNT(*) total, SUM(status='approved') ok, SUM(status='pending') pend, SUM(status='rejected') rej")->first();
        return [
            'classes' => count($rows),
            'students' => $students,
            'periods' => $periods,
            'avg' => $nt ? round($sumAvg / $nt, 2) : null,
            'pass_rate' => $nt ? round($pass / $nt * 100, 1) : null,
            'good_rate' => $nt ? round($good / $nt * 100, 1) : null,
            'att_rate' => $attTot ? round($att / $attTot * 100, 1) : null,
            'hw_total' => $hwN,
            'hw_submit_rate' => $exp ? round($subs / $exp * 100, 1) : null,
            'hw_pending' => $pend,
            'plans_total' => (int) ($plans->total ?? 0), 'plans_ok' => (int) ($plans->ok ?? 0), 'plans_pending' => (int) ($plans->pend ?? 0), 'plans_rejected' => (int) ($plans->rej ?? 0),
        ];
    }

    /** Cảnh báo tự động — mỗi mục có tab để bấm "Xem". */
    public static function alerts(array $rows, array $k, int $tid): array
    {
        $a = [];
        foreach ($rows as $r) {
            $t = "{$r['subject']} – lớp {$r['class']}";
            if ($r['scored'] && $r['avg'] < 5) $a[] = ['level' => 'bad', 'text' => "$t: điểm TB chỉ {$r['avg']} (dưới 5,0)", 'tab' => 'results', 'cs_id' => $r['cs_id']];
            elseif ($r['scored'] && $r['pass_rate'] < 80) $a[] = ['level' => 'warn', 'text' => "$t: tỷ lệ đạt {$r['pass_rate']}% (dưới 80%)", 'tab' => 'results', 'cs_id' => $r['cs_id']];
            if ($r['students'] && $r['fill'] < 70) $a[] = ['level' => 'warn', 'text' => "$t: mới nhập {$r['fill']}% cột điểm (TX1, TX2, GK, CK)", 'tab' => 'results', 'cs_id' => $r['cs_id']];
            if ($r['att_rate'] !== null && $r['att_rate'] < 90) $a[] = ['level' => 'warn', 'text' => "$t: chuyên cần {$r['att_rate']}% (dưới 90%)", 'tab' => 'attendance', 'cs_id' => $r['cs_id']];
            if ($r['hw_submit_rate'] !== null && $r['hw_submit_rate'] < 60) $a[] = ['level' => 'warn', 'text' => "$t: tỷ lệ nộp bài tập {$r['hw_submit_rate']}%", 'tab' => 'homework', 'cs_id' => $r['cs_id']];
        }
        if ($k['hw_pending'] > 0) $a[] = ['level' => 'info', 'text' => "Có {$k['hw_pending']} bài nộp chưa chấm điểm", 'tab' => 'homework'];
        if ($k['plans_rejected'] > 0) $a[] = ['level' => 'bad', 'text' => "{$k['plans_rejected']} giáo án bị trả lại, cần chỉnh sửa", 'tab' => 'plans'];
        if ($k['plans_pending'] > 0) $a[] = ['level' => 'info', 'text' => "{$k['plans_pending']} giáo án đang chờ duyệt", 'tab' => 'plans'];
        $docs = DB::table('tr_reports')->where('teacher_id', $tid)->selectRaw("SUM(status='returned') ret, SUM(status='draft') dr")->first();
        if (($docs->ret ?? 0) > 0) $a[] = ['level' => 'bad', 'text' => "{$docs->ret} báo cáo bị trả lại, cần chỉnh sửa và nộp lại", 'tab' => 'documents'];
        if (($docs->dr ?? 0) > 0) $a[] = ['level' => 'info', 'text' => "{$docs->dr} báo cáo đang ở dạng nháp, chưa nộp", 'tab' => 'documents'];
        if (! $a) $a[] = ['level' => 'ok', 'text' => 'Không có cảnh báo. Công việc chuyên môn đang ổn định.'];
        $order = ['bad' => 0, 'warn' => 1, 'info' => 2, 'ok' => 3];
        usort($a, fn ($x, $y) => $order[$x['level']] <=> $order[$y['level']]);
        return $a;
    }

    /** Gợi ý nội dung báo cáo từ số liệu thật. */
    public static function suggest(array $rows, array $k, string $period): array
    {
        $fmt = fn ($v, $s = '') => $v === null ? 'chưa có' : str_replace('.', ',', (string) $v) . $s;
        $summary = "Trong $period, tôi giảng dạy {$k['classes']} lớp với {$k['students']} học sinh ({$k['periods']} tiết/tuần). "
            . "Điểm trung bình môn đạt " . $fmt($k['avg']) . ", tỷ lệ đạt " . $fmt($k['pass_rate'], '%') . ", tỷ lệ khá giỏi " . $fmt($k['good_rate'], '%') . ". "
            . "Chuyên cần trung bình " . $fmt($k['att_rate'], '%') . "; đã giao {$k['hw_total']} bài tập, tỷ lệ nộp " . $fmt($k['hw_submit_rate'], '%') . ".";
        $scored = array_values(array_filter($rows, fn ($r) => $r['avg'] !== null));
        usort($scored, fn ($a, $b) => $b['avg'] <=> $a['avg']);
        $ach = $scored ? 'Lớp có kết quả tốt nhất: ' . $scored[0]['class'] . ' (điểm TB ' . $fmt($scored[0]['avg']) . ', khá giỏi ' . $fmt($scored[0]['good_rate'], '%') . ').' : '';
        $low = array_filter($scored, fn ($r) => $r['avg'] < 6.5);
        $dif = $low ? 'Các lớp cần quan tâm thêm: ' . implode('; ', array_map(fn ($r) => $r['class'] . ' (TB ' . $fmt($r['avg']) . ', đạt ' . $fmt($r['pass_rate'], '%') . ')', array_slice(array_values($low), -4))) . '.' : '';
        return ['summary' => $summary, 'achievements' => $ach, 'difficulties' => $dif];
    }

    /* ---------------- CSV ---------------- */
    public static function csv(string $name, array $head, iterable $rows)
    {
        return response()->streamDownload(function () use ($head, $rows) {
            $o = fopen('php://output', 'w');
            fwrite($o, "\xEF\xBB\xBF");
            fputcsv($o, $head);
            foreach ($rows as $r) fputcsv($o, $r);
            fclose($o);
        }, $name, ['Content-Type' => 'text/csv; charset=UTF-8']);
    }
}
