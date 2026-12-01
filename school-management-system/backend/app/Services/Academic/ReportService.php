<?php

namespace App\Services\Academic;

use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

/**
 * Báo cáo thống kê của Giáo vụ (dữ liệu thật): học lực – hạnh kiểm – chuyên cần theo khối / lớp / môn,
 * danh sách học sinh cần quan tâm (có ghi chú theo dõi), xếp hạng.
 * Mỗi học sinh chỉ thuộc một lớp trong năm học nên số liệu các lớp không trùng nhau.
 * Nguồn: sm_enrollments, sm_classes, sm_students, sm_grades, sm_subjects, sm_conduct, sm_att_records, sm_teachers.
 * Bảng mới: sm_rp_followups (ghi chú theo dõi học sinh).
 */
class ReportService
{
    public const RANKS = ['Giỏi', 'Khá', 'Trung bình', 'Yếu', 'Kém'];
    public const CONDUCT = ['Tốt', 'Khá', 'Đạt', 'Chưa đạt'];
    public const ABSENT_LIMIT = 8;   // số buổi vắng không phép bị coi là cần quan tâm
    public const DROP_LIMIT = 0.5;   // điểm TB giảm từ HK1 sang HK2

    public static function ensureSchema(): void
    {
        if (Schema::hasTable('sm_rp_followups')) return;
        Schema::create('sm_rp_followups', function (Blueprint $t) {
            $t->id();
            $t->unsignedInteger('student_id')->index();
            $t->unsignedInteger('school_year_id');
            $t->string('note', 500);
            $t->string('status', 8)->default('open'); // open|done
            $t->string('created_by', 80)->nullable();
            $t->string('closed_by', 80)->nullable();
            $t->timestamp('created_at')->useCurrent();
            $t->timestamp('closed_at')->nullable();
        });
    }

    public static function classify(?float $avg): ?string
    {
        if ($avg === null) return null;
        return $avg >= 8 ? 'Giỏi' : ($avg >= 6.5 ? 'Khá' : ($avg >= 5 ? 'Trung bình' : ($avg >= 3.5 ? 'Yếu' : 'Kém')));
    }

    public function year(): object
    {
        $y = DB::table('sm_school_years')->where('is_current', 1)->orderByDesc('id')->first();
        if (! $y) abort(404, 'Chưa có năm học hiện tại.');
        return $y;
    }

    // ───────── Tập dữ liệu học sinh ─────────
    /** @return array<int,array<string,mixed>> */
    private function dataset(int $yearId, string $sem): array
    {
        $st = DB::select("SELECT e.student_id sid, s.code, s.full_name, s.gender, c.id cid, c.name cname, c.grade
            FROM sm_enrollments e JOIN sm_students s ON s.id = e.student_id JOIN sm_classes c ON c.id = e.class_id WHERE e.school_year_id = ?", [$yearId]);
        $avg = [];
        foreach (DB::select("SELECT g.student_id sid, g.semester sem, AVG(g.tbm) a FROM sm_grades g JOIN sm_subjects sj ON sj.id = g.subject_id
            WHERE g.school_year_id = ? AND sj.kind <> 'pass' AND g.tbm IS NOT NULL GROUP BY g.student_id, g.semester", [$yearId]) as $r) $avg[$r->sid][(int) $r->sem] = (float) $r->a;
        $con = [];
        foreach (DB::select('SELECT student_id, hk1, hk2, year_result FROM sm_conduct WHERE school_year_id = ?', [$yearId]) as $r) $con[$r->student_id] = $r;
        $att = [];
        foreach (DB::select("SELECT student_id sid, SUM(status='unexcused') u, SUM(status='excused') e, SUM(status='late') l, COUNT(*) n FROM sm_att_records WHERE school_year_id = ? GROUP BY student_id", [$yearId]) as $r) $att[$r->sid] = $r;

        $out = [];
        foreach ($st as $r) {
            $h1 = isset($avg[$r->sid][1]) ? round($avg[$r->sid][1], 2) : null;
            $h2 = isset($avg[$r->sid][2]) ? round($avg[$r->sid][2], 2) : null;
            $year = $h1 !== null && $h2 !== null ? round(($h1 + 2 * $h2) / 3, 2) : ($h1 ?? $h2);
            $a = $sem === '1' ? $h1 : ($sem === '2' ? $h2 : $year);
            $c = $con[$r->sid] ?? null;
            $cd = $c ? ($sem === '1' ? $c->hk1 : ($sem === '2' ? $c->hk2 : $c->year_result)) : null;
            $t = $att[$r->sid] ?? null;
            $out[(int) $r->sid] = ['id' => (int) $r->sid, 'code' => $r->code, 'name' => $r->full_name, 'gender' => $r->gender, 'cid' => (int) $r->cid, 'cname' => $r->cname, 'grade' => (int) $r->grade,
                'hk1' => $h1, 'hk2' => $h2, 'avg' => $a, 'rank' => self::classify($a), 'conduct' => $cd,
                'abs_u' => $t ? (int) $t->u : 0, 'abs_e' => $t ? (int) $t->e : 0, 'late' => $t ? (int) $t->l : 0, 'att_n' => $t ? (int) $t->n : 0];
        }
        return $out;
    }

    private function filter(array $ds, ?int $grade, ?int $classId): array
    {
        return array_filter($ds, fn ($s) => (! $grade || $s['grade'] === $grade) && (! $classId || $s['cid'] === $classId));
    }

    private function sem(?string $s): string { return in_array($s, ['1', '2'], true) ? $s : 'year'; }

    /** Tổng hợp một nhóm học sinh. */
    private function summarize(array $list): array
    {
        $n = count($list);
        $ranks = array_fill_keys(self::RANKS, 0); $con = array_fill_keys(self::CONDUCT, 0);
        $sum = 0; $cnt = 0; $u = 0; $present = 0; $total = 0; $male = 0;
        foreach ($list as $s) {
            if ($s['rank']) { $ranks[$s['rank']]++; $sum += $s['avg']; $cnt++; }
            if ($s['conduct'] && isset($con[$s['conduct']])) $con[$s['conduct']]++;
            $u += $s['abs_u']; $total += $s['att_n']; $present += $s['att_n'] - $s['abs_u'] - $s['abs_e']; if ($s['gender'] === 'Nam') $male++;
        }
        $p = fn ($x, $d) => $d ? round($x * 100 / $d, 1) : 0;
        return ['students' => $n, 'male' => $male, 'female' => $n - $male, 'avg' => $cnt ? round($sum / $cnt, 2) : null, 'ranks' => $ranks, 'conduct' => $con,
            'pct_good' => $p($ranks['Giỏi'] + $ranks['Khá'], $cnt), 'pct_weak' => $p($ranks['Yếu'] + $ranks['Kém'], $cnt), 'pct_conduct_good' => $p($con['Tốt'], array_sum($con)),
            'abs_unexcused' => $u, 'att_rate' => $total ? round($present * 100 / $total, 1) : null];
    }

    // ───────── Meta ─────────
    public function meta(): array
    {
        $y = $this->year();
        $classes = DB::table('sm_classes as c')->leftJoin('sm_teachers as t', 't.id', '=', 'c.homeroom_teacher_id')->where('c.school_year_id', $y->id)->orderBy('c.grade')->orderBy('c.name')
            ->get(['c.id', 'c.name', 'c.grade', 't.full_name as teacher'])->map(fn ($c) => ['id' => (int) $c->id, 'name' => $c->name, 'grade' => (int) $c->grade, 'teacher' => $c->teacher])->all();
        return ['year' => ['id' => (int) $y->id, 'label' => $y->label], 'classes' => $classes, 'thresholds' => ['absent' => self::ABSENT_LIMIT, 'drop' => self::DROP_LIMIT]];
    }

    // ───────── Tổng quan ─────────
    public function overview(?string $semester, ?int $grade, ?int $classId): array
    {
        self::ensureSchema();
        $y = $this->year(); $sem = $this->sem($semester);
        $ds = $this->dataset((int) $y->id, $sem);
        $list = $this->filter($ds, $grade, $classId);
        $all = $this->summarize($list);
        $byGrade = [];
        foreach ([10, 11, 12] as $g) {
            $gl = array_filter($list, fn ($s) => $s['grade'] === $g);
            if (! $gl) continue;
            $h1 = array_filter(array_column($gl, 'hk1'), fn ($v) => $v !== null); $h2 = array_filter(array_column($gl, 'hk2'), fn ($v) => $v !== null);
            $byGrade[] = ['grade' => $g] + $this->summarize($gl) + ['hk1' => $h1 ? round(array_sum($h1) / count($h1), 2) : null, 'hk2' => $h2 ? round(array_sum($h2) / count($h2), 2) : null];
        }
        $att = $this->attentionList($list);
        $open = (int) DB::table('sm_rp_followups')->where('school_year_id', $y->id)->where('status', 'open')->count();
        return ['year' => $y->label, 'semester' => $sem, 'summary' => $all, 'by_grade' => $byGrade, 'attention_count' => count($att), 'followups_open' => $open];
    }

    // ───────── Theo lớp ─────────
    public function classes(?string $semester, ?int $grade): array
    {
        $y = $this->year(); $sem = $this->sem($semester);
        $ds = $this->filter($this->dataset((int) $y->id, $sem), $grade, null);
        $teachers = DB::table('sm_classes as c')->leftJoin('sm_teachers as t', 't.id', '=', 'c.homeroom_teacher_id')->where('c.school_year_id', $y->id)->pluck('t.full_name', 'c.id');
        $by = [];
        foreach ($ds as $s) $by[$s['cid']][] = $s;
        $rows = [];
        foreach ($by as $cid => $list) {
            $rows[] = ['id' => $cid, 'name' => $list[0]['cname'], 'grade' => $list[0]['grade'], 'teacher' => $teachers[$cid] ?? null] + $this->summarize($list);
        }
        usort($rows, fn ($a, $b) => [$a['grade'], $a['name']] <=> [$b['grade'], $b['name']]);
        return ['semester' => $sem, 'items' => $rows];
    }

    public function classDetail(int $classId, ?string $semester): array
    {
        $y = $this->year(); $sem = $this->sem($semester);
        $cl = DB::table('sm_classes as c')->leftJoin('sm_teachers as t', 't.id', '=', 'c.homeroom_teacher_id')->where('c.id', $classId)->where('c.school_year_id', $y->id)->first(['c.id', 'c.name', 'c.grade', 't.full_name as teacher']);
        if (! $cl) abort(404, 'Không tìm thấy lớp trong năm học hiện tại.');
        $list = array_values($this->filter($this->dataset((int) $y->id, $sem), null, $classId));
        usort($list, fn ($a, $b) => ($b['avg'] ?? -1) <=> ($a['avg'] ?? -1));
        foreach ($list as $i => &$s) $s['pos'] = $i + 1; unset($s);
        $semFilter = $sem === 'year' ? '' : ' AND g.semester = ' . (int) $sem;
        $subj = DB::select("SELECT sj.id, sj.name, AVG(g.tbm) a FROM sm_grades g JOIN sm_subjects sj ON sj.id = g.subject_id WHERE g.class_id = ? AND g.school_year_id = ? AND sj.kind <> 'pass' AND g.tbm IS NOT NULL $semFilter GROUP BY sj.id, sj.name, sj.sort_order ORDER BY sj.sort_order", [$classId, $y->id]);
        return ['class' => ['id' => (int) $cl->id, 'name' => $cl->name, 'grade' => (int) $cl->grade, 'teacher' => $cl->teacher], 'summary' => $this->summarize($list), 'students' => $list,
            'subjects' => array_map(fn ($r) => ['id' => (int) $r->id, 'name' => $r->name, 'avg' => round((float) $r->a, 2)], $subj)];
    }

    // ───────── Theo môn (heatmap lớp × môn) ─────────
    public function subjects(?string $semester, ?int $grade): array
    {
        $y = $this->year(); $sem = $this->sem($semester);
        $semFilter = $sem === 'year' ? '' : ' AND g.semester = ' . (int) $sem;
        $subjects = DB::table('sm_subjects')->where('kind', '<>', 'pass')->where('status', 'active')->orderBy('sort_order')->get(['id', 'name'])->map(fn ($s) => ['id' => (int) $s->id, 'name' => $s->name])->all();
        $cells = DB::select("SELECT g.class_id cid, g.subject_id sid, AVG(g.tbm) a FROM sm_grades g JOIN sm_subjects sj ON sj.id = g.subject_id
            WHERE g.school_year_id = ? AND sj.kind <> 'pass' AND g.tbm IS NOT NULL $semFilter GROUP BY g.class_id, g.subject_id", [$y->id]);
        $map = [];
        foreach ($cells as $c) $map[$c->cid][$c->sid] = round((float) $c->a, 2);
        $classes = DB::table('sm_classes')->where('school_year_id', $y->id)->when($grade, fn ($q) => $q->where('grade', $grade))->orderBy('grade')->orderBy('name')->get(['id', 'name', 'grade']);
        $rows = []; $colSum = []; $colN = [];
        foreach ($classes as $c) {
            $vals = [];
            foreach ($subjects as $s) { $v = $map[$c->id][$s['id']] ?? null; $vals[$s['id']] = $v; if ($v !== null) { $colSum[$s['id']] = ($colSum[$s['id']] ?? 0) + $v; $colN[$s['id']] = ($colN[$s['id']] ?? 0) + 1; } }
            $nn = array_filter($vals, fn ($v) => $v !== null);
            $rows[] = ['id' => (int) $c->id, 'name' => $c->name, 'grade' => (int) $c->grade, 'values' => $vals, 'avg' => $nn ? round(array_sum($nn) / count($nn), 2) : null];
        }
        $totals = []; foreach ($subjects as $s) $totals[$s['id']] = isset($colN[$s['id']]) ? round($colSum[$s['id']] / $colN[$s['id']], 2) : null;
        return ['semester' => $sem, 'subjects' => $subjects, 'rows' => $rows, 'totals' => $totals];
    }

    // ───────── Học sinh cần quan tâm ─────────
    private function attentionList(array $list): array
    {
        $out = [];
        foreach ($list as $s) {
            $r = [];
            if (in_array($s['rank'], ['Yếu', 'Kém'], true)) $r[] = ['code' => 'rank', 'level' => $s['rank'] === 'Kém' ? 3 : 2, 'text' => "Học lực {$s['rank']} (TB {$s['avg']})"];
            if ($s['conduct'] === 'Chưa đạt') $r[] = ['code' => 'conduct', 'level' => 3, 'text' => 'Hạnh kiểm chưa đạt'];
            if ($s['hk1'] !== null && $s['hk2'] !== null && $s['hk2'] - $s['hk1'] <= -self::DROP_LIMIT) $r[] = ['code' => 'drop', 'level' => 2, 'text' => 'Điểm giảm ' . number_format($s['hk1'] - $s['hk2'], 2) . ' từ HK1 sang HK2'];
            if ($s['abs_u'] >= self::ABSENT_LIMIT) $r[] = ['code' => 'absent', 'level' => $s['abs_u'] >= 15 ? 3 : 1, 'text' => "Vắng không phép {$s['abs_u']} buổi"];
            if ($r) $out[] = $s + ['reasons' => $r, 'score' => array_sum(array_column($r, 'level'))];
        }
        usort($out, fn ($a, $b) => $b['score'] <=> $a['score'] ?: ($a['avg'] ?? 99) <=> ($b['avg'] ?? 99));
        return $out;
    }

    public function attention(?string $semester, ?int $grade, ?int $classId, ?string $reason, ?string $q, int $page, int $per): array
    {
        self::ensureSchema();
        $y = $this->year(); $sem = $this->sem($semester);
        $list = $this->attentionList($this->filter($this->dataset((int) $y->id, $sem), $grade, $classId));
        if ($reason) $list = array_values(array_filter($list, fn ($s) => in_array($reason, array_column($s['reasons'], 'code'), true)));
        if ($q) { $k = mb_strtolower(trim($q)); $list = array_values(array_filter($list, fn ($s) => str_contains(mb_strtolower($s['name'] . ' ' . $s['code']), $k))); }
        $counts = ['rank' => 0, 'conduct' => 0, 'drop' => 0, 'absent' => 0];
        foreach ($list as $s) foreach ($s['reasons'] as $r) $counts[$r['code']]++;
        $total = count($list);
        $items = array_slice($list, ($page - 1) * $per, $per);
        $ids = array_column($items, 'id');
        $fu = $ids ? DB::table('sm_rp_followups')->whereIn('student_id', $ids)->where('school_year_id', $y->id)->orderByDesc('id')->get() : collect();
        $byStu = [];
        foreach ($fu as $f) $byStu[$f->student_id][] = ['id' => (int) $f->id, 'note' => $f->note, 'status' => $f->status, 'created_by' => $f->created_by, 'created_at' => $f->created_at, 'closed_by' => $f->closed_by, 'closed_at' => $f->closed_at];
        foreach ($items as &$it) $it['followups'] = $byStu[$it['id']] ?? []; unset($it);
        return ['items' => $items, 'counts' => $counts, 'meta' => ['total' => $total, 'page' => $page, 'pages' => max(1, (int) ceil($total / $per)), 'per' => $per]];
    }

    public function followAdd(int $studentId, string $note, ?string $staff): int
    {
        self::ensureSchema();
        $y = $this->year();
        if (! DB::table('sm_enrollments')->where('student_id', $studentId)->where('school_year_id', $y->id)->exists()) abort(422, 'Học sinh không có trong năm học hiện tại.');
        return (int) DB::table('sm_rp_followups')->insertGetId(['student_id' => $studentId, 'school_year_id' => $y->id, 'note' => $note, 'status' => 'open', 'created_by' => $staff, 'created_at' => now()]);
    }

    public function followDone(int $id, ?string $staff): void
    {
        $f = DB::table('sm_rp_followups')->find($id);
        if (! $f) abort(404, 'Không tìm thấy ghi chú theo dõi.');
        if ($f->status === 'done') abort(422, 'Ghi chú này đã hoàn tất.');
        DB::table('sm_rp_followups')->where('id', $id)->update(['status' => 'done', 'closed_by' => $staff, 'closed_at' => now()]);
    }

    public function followDelete(int $id): void { DB::table('sm_rp_followups')->where('id', $id)->delete(); }

    // ───────── Xếp hạng ─────────
    public function ranking(?string $semester, ?int $grade): array
    {
        $y = $this->year(); $sem = $this->sem($semester);
        $ds = $this->filter($this->dataset((int) $y->id, $sem), $grade, null);
        $stu = array_values(array_filter($ds, fn ($s) => $s['avg'] !== null));
        usort($stu, fn ($a, $b) => $b['avg'] <=> $a['avg']);
        $top = array_map(fn ($s) => ['id' => $s['id'], 'code' => $s['code'], 'name' => $s['name'], 'cname' => $s['cname'], 'grade' => $s['grade'], 'avg' => $s['avg'], 'conduct' => $s['conduct']], array_slice($stu, 0, 15));
        $cls = $this->classes($semester, $grade)['items'];
        usort($cls, fn ($a, $b) => ($b['avg'] ?? 0) <=> ($a['avg'] ?? 0));
        return ['semester' => $sem, 'top_students' => $top, 'top_classes' => array_map(fn ($c) => ['id' => $c['id'], 'name' => $c['name'], 'grade' => $c['grade'], 'teacher' => $c['teacher'], 'avg' => $c['avg'], 'pct_good' => $c['pct_good'], 'students' => $c['students']], $cls)];
    }
}
