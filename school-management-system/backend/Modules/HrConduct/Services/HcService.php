<?php

namespace Modules\HrConduct\Services;

use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;

/** Logic dùng chung: quyền theo lớp chủ nhiệm, tín hiệu từ dữ liệu thật, gợi ý hạnh kiểm, đồng bộ sm_conduct. */
class HcService
{
    public const LEVELS = ['Chưa đạt', 'Đạt', 'Khá', 'Tốt'];
    public const REVIEWERS = ['super_admin', 'principal', 'vice_principal', 'academic'];

    public static function ok($data, int $code = 200) { return response()->json(['success' => true, 'data' => $data], $code); }
    public static function fail(string $m, int $code = 422) { return response()->json(['success' => false, 'message' => $m], $code); }
    public static function actor(Request $r): Actor { return $r->attributes->get('hc_actor'); }
    public static function isReviewer(Actor $a): bool { return $a->hasAnyRole(self::REVIEWERS); }

    public static function year(Request $r): int
    {
        if ($r->filled('year')) return (int) $r->query('year');
        return (int) (DB::table('sm_school_years')->where('is_current', 1)->value('id') ?? DB::table('sm_school_years')->orderByDesc('id')->value('id') ?? 0);
    }

    public static function semester(Request $r, int $year): int
    {
        if ($r->filled('semester')) return in_array((int) $r->query('semester'), [1, 2]) ? (int) $r->query('semester') : 1;
        return (int) (DB::table('sm_semesters')->where('school_year_id', $year)->where('is_current', 1)->value('code') ?: 1);
    }

    public static function semRange(int $year, int $sem): array
    {
        $r = DB::table('sm_semesters')->where('school_year_id', $year)->where('code', $sem)->first(['start_date', 'end_date']);
        return [$r->start_date ?? null, $r->end_date ?? null];
    }

    /* ---------------- Lớp & quyền ---------------- */
    public static function classes(Actor $a, int $year)
    {
        $q = DB::table('sm_classes as c')->leftJoin('sm_teachers as t', 't.id', '=', 'c.homeroom_teacher_id')->where('c.school_year_id', $year)
            ->select('c.id', 'c.name', 'c.grade', 'c.homeroom_teacher_id', 't.full_name as homeroom');
        if (! self::isReviewer($a)) $q->where('c.homeroom_teacher_id', $a->teacher_id ?: 0);
        return $q->orderBy('c.grade')->orderBy('c.name')->get();
    }

    /** Trả về lớp nếu được xem; [class, canEdit]. */
    public static function accessClass(Actor $a, int $classId, int $year): ?array
    {
        $c = DB::table('sm_classes')->where('id', $classId)->where('school_year_id', $year)->first();
        if (! $c) return null;
        $own = $a->teacher_id && (int) $c->homeroom_teacher_id === (int) $a->teacher_id;
        if (! $own && ! self::isReviewer($a)) return null;
        return [$c, $own || $a->hasRole('super_admin')];
    }

    public static function status(int $classId, int $year, int $sem): object
    {
        return DB::table('hc_class_status')->where(['class_id' => $classId, 'school_year_id' => $year, 'semester' => $sem])->first()
            ?: (object) ['status' => 'open', 'submitted_by' => null, 'submitted_at' => null, 'reviewed_by' => null, 'reviewed_at' => null, 'review_note' => null];
    }

    public static function log(?int $classId, ?int $studentId, ?int $year, ?int $sem, string $action, ?string $detail, Actor $a): void
    {
        DB::table('hc_logs')->insert(['class_id' => $classId, 'student_id' => $studentId, 'school_year_id' => $year, 'semester' => $sem, 'action' => $action,
            'detail' => $detail ? mb_substr($detail, 0, 600) : null, 'actor_name' => $a->name, 'created_at' => now()]);
    }

    public static function settings(): array
    {
        $d = ['base_score' => 80, 'thr_tot' => 85, 'thr_kha' => 70, 'thr_dat' => 50, 'discipline_cap' => 'Đạt', 'absent_days_cap' => 10, 'absent_cap_level' => 'Khá'];
        try { foreach (DB::table('hc_settings')->pluck('svalue', 'skey') as $k => $v) $d[$k] = is_numeric($v) ? (float) $v : $v; } catch (\Throwable $e) {}
        return $d;
    }

    /* ---------------- Tín hiệu từ dữ liệu thật ---------------- */
    public static function signals(array $ids, int $year, int $sem): array
    {
        if (! $ids) return [];
        [$from, $to] = self::semRange($year, $sem);
        $out = [];
        foreach ($ids as $i) $out[$i] = ['emu' => 0, 'emu_pos' => 0, 'emu_neg' => 0, 'unexcused' => 0, 'excused' => 0, 'late' => 0, 'present' => 0,
            'discipline' => 0, 'warn' => 0, 'praise' => 0, 'avg' => null, 'weak_subjects' => 0, 'notes_bad' => 0, 'notes' => 0];

        foreach (DB::table('sm_emu_records')->whereIn('student_id', $ids)->where('school_year_id', $year)->where('semester', $sem)->whereNull('voided_at')
            ->selectRaw('student_id, SUM(points) p, SUM(points>0) np, SUM(points<0) nn')->groupBy('student_id')->get() as $r) {
            $out[$r->student_id]['emu'] = (int) $r->p; $out[$r->student_id]['emu_pos'] = (int) $r->np; $out[$r->student_id]['emu_neg'] = (int) $r->nn;
        }
        $att = DB::table('sm_att_records')->whereIn('student_id', $ids)->where('school_year_id', $year)
            ->when($from, fn ($q) => $q->whereDate('att_date', '>=', $from))->when($to, fn ($q) => $q->whereDate('att_date', '<=', $to))
            ->selectRaw("student_id, SUM(status='unexcused') u, SUM(status='excused') e, SUM(status='late') l, SUM(status='present') p")->groupBy('student_id')->get();
        foreach ($att as $r) { $o = &$out[$r->student_id]; $o['unexcused'] = (int) $r->u; $o['excused'] = (int) $r->e; $o['late'] = (int) $r->l; $o['present'] = (int) $r->p; unset($o); }

        foreach (DB::table('sm_rw_awards')->where('target_type', 'student')->whereIn('student_id', $ids)->where('school_year_id', $year)->where('status', 'approved')
            ->selectRaw("student_id, SUM(kind='ky_luat') kl, SUM(kind='nhac_nho') nn, SUM(kind='khen_thuong') kt")->groupBy('student_id')->get() as $r) {
            $out[$r->student_id]['discipline'] = (int) $r->kl; $out[$r->student_id]['warn'] = (int) $r->nn; $out[$r->student_id]['praise'] = (int) $r->kt;
        }
        foreach (DB::table('sm_grades')->whereIn('student_id', $ids)->where('school_year_id', $year)->where('semester', $sem)->whereNotNull('tbm')
            ->selectRaw('student_id, AVG(tbm) a, SUM(tbm<5) w')->groupBy('student_id')->get() as $r) {
            $out[$r->student_id]['avg'] = round((float) $r->a, 2); $out[$r->student_id]['weak_subjects'] = (int) $r->w;
        }
        try {
            foreach (DB::table('hc_notes')->whereIn('student_id', $ids)->where('school_year_id', $year)
                ->when($from, fn ($q) => $q->whereDate('note_date', '>=', $from))->when($to, fn ($q) => $q->whereDate('note_date', '<=', $to))
                ->selectRaw("student_id, COUNT(*) n, SUM(type IN ('violation','warning') AND severity>=2) bad")->groupBy('student_id')->get() as $r) {
                $out[$r->student_id]['notes'] = (int) $r->n; $out[$r->student_id]['notes_bad'] = (int) $r->bad;
            }
        } catch (\Throwable $e) {}
        return $out;
    }

    public static function levelRank(?string $l): int { $i = array_search($l, self::LEVELS, true); return $i === false ? -1 : $i; }

    /** Gợi ý hạnh kiểm + điểm rèn luyện + lý do, theo cấu hình hc_settings. */
    public static function suggest(array $s, array $cfg): array
    {
        $score = max(0, min(100, $cfg['base_score'] + $s['emu']));
        $level = $score >= $cfg['thr_tot'] ? 'Tốt' : ($score >= $cfg['thr_kha'] ? 'Khá' : ($score >= $cfg['thr_dat'] ? 'Đạt' : 'Chưa đạt'));
        $why = ["Điểm rèn luyện {$score} (khởi đầu {$cfg['base_score']}, thi đua " . ($s['emu'] >= 0 ? '+' : '') . "{$s['emu']})"];
        $cap = function (string $max, string $reason) use (&$level, &$why) {
            if (self::levelRank($level) > self::levelRank($max)) { $level = $max; $why[] = $reason; }
        };
        if ($s['discipline'] > 0) $cap((string) $cfg['discipline_cap'], "Có {$s['discipline']} hình thức kỷ luật đã duyệt → tối đa {$cfg['discipline_cap']}");
        if ($s['unexcused'] >= $cfg['absent_days_cap']) $cap((string) $cfg['absent_cap_level'], "Vắng không phép {$s['unexcused']} buổi → tối đa {$cfg['absent_cap_level']}");
        return ['level' => $level, 'score' => (float) $score, 'why' => $why];
    }

    public static function learning(?float $avg): ?string
    {
        return $avg === null ? null : ($avg >= 8 ? 'Giỏi' : ($avg >= 6.5 ? 'Khá' : ($avg >= 5 ? 'Trung bình' : ($avg >= 3.5 ? 'Yếu' : 'Kém'))));
    }

    /** Danh sách lý do cần quan tâm. */
    public static function attention(array $s, ?string $suggest): array
    {
        $r = [];
        if ($s['unexcused'] >= 3) $r[] = "Vắng không phép {$s['unexcused']} buổi";
        if ($s['late'] >= 5) $r[] = "Đi muộn {$s['late']} lần";
        if ($s['avg'] !== null && $s['avg'] < 5) $r[] = "Điểm TB học kỳ {$s['avg']}";
        elseif ($s['weak_subjects'] >= 2) $r[] = "{$s['weak_subjects']} môn dưới 5,0";
        if ($s['discipline'] > 0) $r[] = "Có kỷ luật đã duyệt";
        if ($s['emu'] < 0) $r[] = "Điểm thi đua âm ({$s['emu']})";
        if ($s['notes_bad'] >= 2) $r[] = "{$s['notes_bad']} ghi nhận vi phạm trong sổ theo dõi";
        if (in_array($suggest, ['Đạt', 'Chưa đạt'], true)) $r[] = "Gợi ý hạnh kiểm: $suggest";
        return $r;
    }

    /* ---------------- Danh sách học sinh + đánh giá ---------------- */
    public static function roster(int $classId, int $year, int $sem): array
    {
        $cfg = self::settings();
        $stu = DB::table('sm_enrollments as e')->join('sm_students as s', 's.id', '=', 'e.student_id')->where('e.class_id', $classId)->where('e.school_year_id', $year)
            ->orderBy('s.full_name')->get(['s.id', 's.code', 's.full_name as name', 's.gender', 's.birth_date']);
        $ids = $stu->pluck('id')->all();
        $sig = self::signals($ids, $year, $sem);
        $rev = DB::table('hc_reviews')->whereIn('student_id', $ids)->where('school_year_id', $year)->where('semester', $sem)->get()->keyBy('student_id');
        $other = DB::table('hc_reviews')->whereIn('student_id', $ids)->where('school_year_id', $year)->where('semester', $sem === 1 ? 2 : 1)->pluck('conduct', 'student_id');
        $rows = [];
        foreach ($stu as $i => $x) {
            $s = $sig[$x->id]; $sg = self::suggest($s, $cfg); $rv = $rev[$x->id] ?? null;
            $rows[] = [
                'no' => $i + 1, 'id' => (int) $x->id, 'code' => $x->code, 'name' => $x->name, 'gender' => $x->gender, 'birth_date' => $x->birth_date,
                'conduct' => $rv->conduct ?? null, 'score' => isset($rv->score) ? (float) $rv->score : null,
                'comment' => $rv->comment ?? null, 'strengths' => $rv->strengths ?? null, 'improvements' => $rv->improvements ?? null,
                'source' => $rv->source ?? null, 'updated_by' => $rv->updated_by ?? null, 'updated_at' => $rv->updated_at ?? null,
                'other_conduct' => $other[$x->id] ?? null,
                'suggest' => $sg['level'], 'suggest_score' => $sg['score'], 'suggest_why' => $sg['why'],
                'learning' => self::learning($s['avg']), 'sig' => $s, 'attention' => self::attention($s, $sg['level']),
            ];
        }
        return $rows;
    }

    /** Ghi kết quả đã duyệt vào bảng chính sm_conduct (hk1, hk2, year_result = mức thấp hơn của 2 học kỳ). */
    public static function syncConduct(int $classId, int $year, int $sem): int
    {
        $n = 0;
        $reviews = DB::table('hc_reviews')->where('class_id', $classId)->where('school_year_id', $year)->where('semester', $sem)->whereNotNull('conduct')->get();
        foreach ($reviews as $r) {
            $row = DB::table('sm_conduct')->where('student_id', $r->student_id)->where('school_year_id', $year)->first();
            $hk = ['hk1' => $row->hk1 ?? '', 'hk2' => $row->hk2 ?? ''];
            $hk['hk' . $sem] = $r->conduct;
            $have = array_values(array_filter($hk, fn ($v) => $v !== '' && $v !== null));
            usort($have, fn ($a, $b) => self::levelRank($a) <=> self::levelRank($b));
            $data = $hk + ['year_result' => $have[0] ?? $r->conduct];
            if ($row) DB::table('sm_conduct')->where('id', $row->id)->update($data);
            else DB::table('sm_conduct')->insert($data + ['student_id' => $r->student_id, 'school_year_id' => $year]);
            $n++;
        }
        return $n;
    }

    public static function csv(string $name, array $head, iterable $rows)
    {
        return response()->streamDownload(function () use ($head, $rows) {
            $o = fopen('php://output', 'w'); fwrite($o, "\xEF\xBB\xBF"); fputcsv($o, $head);
            foreach ($rows as $r) fputcsv($o, $r);
            fclose($o);
        }, $name, ['Content-Type' => 'text/csv; charset=UTF-8']);
    }
}
