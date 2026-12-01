<?php

namespace Modules\AcademicTrack\Services;

use Illuminate\Support\Facades\DB;

/**
 * Lõi tính toán học lực theo dữ liệu thật (sm_grades).
 * ĐTB môn học kỳ (TBM) = (TX1+TX2+TX3+TX4 + 2×GK + 3×CK) / 9  – đã lưu sẵn trong sm_grades.tbm.
 * ĐTB cả năm của môn = (HK1 + 2×HK2) / 3.
 * Xếp loại học lực theo Thông tư 22/2021/TT-BGDĐT (Tốt / Khá / Đạt / Chưa đạt) – chỉnh ngưỡng tại hàm evaluate().
 * MỌI truy vấn đều gắn theo student_id + lớp của đúng học sinh đó, không trộn dữ liệu giữa các học sinh.
 */
class TrackService
{
    public const LEVELS = ['tot' => 'Tốt', 'kha' => 'Khá', 'dat' => 'Đạt', 'chua' => 'Chưa đạt'];
    public const KEY_CODES = ['TOAN', 'VAN', 'ANH'];
    private const FIELDS = ['student_id', 'class_id', 'semester', 'subject_id', 'tx1', 'tx2', 'tx3', 'tx4', 'gk', 'ck', 'tbm', 'assessment'];

    private ?array $subjects = null;
    private array $cache = [];

    /* ===================== Năm học, môn, lớp ===================== */

    public function year(?int $id = null): ?object
    {
        if ($id) {
            return DB::table('sm_school_years')->find($id);
        }
        return DB::table('sm_school_years')->where('is_current', 1)->first() ?? DB::table('sm_school_years')->orderByDesc('id')->first();
    }

    /** id => {id, code, name, kind, assessed} */
    public function subjects(): array
    {
        if ($this->subjects === null) {
            $this->subjects = [];
            foreach (DB::table('sm_subjects')->orderBy('sort_order')->get(['id', 'code', 'name', 'kind', 'periods_per_week']) as $s) {
                $this->subjects[(int) $s->id] = (object) ['id' => (int) $s->id, 'code' => $s->code, 'name' => $s->name, 'kind' => $s->kind, 'assessed' => $s->kind === 'pass', 'ppw' => (int) $s->periods_per_week];
            }
        }
        return $this->subjects;
    }

    public function keyIds(): array
    {
        return array_values(array_map(fn ($s) => $s->id, array_filter($this->subjects(), fn ($s) => in_array($s->code, self::KEY_CODES, true))));
    }

    public function defaultSemester(int $yearId): int
    {
        return (int) (DB::table('sm_grades')->where('school_year_id', $yearId)->whereNotNull('tbm')->max('semester') ?: 1);
    }

    public function classesFor(object $u, int $yearId): array
    {
        $q = DB::table('sm_classes as c')->leftJoin('sm_teachers as t', 't.id', '=', 'c.homeroom_teacher_id')->where('c.school_year_id', $yearId)->where('c.status', 'active');
        if (!$u->is_bgh) {
            $q->where('c.homeroom_teacher_id', $u->teacher_id ?: 0);
        }
        return $q->orderBy('c.grade')->orderBy('c.name')->get(['c.id', 'c.name', 'c.grade', 'c.room', 'c.homeroom_teacher_id', 't.full_name as homeroom_name'])
            ->map(fn ($c) => ['id' => (int) $c->id, 'name' => $c->name, 'grade' => (int) $c->grade, 'room' => $c->room, 'homeroom_name' => $c->homeroom_name,
                'is_mine' => (bool) ($u->teacher_id && (int) $c->homeroom_teacher_id === (int) $u->teacher_id)])->all();
    }

    public function classOrFail(int $id, object $u): object
    {
        $c = DB::table('sm_classes as c')->leftJoin('sm_teachers as t', 't.id', '=', 'c.homeroom_teacher_id')->where('c.id', $id)
            ->first(['c.id', 'c.name', 'c.grade', 'c.room', 'c.school_year_id', 'c.homeroom_teacher_id', 't.full_name as homeroom_name']);
        abort_unless($c, 404, 'Không tìm thấy lớp.');
        abort_unless($u->is_bgh || ($u->teacher_id && (int) $c->homeroom_teacher_id === (int) $u->teacher_id), 403, 'Chỉ giáo viên chủ nhiệm của lớp hoặc Ban Giám hiệu mới xem được học lực của lớp này.');
        return $c;
    }

    public function isHomeroom(object $u, object $class): bool
    {
        return $u->teacher_id && (int) $class->homeroom_teacher_id === (int) $u->teacher_id;
    }

    /** Học sinh phải thuộc đúng lớp (theo sm_enrollments của năm học) mới được truy cập */
    public function studentOrFail(int $studentId, object $u, ?int $yearId = null): object
    {
        $y = $this->year($yearId);
        $e = DB::table('sm_enrollments as e')->join('sm_students as s', 's.id', '=', 'e.student_id')->where('e.student_id', $studentId)->where('e.school_year_id', $y->id)
            ->first(['s.id', 's.code', 's.full_name', 's.gender', 's.birth_date', 'e.class_id']);
        abort_unless($e, 404, 'Không tìm thấy học sinh trong năm học này.');
        $class = $this->classOrFail((int) $e->class_id, $u);
        return (object) ['id' => (int) $e->id, 'code' => $e->code, 'full_name' => $e->full_name, 'gender' => $e->gender, 'birth_date' => $e->birth_date, 'class' => $class, 'year' => $y];
    }

    /* ===================== Điểm ===================== */

    private function cell($r): array
    {
        return ['tx' => [$r->tx1 !== null ? (float) $r->tx1 : null, $r->tx2 !== null ? (float) $r->tx2 : null, $r->tx3 !== null ? (float) $r->tx3 : null, $r->tx4 !== null ? (float) $r->tx4 : null],
            'gk' => $r->gk !== null ? (float) $r->gk : null, 'ck' => $r->ck !== null ? (float) $r->ck : null,
            'tbm' => $r->tbm !== null ? (float) $r->tbm : null, 'assessment' => $r->assessment];
    }

    /**
     * Điểm theo học sinh: [student_id => [subject_id => cell]]. $sem = 1 | 2 | 'year'.
     * $filter: class_id | student_id | student_ids
     */
    public function grades(int $yearId, $sem, array $filter = []): array
    {
        $q = DB::table('sm_grades')->where('school_year_id', $yearId);
        if (isset($filter['class_id'])) {
            $q->where('class_id', $filter['class_id']);
        }
        if (isset($filter['student_id'])) {
            $q->where('student_id', $filter['student_id']);
        }
        if (isset($filter['student_ids'])) {
            $q->whereIn('student_id', $filter['student_ids'] ?: [0]);
        }
        if ($sem !== 'year') {
            $q->where('semester', (int) $sem);
        }
        $rows = $q->get(self::FIELDS);

        $out = [];
        if ($sem !== 'year') {
            foreach ($rows as $r) {
                $out[(int) $r->student_id][(int) $r->subject_id] = $this->cell($r);
            }
            return $out;
        }
        $tmp = [];
        foreach ($rows as $r) {
            $tmp[(int) $r->student_id][(int) $r->subject_id][(int) $r->semester] = $this->cell($r);
        }
        foreach ($tmp as $sid => $subs) {
            foreach ($subs as $sub => $by) {
                $a = $by[1]['tbm'] ?? null;
                $b = $by[2]['tbm'] ?? null;
                $t = ($a !== null && $b !== null) ? round(($a + 2 * $b) / 3, 1) : ($b ?? $a);
                $out[$sid][$sub] = ['tx' => [null, null, null, null], 'gk' => null, 'ck' => null, 'tbm' => $t, 'assessment' => ($by[2]['assessment'] ?? $by[1]['assessment'] ?? null), 'hk1' => $a, 'hk2' => $b];
            }
        }
        return $out;
    }

    /** Xếp loại học lực + chỉ số theo dõi từ bộ điểm các môn của 1 học sinh */
    public function evaluate(array $cells): array
    {
        $nums = [];
        $fail = 0;
        foreach ($cells as $sid => $c) {
            if ($c['tbm'] !== null) {
                $nums[$sid] = $c['tbm'];
            } elseif (($c['assessment'] ?? null) === 'Chưa đạt') {
                $fail++;
            }
        }
        if (!$nums) {
            return ['avg' => null, 'level' => null, 'count' => 0, 'below5' => 0, 'below35' => 0, 'min' => null, 'best' => null, 'worst' => null, 'fail' => $fail];
        }
        $cnt = fn (float $t) => count(array_filter($nums, fn ($v) => $v >= $t));
        $key = -1.0;
        foreach ($this->keyIds() as $id) {
            $key = max($key, $nums[$id] ?? -1.0);
        }
        $min = min($nums);
        if ($fail === 0 && $cnt(8.0) >= 6 && $key >= 8.0 && $min >= 6.5) {
            $lv = 'tot';
        } elseif ($fail === 0 && $cnt(6.5) >= 6 && $key >= 6.5 && $min >= 5.0) {
            $lv = 'kha';
        } elseif ($fail <= 1 && $cnt(5.0) >= 6 && $key >= 5.0 && $min >= 3.5) {
            $lv = 'dat';
        } else {
            $lv = 'chua';
        }
        asort($nums);
        return [
            'avg' => round(array_sum($nums) / count($nums), 2), 'level' => $lv, 'count' => count($nums),
            'below5' => count(array_filter($nums, fn ($v) => $v < 5.0)), 'below35' => count(array_filter($nums, fn ($v) => $v < 3.5)),
            'min' => $min, 'best' => array_key_last($nums), 'worst' => array_key_first($nums), 'fail' => $fail,
        ];
    }

    public function conduct(array $studentIds, int $yearId): array
    {
        if (!$studentIds) {
            return [];
        }
        $out = [];
        foreach (DB::table('sm_conduct')->where('school_year_id', $yearId)->whereIn('student_id', $studentIds)->get(['student_id', 'hk1', 'hk2', 'year_result']) as $c) {
            $out[(int) $c->student_id] = ['1' => $c->hk1, '2' => $c->hk2, 'year' => $c->year_result];
        }
        return $out;
    }

    /** Bảng điểm lớp: học sinh + điểm + xếp loại + hạng + hạnh kiểm (chỉ học sinh THUỘC lớp đó) */
    public function board(int $classId, int $yearId, $sem): array
    {
        $key = "board:$classId:$yearId:$sem";
        if (isset($this->cache[$key])) {
            return $this->cache[$key];
        }
        $students = DB::table('sm_enrollments as e')->join('sm_students as s', 's.id', '=', 'e.student_id')
            ->where('e.class_id', $classId)->where('e.school_year_id', $yearId)->orderBy('s.full_name')
            ->get(['s.id', 's.code', 's.full_name', 's.gender', 's.birth_date']);
        $ids = $students->pluck('id')->map(fn ($i) => (int) $i)->all();
        $grades = $this->grades($yearId, $sem, ['class_id' => $classId, 'student_ids' => $ids]);
        $cond = $this->conduct($ids, $yearId);
        $ck = $sem === 'year' ? 'year' : (string) $sem;

        $rows = [];
        foreach ($students as $s) {
            $cells = $grades[(int) $s->id] ?? [];
            $ev = $this->evaluate($cells);
            $rows[] = ['id' => (int) $s->id, 'code' => $s->code, 'full_name' => $s->full_name, 'gender' => $s->gender, 'birth_date' => $s->birth_date,
                'cells' => $cells, 'avg' => $ev['avg'], 'level' => $ev['level'], 'below5' => $ev['below5'], 'below35' => $ev['below35'], 'fail' => $ev['fail'],
                'best' => $ev['best'], 'worst' => $ev['worst'], 'conduct' => $cond[(int) $s->id][$ck] ?? null, 'rank' => null];
        }
        // Hạng trong lớp (đồng hạng khi cùng ĐTB)
        $order = $rows;
        usort($order, fn ($a, $b) => ($b['avg'] ?? -1) <=> ($a['avg'] ?? -1));
        $rank = 0;
        $prev = null;
        $byId = [];
        foreach ($order as $i => $r) {
            if ($r['avg'] !== $prev) {
                $rank = $i + 1;
                $prev = $r['avg'];
            }
            $byId[$r['id']] = $r['avg'] === null ? null : $rank;
        }
        foreach ($rows as &$r) {
            $r['rank'] = $byId[$r['id']];
        }
        unset($r);
        return $this->cache[$key] = $rows;
    }

    /** Tổng hợp từng lớp của toàn trường: ĐTB, phân bố học lực, sĩ số */
    public function classSummaries(int $yearId, $sem): array
    {
        $key = "sum:$yearId:$sem";
        if (isset($this->cache[$key])) {
            return $this->cache[$key];
        }
        $grades = $this->grades($yearId, $sem);
        $enr = DB::table('sm_enrollments as e')->join('sm_classes as c', 'c.id', '=', 'e.class_id')->where('e.school_year_id', $yearId)->get(['e.student_id', 'e.class_id', 'c.grade']);
        $sum = [];
        foreach ($enr as $e) {
            $cid = (int) $e->class_id;
            $sum[$cid] ??= ['class_id' => $cid, 'grade' => (int) $e->grade, 'n' => 0, 'avg_sum' => 0.0, 'avg_n' => 0, 'tot' => 0, 'kha' => 0, 'dat' => 0, 'chua' => 0];
            $sum[$cid]['n']++;
            $ev = $this->evaluate($grades[(int) $e->student_id] ?? []);
            if ($ev['avg'] !== null) {
                $sum[$cid]['avg_sum'] += $ev['avg'];
                $sum[$cid]['avg_n']++;
                $sum[$cid][$ev['level']]++;
            }
        }
        foreach ($sum as &$s) {
            $s['avg'] = $s['avg_n'] ? round($s['avg_sum'] / $s['avg_n'], 2) : null;
        }
        unset($s);
        return $this->cache[$key] = $sum;
    }

    /** Gộp theo khối và toàn trường */
    public function levels(array $summaries, ?int $grade = null): array
    {
        $a = ['n' => 0, 'avg_sum' => 0.0, 'avg_n' => 0, 'tot' => 0, 'kha' => 0, 'dat' => 0, 'chua' => 0];
        foreach ($summaries as $s) {
            if ($grade !== null && $s['grade'] !== $grade) {
                continue;
            }
            foreach (['n', 'avg_sum', 'avg_n', 'tot', 'kha', 'dat', 'chua'] as $k) {
                $a[$k] += $s[$k];
            }
        }
        $a['avg'] = $a['avg_n'] ? round($a['avg_sum'] / $a['avg_n'], 2) : null;
        return $a;
    }

    public function log(object $u, ?int $classId, ?int $studentId, string $action, string $desc): void
    {
        DB::table('sm_pt_logs')->insert(['class_id' => $classId, 'student_id' => $studentId, 'user_id' => $u->id, 'user_name' => $u->name,
            'action' => $action, 'description' => mb_substr($desc, 0, 255), 'created_at' => now()->toDateTimeString()]);
    }
}
