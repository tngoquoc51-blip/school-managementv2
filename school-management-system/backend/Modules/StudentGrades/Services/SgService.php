<?php

namespace Modules\StudentGrades\Services;

use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Modules\GradeCenter\Services\GcService as G;

/**
 * Dùng lại công thức của Trung tâm điểm (GradeCenter) để điểm học sinh thấy
 * luôn trùng với điểm giáo viên / giáo vụ nhập: TBM, xếp loại, điểm cả năm.
 */
class SgService
{
    public const FIELDS = ['tx1', 'tx2', 'tx3', 'tx4', 'gk', 'ck'];
    private static ?array $cfg = null;
    private static array $memo = [];

    public static function me(Request $r)
    {
        return $r->attributes->get('sg_student');
    }

    public static function settings(): array
    {
        if (self::$cfg !== null) return self::$cfg;
        $d = ['show_class_stats' => 1, 'show_rank' => 1, 'allow_inquiry' => 1, 'inquiry_limit_open' => 5];
        try { foreach (DB::table('sg_settings')->get() as $r) $d[$r->skey] = (int) $r->svalue; } catch (\Throwable $e) {}
        return self::$cfg = $d;
    }

    /** Các năm học học sinh có ghi danh (mới nhất trước) */
    public static function years(int $sid): array
    {
        $rows = DB::table('sm_enrollments as e')->join('sm_school_years as y', 'y.id', '=', 'e.school_year_id')
            ->join('sm_classes as c', 'c.id', '=', 'e.class_id')
            ->where('e.student_id', $sid)->orderByDesc('y.id')
            ->get(['y.id as year_id', 'y.label', 'y.is_current', 'c.id as class_id', 'c.name as class_name', 'c.grade']);
        $out = [];
        foreach ($rows as $r) $out[] = ['year_id' => (int) $r->year_id, 'label' => $r->label, 'is_current' => (bool) $r->is_current, 'class_id' => (int) $r->class_id, 'class_name' => $r->class_name, 'grade' => (int) $r->grade];
        return $out;
    }

    public static function yearId(int $sid, Request $r): int
    {
        $y = (int) $r->query('year_id', $r->input('year_id', 0));
        $ys = self::years($sid);
        foreach ($ys as $x) if ($x['year_id'] === $y) return $y;
        foreach ($ys as $x) if ($x['is_current']) return $x['year_id'];
        return $ys[0]['year_id'] ?? 0;
    }

    public static function subLevel(?float $v): ?string
    {
        if ($v === null) return null;
        $s = G::settings();
        if ($v >= $s['gioi_avg']) return 'Giỏi';
        if ($v >= $s['kha_avg']) return 'Khá';
        if ($v >= $s['tb_avg']) return 'Trung bình';
        if ($v >= $s['yeu_avg']) return 'Yếu';
        return 'Kém';
    }

    /** Gói dữ liệu của 1 học sinh trong 1 năm (cache theo request) */
    public static function bundle(int $sid, int $yearId): ?array
    {
        $k = $sid . ':' . $yearId;
        if (isset(self::$memo[$k])) return self::$memo[$k];

        $enr = DB::table('sm_enrollments as e')->join('sm_classes as c', 'c.id', '=', 'e.class_id')
            ->leftJoin('sm_teachers as t', 't.id', '=', 'c.homeroom_teacher_id')
            ->where('e.student_id', $sid)->where('e.school_year_id', $yearId)
            ->first(['c.id', 'c.name', 'c.grade', 'c.room', 't.full_name as homeroom']);
        if (! $enr) return null;
        $classId = (int) $enr->id;

        $cs = G::classSubjects($classId);
        $curr = G::curriculum();
        $raw = [];
        foreach (DB::table('sm_grades')->where('student_id', $sid)->where('school_year_id', $yearId)->get() as $g) $raw[(int) $g->subject_id][(int) $g->semester] = $g;

        $an = [];
        foreach ([1, 2, 0] as $sem) {
            $res = G::analyze($yearId, $sem, [$classId]);
            $an[$sem] = $res['students'];
        }
        $year = DB::table('sm_school_years')->where('id', $yearId)->first();
        $conduct = DB::table('sm_conduct')->where('student_id', $sid)->where('school_year_id', $yearId)->first();

        return self::$memo[$k] = ['sid' => $sid, 'year_id' => $yearId, 'year' => $year ? $year->label : '', 'class_id' => $classId,
            'class' => ['id' => $classId, 'name' => $enr->name, 'grade' => (int) $enr->grade, 'room' => $enr->room, 'homeroom' => $enr->homeroom],
            'cs' => $cs, 'curr' => $curr, 'raw' => $raw, 'an' => $an, 'conduct' => $conduct];
    }

    /** Điểm TBM đã lưu hoặc tính lại nếu thiếu */
    public static function tbmOf($g, array $cur): ?float
    {
        if (! $g) return null;
        if ($g->tbm !== null) return (float) $g->tbm;
        return G::calcTbm(['tx1' => $g->tx1, 'tx2' => $g->tx2, 'tx3' => $g->tx3, 'tx4' => $g->tx4, 'gk' => $g->gk, 'ck' => $g->ck], $cur);
    }

    public static function yearTbm(?float $a, ?float $b): ?float
    {
        if ($a === null || $b === null) return null;
        $w = (float) G::settings()['hk2_weight'];
        return G::round1(($a + $w * $b) / (1 + $w));
    }

    /** Thống kê lớp cho 1 môn / học kỳ: avg, min, max, n, hạng của học sinh */
    public static function classStat(array $b, int $subId, int $sem): array
    {
        $vals = []; $mine = $b['an'][$sem][$b['sid']]['cells'][$subId]['tbm'] ?? null;
        foreach ($b['an'][$sem] as $st) {
            $v = $st['cells'][$subId]['tbm'] ?? null;
            if ($v !== null) $vals[] = (float) $v;
        }
        if (! count($vals)) return ['avg' => null, 'min' => null, 'max' => null, 'n' => 0, 'rank' => null, 'above' => null];
        $rank = $mine === null ? null : 1 + count(array_filter($vals, fn ($v) => $v > $mine));
        $avg = G::round1(array_sum($vals) / count($vals));
        return ['avg' => $avg, 'min' => min($vals), 'max' => max($vals), 'n' => count($vals), 'rank' => $rank, 'above' => $mine === null ? null : round($mine - $avg, 1)];
    }

    /** 1 dòng môn học */
    public static function subjectRow(array $b, int $subId, int $sem): array
    {
        $s = $b['cs'][$subId];
        $cur = G::cur($b['curr'], $subId, $b['class']['grade']);
        $cfg = self::settings();
        $g1 = $b['raw'][$subId][1] ?? null; $g2 = $b['raw'][$subId][2] ?? null;
        $row = ['subject_id' => $subId, 'name' => $s['name'], 'code' => $s['code'], 'kind' => $s['kind'], 'color' => $s['color'], 'teacher' => $s['teacher'],
            'tx_count' => $cur['tx_count'], 'weights' => ['tx' => $cur['w_tx'], 'gk' => $cur['w_gk'], 'ck' => $cur['w_ck']]];

        $pack = function ($g) use ($cur, $s) {
            if (! $g) return ['tx' => [], 'gk' => null, 'ck' => null, 'tbm' => null, 'assessment' => null, 'updated_at' => null];
            $tx = [];
            foreach (['tx1', 'tx2', 'tx3', 'tx4'] as $f) $tx[] = $g->$f !== null ? (float) $g->$f : null;
            return ['tx' => $tx, 'gk' => $g->gk !== null ? (float) $g->gk : null, 'ck' => $g->ck !== null ? (float) $g->ck : null,
                'tbm' => $s['kind'] === 'pass' ? null : self::tbmOf($g, $cur), 'assessment' => $g->assessment, 'updated_at' => $g->updated_at];
        };
        $row['hk1'] = $pack($g1); $row['hk2'] = $pack($g2);

        if ($sem === 0) {
            if ($s['kind'] === 'pass') {
                $a1 = $row['hk1']['assessment']; $a2 = $row['hk2']['assessment'];
                $row['year'] = ['tbm' => null, 'assessment' => ($a1 && $a2) ? (($a1 === 'Đạt' && $a2 === 'Đạt') ? 'Đạt' : 'Chưa đạt') : null];
            } else {
                $row['year'] = ['tbm' => self::yearTbm($row['hk1']['tbm'], $row['hk2']['tbm']), 'assessment' => null];
            }
            $cur2 = $row['year'];
        } else {
            $cur2 = $row['hk' . $sem];
        }
        $row['view'] = $cur2;
        $row['level'] = $s['kind'] === 'pass' ? $cur2['assessment'] : self::subLevel($cur2['tbm']);
        $stat = ($cfg['show_class_stats'] || $cfg['show_rank']) && $s['kind'] !== 'pass' ? self::classStat($b, $subId, $sem) : null;
        $row['class'] = $stat && $cfg['show_class_stats'] ? ['avg' => $stat['avg'], 'min' => $stat['min'], 'max' => $stat['max'], 'n' => $stat['n'], 'above' => $stat['above']] : null;
        $row['rank'] = $stat && $cfg['show_rank'] ? $stat['rank'] : null;
        $delta = null;
        if ($sem === 0 && $row['hk1']['tbm'] !== null && $row['hk2']['tbm'] !== null) $delta = round($row['hk2']['tbm'] - $row['hk1']['tbm'], 1);
        $row['delta'] = $delta;
        $row['state'] = ($s['kind'] === 'pass' ? $cur2['assessment'] !== null : $cur2['tbm'] !== null) ? 'full' : 'pending';
        return $row;
    }

    public static function rows(array $b, int $sem): array
    {
        $out = [];
        foreach (array_keys($b['cs']) as $sid) $out[] = self::subjectRow($b, (int) $sid, $sem);
        return $out;
    }

    /** Tổng hợp 1 học kỳ / cả năm */
    public static function term(array $b, int $sem): array
    {
        $me = $b['an'][$sem][$b['sid']] ?? null;
        $cfg = self::settings();
        $avgs = [];
        foreach ($b['an'][$sem] as $st) if ($st['avg'] !== null) $avgs[] = (float) $st['avg'];
        $rank = null;
        if ($me && $me['avg'] !== null) $rank = 1 + count(array_filter($avgs, fn ($v) => $v > (float) $me['avg']));
        $c = $b['conduct'];
        $conduct = $c ? ($sem === 1 ? $c->hk1 : ($sem === 2 ? $c->hk2 : $c->year_result)) : null;
        return ['semester' => $sem, 'avg' => $me['avg'] ?? null, 'min' => $me['min'] ?? null, 'level' => $me['level'] ?? null,
            'filled' => $me['filled'] ?? 0, 'expected' => $me['expected'] ?? count($b['cs']), 'complete' => (bool) ($me['complete'] ?? false),
            'rank' => $cfg['show_rank'] ? $rank : null, 'class_size' => count($b['an'][$sem]), 'ranked' => count($avgs),
            'class_avg' => $cfg['show_class_stats'] && count($avgs) ? G::round1(array_sum($avgs) / count($avgs)) : null,
            'class_best' => $cfg['show_class_stats'] && count($avgs) ? max($avgs) : null,
            'conduct' => $conduct, 'pass_fail' => $me['pass_fail'] ?? 0];
    }

    /** CK cần đạt để TBM >= target (theo công thức của môn). null nếu không tính được */
    public static function neededCk(array $cur, array $g, float $target): ?array
    {
        $tx = [];
        foreach (['tx1', 'tx2', 'tx3', 'tx4'] as $f) if (isset($g[$f]) && $g[$f] !== null && $g[$f] !== '') $tx[] = (float) $g[$f];
        if (! count($tx)) return null;
        $gk = $g['gk'] ?? null; $hasGk = $gk !== null && $gk !== '';
        $den = $cur['w_tx'] * count($tx) + $cur['w_gk'] + $cur['w_ck'];
        $need = ($target - 0.05) * $den - $cur['w_tx'] * array_sum($tx) - ($hasGk ? $cur['w_gk'] * (float) $gk : 0);
        if ($hasGk) {
            $ck = $need / $cur['w_ck'];
            $assumed = false;
        } else { // chưa có GK: giả định GK = CK
            $ck = $need / ($cur['w_ck'] + $cur['w_gk']);
            $assumed = true;
        }
        $ck = max(0, ceil($ck * 10 - 1e-9) / 10);
        return ['ck' => $ck, 'feasible' => $ck <= 10, 'assumed_gk' => $assumed];
    }

    public static function ok($data = null, array $extra = [])
    {
        return response()->json(array_merge(['success' => true, 'data' => $data], $extra));
    }

    public static function fail(string $m, int $code = 422)
    {
        return response()->json(['success' => false, 'message' => $m], $code);
    }
}
