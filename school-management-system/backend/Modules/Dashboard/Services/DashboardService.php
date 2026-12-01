<?php

namespace Modules\Dashboard\Services;

use Carbon\Carbon;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\DB;
use Modules\Statistics\Services\StatService;

/**
 * Lõi dùng chung cho Dashboard Admin.
 * Mọi con số đều lấy từ CSDL thật; xếp loại học lực dùng chung ngưỡng với module Báo cáo thống kê
 * (StatService) để hai nơi luôn khớp nhau.
 */
class DashboardService
{
    public const LEVELS  = ['Giỏi', 'Khá', 'Trung bình', 'Yếu', 'Kém'];
    public const CONDUCT = ['Tốt', 'Khá', 'Đạt', 'Chưa đạt'];

    public function __construct(private StatService $st) {}

    /* ------------------------------------------------------------------ ngữ cảnh */

    /** Năm học + học kỳ đang xem (mặc định: hiện hành trong CSDL). */
    public function ctx(Request $r): array
    {
        $years = DB::table('sm_school_years')->orderByDesc('is_current')->orderByDesc('id')->get();
        $cur = $years->firstWhere('is_current', 1) ?? $years->first();
        $yid = (int) ($r->query('year') ?: ($cur->id ?? 0));
        $year = $years->firstWhere('id', $yid) ?? $cur;

        $sem = DB::table('sm_semesters')->where('school_year_id', $yid)->orderByDesc('is_current')->orderBy('code')->first();
        $s = (int) ($r->query('semester') ?: ($sem->code ?? 1));

        return [
            'year'       => $yid,
            'year_label' => $year->label ?? '',
            'year_start' => $year->start_date ?? null,
            'year_end'   => $year->end_date ?? null,
            'sem'        => in_array($s, [1, 2], true) ? $s : 1,
            'fresh'      => (bool) $r->query('fresh'),
        ];
    }

    public function remember(array $c, string $key, int $ttl, \Closure $fn)
    {
        $k = "dash:v1:{$c['year']}:{$c['sem']}:$key";
        if ($c['fresh']) Cache::forget($k);
        return Cache::remember($k, $ttl, $fn);
    }

    public function thresholds(): array { return $this->st->thresholds(); }

    public function level(?float $avg, ?array $t = null): ?string
    {
        if ($avg === null) return null;
        $t ??= $this->thresholds();
        if ($avg >= $t['excellent']) return 'Giỏi';
        if ($avg >= $t['good']) return 'Khá';
        if ($avg >= $t['pass']) return 'Trung bình';
        if ($avg >= 3.5) return 'Yếu';
        return 'Kém';
    }

    public function r1($v, int $d = 1): ?float { return $v === null ? null : round((float) $v, $d); }
    public function pct($a, $b, int $d = 1): ?float { return $b > 0 ? round($a / $b * 100, $d) : null; }

    /**
     * Ngày mốc cho các biểu đồ điểm danh: ngày cuối cùng có dữ liệu "đầy đủ"
     * (≥ 50% số bản ghi của ngày điển hình). Dữ liệu thật có thể dừng ở một ngày cũ nên không dùng "hôm nay".
     */
    public function attRef(array $c): array
    {
        return $this->remember($c, 'attref', 300, function () use ($c) {
            $rows = DB::table('sm_att_records')->where('school_year_id', $c['year'])->where('att_date', '<=', now()->toDateString())
                ->groupBy('att_date')->selectRaw('att_date d, COUNT(*) n')->orderBy('att_date')->get();
            if ($rows->isEmpty()) return ['ref' => null, 'last_any' => null, 'first' => null, 'stale_days' => null];
            $ns = $rows->pluck('n')->sort()->values();
            $median = $ns[(int) floor($ns->count() / 2)];
            $full = $rows->filter(fn ($x) => $x->n >= $median * 0.5)->last();
            $ref = $full->d ?? $rows->last()->d;
            return [
                'ref'        => $ref,
                'last_any'   => $rows->last()->d,
                'first'      => $rows->first()->d,
                'stale_days' => (int) Carbon::parse($ref)->diffInDays(now(), false),
            ];
        });
    }

    /* ------------------------------------------------------------------ dữ liệu từng học sinh */

    /**
     * Một bản ghi / học sinh: điểm, học lực, hạnh kiểm, chuyên cần, học phí, vi phạm, cờ rủi ro.
     * Gom từ 6 truy vấn rồi ghép bằng PHP (720 học sinh → nhanh), lưu cache 90 giây.
     */
    public function facts(array $c): array
    {
        return $this->remember($c, 'facts', 90, function () use ($c) {
            $y = $c['year'];
            $t = $this->thresholds();
            $lateOk = $this->st->lateCounts();

            $base = DB::table('sm_enrollments as e')
                ->join('sm_students as s', 's.id', '=', 'e.student_id')
                ->join('sm_classes as c', 'c.id', '=', 'e.class_id')
                ->where('e.school_year_id', $y)->where('s.status', 'active')
                ->orderBy('c.grade')->orderBy('c.name')->orderBy('s.code')
                ->get(['s.id', 's.code', 's.full_name', 's.gender', 's.birth_date', 'e.class_id', 'c.name as class_name', 'c.grade']);

            $sem = [];
            foreach (DB::table('sm_grades as g')->join('sm_subjects as sb', function ($j) { $j->on('sb.id', '=', 'g.subject_id')->where('sb.kind', 'score'); })
                ->where('g.school_year_id', $y)->whereNotNull('g.tbm')
                ->groupBy('g.student_id', 'g.semester')
                ->selectRaw('g.student_id, g.semester, AVG(g.tbm) a, SUM(g.tbm < ?) low, MIN(g.tbm) mn', [$t['pass']])->get() as $g) {
                $sem[$g->student_id][$g->semester] = $g;
            }

            $att = [];
            foreach (DB::table('sm_att_records')->where('school_year_id', $y)->groupBy('student_id', 'status')
                ->selectRaw('student_id, status, COUNT(*) n')->get() as $a) {
                $att[$a->student_id][$a->status] = (int) $a->n;
            }

            $cond = DB::table('sm_conduct')->where('school_year_id', $y)->get()->keyBy('student_id');

            $inv = DB::table('sm_invoices as i')
                ->leftJoin(DB::raw("(SELECT invoice_id, SUM(amount) paid FROM sm_payments WHERE status='confirmed' GROUP BY invoice_id) p"), 'p.invoice_id', '=', 'i.id')
                ->where('i.school_year_id', $y)->groupBy('i.student_id')
                ->selectRaw('i.student_id, SUM(i.total) billed, SUM(COALESCE(p.paid,0)) paid')->get()->keyBy('student_id');

            $disc = DB::table('sm_disc_records')->where('school_year_id', $y)->whereIn('status', ['approved', 'resolved'])
                ->groupBy('student_id')->selectRaw('student_id, COUNT(*) n, SUM(points) pts')->get()->keyBy('student_id');

            $out = [];
            foreach ($base as $s) {
                $h1 = $sem[$s->id][1] ?? null; $h2 = $sem[$s->id][2] ?? null;
                $cur = $sem[$s->id][$c['sem']] ?? null;
                $a = $att[$s->id] ?? [];
                $tot = array_sum($a);
                $present = ($a['present'] ?? 0) + ($lateOk ? ($a['late'] ?? 0) : 0);
                $cd = $cond[$s->id] ?? null;
                $iv = $inv[$s->id] ?? null;
                $debt = $iv ? max(0, (int) $iv->billed - (int) $iv->paid) : 0;
                $dv = $disc[$s->id] ?? null;

                $avg = $cur ? round((float) $cur->a, 2) : null;
                $f = [
                    'id' => (int) $s->id, 'code' => $s->code, 'name' => $s->full_name, 'gender' => $s->gender,
                    'dob' => $s->birth_date, 'class_id' => (int) $s->class_id, 'class_name' => $s->class_name, 'grade' => (int) $s->grade,
                    'avg' => $avg,
                    'avg_hk1' => $h1 ? round((float) $h1->a, 2) : null,
                    'avg_hk2' => $h2 ? round((float) $h2->a, 2) : null,
                    'level' => $this->level($avg, $t),
                    'low_subjects' => $cur ? (int) $cur->low : 0,
                    'min_score' => $cur ? (float) $cur->mn : null,
                    'att_total' => $tot,
                    'att_rate' => $this->pct($present, $tot),
                    'late' => $a['late'] ?? 0, 'excused' => $a['excused'] ?? 0, 'unexcused' => $a['unexcused'] ?? 0,
                    'conduct_hk1' => $cd->hk1 ?? null, 'conduct_hk2' => $cd->hk2 ?? null, 'conduct_year' => $cd->year_result ?? null,
                    'conduct' => $c['sem'] === 2 ? ($cd->hk2 ?? null) : ($cd->hk1 ?? null),
                    'billed' => $iv ? (int) $iv->billed : 0, 'paid' => $iv ? (int) $iv->paid : 0, 'debt' => $debt,
                    'disc_n' => $dv ? (int) $dv->n : 0, 'disc_points' => $dv ? (int) $dv->pts : 0,
                ];
                $f['flags'] = $this->flags($f, $t);
                $f['risk'] = count($f['flags']);
                $out[$f['id']] = $f;
            }
            return $out;
        });
    }

    /** Cờ cần chú ý của một học sinh (hiển thị thành nhãn trên giao diện). */
    public function flags(array $f, array $t): array
    {
        $x = [];
        if ($f['avg'] !== null && $f['avg'] < $t['pass']) $x[] = 'hoc_luc';
        elseif ($f['low_subjects'] >= 2) $x[] = 'nhieu_mon_yeu';
        if ($f['unexcused'] >= 8) $x[] = 'vang_khong_phep';
        if (($f['conduct'] ?? null) === 'Chưa đạt') $x[] = 'hanh_kiem';
        if ($f['debt'] > 0 && $f['billed'] > 0 && $f['debt'] / $f['billed'] > 0.3) $x[] = 'cong_no';
        if ($f['disc_points'] >= 6) $x[] = 'ky_luat';
        return $x;
    }

    public const FLAG_LABELS = [
        'hoc_luc' => 'Học lực dưới trung bình', 'nhieu_mon_yeu' => 'Nhiều môn dưới trung bình',
        'vang_khong_phep' => 'Vắng không phép nhiều', 'hanh_kiem' => 'Hạnh kiểm chưa đạt',
        'cong_no' => 'Còn nợ học phí', 'ky_luat' => 'Vi phạm kỷ luật',
    ];

    /** Phân bố học lực / hạnh kiểm của một tập học sinh. */
    public function dist(iterable $rows): array
    {
        $lv = array_fill_keys(self::LEVELS, 0); $cd = array_fill_keys(self::CONDUCT, 0);
        foreach ($rows as $r) {
            if ($r['level']) $lv[$r['level']]++;
            if ($r['conduct'] && isset($cd[$r['conduct']])) $cd[$r['conduct']]++;
        }
        return ['levels' => $lv, 'conduct' => $cd];
    }

    /* ------------------------------------------------------------------ lớp & GVCN */

    /** 18 lớp của năm học: sĩ số, điểm, chuyên cần, học phí, kỷ luật, thi đua + thông tin GVCN. */
    public function classes(array $c): array
    {
        return $this->remember($c, 'classes', 90, function () use ($c) {
            $facts = $this->facts($c);
            $ref = $this->attRef($c);
            $from = $ref['ref'] ? Carbon::parse($ref['ref'])->subDays(29)->toDateString() : null;
            $lateOk = $this->st->lateCounts();

            $attWin = [];
            if ($ref['ref']) {
                foreach (DB::table('sm_att_records')->where('school_year_id', $c['year'])->whereBetween('att_date', [$from, $ref['ref']])
                    ->groupBy('class_id', 'status')->selectRaw('class_id, status, COUNT(*) n')->get() as $a) {
                    $attWin[$a->class_id][$a->status] = (int) $a->n;
                }
            }
            $rw = DB::table('sm_rw_records')->where('school_year_id', $c['year'])->groupBy('class_id')
                ->selectRaw('class_id, SUM(points) pts, COUNT(*) n')->get()->keyBy('class_id');
            $pendDisc = DB::table('sm_disc_records')->where('school_year_id', $c['year'])->where('status', 'pending')
                ->groupBy('class_id')->selectRaw('class_id, COUNT(*) n')->pluck('n', 'class_id');

            $cls = DB::table('sm_classes as c')
                ->leftJoin('sm_teachers as t', 't.id', '=', 'c.homeroom_teacher_id')
                ->leftJoin('sm_subjects as sb', 'sb.id', '=', 't.main_subject_id')
                ->where('c.school_year_id', $c['year'])->orderBy('c.grade')->orderBy('c.name')
                ->get(['c.id', 'c.grade', 'c.name', 'c.room', 'c.capacity', 'c.status', 'c.homeroom_teacher_id',
                       't.code as t_code', 't.full_name as t_name', 't.phone as t_phone', 't.email as t_email', 'sb.name as t_subject']);

            $byClass = [];
            foreach ($facts as $f) $byClass[$f['class_id']][] = $f;

            $out = [];
            foreach ($cls as $k) {
                $rows = $byClass[$k->id] ?? [];
                $n = count($rows);
                $avgs = array_values(array_filter(array_column($rows, 'avg'), fn ($v) => $v !== null));
                $w = $attWin[$k->id] ?? []; $wt = array_sum($w);
                $present = ($w['present'] ?? 0) + ($lateOk ? ($w['late'] ?? 0) : 0);
                $d = $this->dist($rows);
                $debt = array_sum(array_column($rows, 'debt')); $billed = array_sum(array_column($rows, 'billed'));
                $out[] = [
                    'id' => (int) $k->id, 'grade' => (int) $k->grade, 'name' => $k->name, 'room' => $k->room,
                    'capacity' => (int) $k->capacity, 'status' => $k->status, 'size' => $n,
                    'gvcn' => $k->homeroom_teacher_id ? [
                        'id' => (int) $k->homeroom_teacher_id, 'code' => $k->t_code, 'name' => $k->t_name,
                        'phone' => $k->t_phone, 'email' => $k->t_email, 'subject' => $k->t_subject,
                    ] : null,
                    'avg' => $avgs ? round(array_sum($avgs) / count($avgs), 2) : null,
                    'pass_rate' => $this->pct(count(array_filter($avgs, fn ($v) => $v >= $this->thresholds()['pass'])), count($avgs)),
                    'levels' => $d['levels'], 'conduct' => $d['conduct'],
                    'att_rate' => $this->pct($present, $wt), 'att_rows' => $wt,
                    'unexcused' => array_sum(array_column($rows, 'unexcused')),
                    'billed' => $billed, 'debt' => $debt, 'paid_pct' => $billed ? round(($billed - $debt) / $billed * 100, 1) : null,
                    'disc_pending' => (int) ($pendDisc[$k->id] ?? 0), 'disc_n' => array_sum(array_column($rows, 'disc_n')),
                    'rw_points' => (float) ($rw[$k->id]->pts ?? 0), 'rw_n' => (int) ($rw[$k->id]->n ?? 0),
                    'at_risk' => count(array_filter($rows, fn ($r) => $r['risk'] >= 2)),
                ];
            }
            return $out;
        });
    }

    /* ------------------------------------------------------------------ ảnh chụp theo ngày */

    public function snapshot(array $c, array $kpi): void
    {
        try {
            $today = now()->toDateString();
            if (DB::table('sm_dash_snapshots')->where('snap_date', $today)->where('school_year_id', $c['year'])->exists()) return;
            DB::table('sm_dash_snapshots')->insertOrIgnore([
                'snap_date' => $today, 'school_year_id' => $c['year'], 'students' => $kpi['students'] ?? 0,
                'avg_score' => $kpi['avg'] ?? null, 'attendance_pct' => $kpi['att_rate'] ?? null,
                'fee_paid_pct' => $kpi['fee_paid_pct'] ?? null, 'open_alerts' => $kpi['open_alerts'] ?? 0,
                'pending_items' => $kpi['pending_items'] ?? 0, 'created_at' => now(),
            ]);
        } catch (\Throwable) { /* chưa chạy SQL bổ sung thì bỏ qua, không làm hỏng Dashboard */ }
    }

    public function ok($data, array $meta = [])
    {
        return response()->json(['success' => true, 'data' => $data, 'meta' => $meta ?: null]);
    }

    public function metaCtx(array $c): array
    {
        $r = $this->attRef($c);
        return ['year' => $c['year'], 'year_label' => $c['year_label'], 'semester' => $c['sem'],
                'att_ref' => $r['ref'], 'generated_at' => now()->toIso8601String()];
    }
}
