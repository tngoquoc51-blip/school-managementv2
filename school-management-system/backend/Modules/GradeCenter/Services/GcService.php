<?php

namespace Modules\GradeCenter\Services;

use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;

/**
 * Lõi nghiệp vụ Quản lý điểm: cấu hình, công thức TBM, xếp loại, khóa/mở điểm,
 * ghi điểm có lịch sử, phân tích toàn trường.
 */
class GcService
{
    public const FIELDS = ['tx1', 'tx2', 'tx3', 'tx4', 'gk', 'ck'];
    public const LEVELS = ['Giỏi', 'Khá', 'Trung bình', 'Yếu', 'Kém'];
    private static ?array $cfg = null;

    // ---------- cấu hình ----------
    public static function settings(): array
    {
        if (self::$cfg !== null) return self::$cfg;
        $d = ['gioi_avg' => 8.0, 'gioi_min' => 6.5, 'kha_avg' => 6.5, 'kha_min' => 5.0, 'tb_avg' => 5.0, 'tb_min' => 3.5,
            'yeu_avg' => 3.5, 'yeu_min' => 2.0, 'pass_line' => 5.0, 'hk2_weight' => 2, 'default_tx_count' => 4, 'remind_days' => 3];
        try {
            foreach (DB::table('gc_settings')->get() as $r) $d[$r->skey] = (float) $r->svalue;
        } catch (\Throwable $e) {}
        return self::$cfg = $d;
    }

    public static function resetSettings(): void { self::$cfg = null; }

    public static function round1(float $v): float { return floor($v * 10 + 0.5 + 1e-9) / 10; }

    // ---------- ngữ cảnh năm học / học kỳ ----------
    public static function ctx(Request $r): array
    {
        $yid = (int) $r->query('year_id', $r->input('year_id', 0));
        if (! $yid) $yid = (int) (DB::table('sm_school_years')->where('is_current', 1)->value('id') ?: DB::table('sm_school_years')->max('id'));
        $year = DB::table('sm_school_years')->where('id', $yid)->first();
        $sem = $r->query('semester', $r->input('semester', null));
        if ($sem === null || $sem === '') {
            $sem = (int) (DB::table('sm_semesters')->where('school_year_id', $yid)->where('is_current', 1)->value('code') ?: 1);
        }
        return ['year_id' => $yid, 'year' => $year ? $year->label : '', 'sem' => (int) $sem];
    }

    // ---------- danh mục ----------
    public static function subjects(): array
    {
        $out = [];
        foreach (DB::table('sm_subjects')->orderBy('sort_order')->get() as $s) {
            $out[(int) $s->id] = ['id' => (int) $s->id, 'code' => $s->code, 'name' => $s->name, 'kind' => $s->kind, 'color' => $s->color, 'sort' => (int) $s->sort_order];
        }
        return $out;
    }

    public static function classes(int $yearId): array
    {
        $rows = DB::table('sm_classes as c')->leftJoin('sm_teachers as t', 't.id', '=', 'c.homeroom_teacher_id')
            ->where('c.school_year_id', $yearId)->orderBy('c.grade')->orderBy('c.name')
            ->get(['c.id', 'c.grade', 'c.name', 'c.homeroom_teacher_id', 't.full_name as homeroom', 'c.room']);
        $cnt = DB::table('sm_enrollments')->where('school_year_id', $yearId)->select('class_id', DB::raw('COUNT(*) n'))->groupBy('class_id')->pluck('n', 'class_id');
        $out = [];
        foreach ($rows as $c) {
            $out[(int) $c->id] = ['id' => (int) $c->id, 'grade' => (int) $c->grade, 'name' => $c->name, 'homeroom_id' => $c->homeroom_teacher_id ? (int) $c->homeroom_teacher_id : null,
                'homeroom' => $c->homeroom, 'room' => $c->room, 'students' => (int) ($cnt[$c->id] ?? 0)];
        }
        return $out;
    }

    /** subject_id => [teacher_id, teacher] cho một lớp */
    public static function classSubjects(int $classId): array
    {
        $rows = DB::table('sm_class_subjects as cs')->join('sm_subjects as s', 's.id', '=', 'cs.subject_id')
            ->leftJoin('sm_teachers as t', 't.id', '=', 'cs.teacher_id')->where('cs.class_id', $classId)->orderBy('s.sort_order')
            ->get(['cs.subject_id', 'cs.teacher_id', 't.full_name as teacher', 's.name', 's.kind', 's.code', 's.color']);
        $out = [];
        foreach ($rows as $r) $out[(int) $r->subject_id] = ['subject_id' => (int) $r->subject_id, 'teacher_id' => (int) $r->teacher_id, 'teacher' => $r->teacher, 'name' => $r->name, 'kind' => $r->kind, 'code' => $r->code, 'color' => $r->color];
        return $out;
    }

    /** [subject_id][grade] => cấu hình cột điểm / hệ số */
    public static function curriculum(): array
    {
        $out = [];
        foreach (DB::table('sm_subject_curriculum')->get() as $r) {
            $out[(int) $r->subject_id][(int) $r->grade] = ['tx_count' => (int) $r->tx_count, 'w_tx' => (int) $r->w_tx, 'w_gk' => (int) $r->w_gk, 'w_ck' => (int) $r->w_ck];
        }
        return $out;
    }

    public static function cur(array $curr, int $subjectId, int $grade): array
    {
        return $curr[$subjectId][$grade] ?? ['tx_count' => (int) self::settings()['default_tx_count'], 'w_tx' => 1, 'w_gk' => 2, 'w_ck' => 3];
    }

    // ---------- công thức ----------
    /** TBM = (hs_tx×ΣTX + hs_gk×GK + hs_ck×CK) / (hs_tx×n_tx + hs_gk + hs_ck). Chỉ tính khi đủ GK + CK và ≥1 TX. */
    public static function calcTbm(array $g, array $cur): ?float
    {
        $tx = [];
        foreach (['tx1', 'tx2', 'tx3', 'tx4'] as $f) if (isset($g[$f]) && $g[$f] !== null && $g[$f] !== '') $tx[] = (float) $g[$f];
        if (! count($tx)) return null;
        if (! isset($g['gk'], $g['ck']) || $g['gk'] === null || $g['ck'] === null || $g['gk'] === '' || $g['ck'] === '') return null;
        $num = $cur['w_tx'] * array_sum($tx) + $cur['w_gk'] * (float) $g['gk'] + $cur['w_ck'] * (float) $g['ck'];
        $den = $cur['w_tx'] * count($tx) + $cur['w_gk'] + $cur['w_ck'];
        return self::round1($num / $den);
    }

    public static function level(?float $avg, ?float $min): ?string
    {
        if ($avg === null) return null;
        $s = self::settings();
        $min = $min ?? 10.0;
        if ($avg >= $s['gioi_avg'] && $min >= $s['gioi_min']) return 'Giỏi';
        if ($avg >= $s['kha_avg'] && $min >= $s['kha_min']) return 'Khá';
        if ($avg >= $s['tb_avg'] && $min >= $s['tb_min']) return 'Trung bình';
        if ($avg >= $s['yeu_avg'] && $min >= $s['yeu_min']) return 'Yếu';
        return 'Kém';
    }

    public static function parseVal($v, ?string &$err = null): ?float
    {
        if ($v === null || $v === '') return null;
        if (is_string($v)) $v = str_replace(',', '.', trim($v));
        if (! is_numeric($v)) { $err = 'Điểm không hợp lệ'; return null; }
        $f = (float) $v;
        if ($f < 0 || $f > 10) { $err = 'Điểm phải từ 0 đến 10'; return null; }
        return self::round1($f);
    }

    /** Khóa sắp xếp tên Việt: theo tên (từ cuối) rồi họ + đệm */
    public static function viKey(string $name): string
    {
        $n = mb_strtolower(trim($name));
        $map = ['a' => 'àáạảãâầấậẩẫăằắặẳẵ', 'e' => 'èéẹẻẽêềếệểễ', 'i' => 'ìíịỉĩ', 'o' => 'òóọỏõôồốộổỗơờớợởỡ', 'u' => 'ùúụủũưừứựửữ', 'y' => 'ỳýỵỷỹ', 'd' => 'đ'];
        foreach ($map as $b => $chars) $n = preg_replace('/[' . $chars . ']/u', $b, $n);
        $parts = preg_split('/\s+/', $n);
        $last = array_pop($parts);
        return $last . ' ' . implode(' ', $parts);
    }

    public static function sortStudents(array &$rows): void
    {
        usort($rows, fn ($a, $b) => strcmp(self::viKey($a['name']), self::viKey($b['name'])));
    }

    // ---------- khóa / mở điểm ----------
    public static function windowRow(int $yearId, int $sem): ?object
    {
        return DB::table('sm_grade_windows')->where('school_year_id', $yearId)->where('semester', $sem)->first() ?: null;
    }

    public static function windowOpen(?object $w): bool
    {
        if (! $w || $w->status !== 'open') return false;
        return ! $w->closes_at || strtotime($w->closes_at) > time();
    }

    /** Trả về [mở?, lý do/nguồn] cho 1 lớp-môn */
    public static function canEdit(int $yearId, int $sem, int $classId, ?int $subjectId): array
    {
        $w = self::windowRow($yearId, $sem);
        if (self::windowOpen($w)) return [true, 'window'];
        if ($w) {
            $q = DB::table('sm_grade_window_exceptions')->where('window_id', $w->id)->where('class_id', $classId)
                ->where(fn ($x) => $x->whereNull('subject_id')->orWhere('subject_id', $subjectId))
                ->where(fn ($x) => $x->whereNull('expires_at')->orWhere('expires_at', '>', now()));
            if ($q->exists()) return [true, 'exception'];
        }
        return [false, $w ? 'closed' : 'none'];
    }

    // ---------- ghi nhật ký ----------
    public static function log(array $ctx, ?Actor $a, array $d): void
    {
        DB::table('gc_history')->insert(array_merge([
            'school_year_id' => $ctx['year_id'], 'semester' => $ctx['sem'], 'action' => 'edit',
            'actor_id' => $a?->id, 'actor_name' => $a?->name, 'created_at' => now(),
        ], $d));
    }

    public static function activity(array $ctx, ?Actor $a, string $action, string $detail): void
    {
        try {
            DB::table('sm_grade_activity')->insert(['school_year_id' => $ctx['year_id'], 'semester' => $ctx['sem'], 'user_id' => $a?->id,
                'action' => $action, 'detail' => mb_substr($detail, 0, 500), 'created_at' => now()]);
        } catch (\Throwable $e) {}
    }

    /**
     * Ghi/cập nhật 1 dòng điểm, tự tính TBM, ghi lịch sử từng ô thay đổi.
     * @return array danh sách thay đổi [field, old, new]
     */
    public static function upsertGrade(array $ctx, int $classId, int $studentId, int $subjectId, int $teacherId, array $vals, array $cur, string $kind, ?Actor $a, ?string $reason, string $action = 'edit'): array
    {
        $row = DB::table('sm_grades')->where('student_id', $studentId)->where('school_year_id', $ctx['year_id'])
            ->where('semester', $ctx['sem'])->where('subject_id', $subjectId)->first();
        $old = $row ? (array) $row : [];
        $new = [];
        foreach (self::FIELDS as $f) $new[$f] = array_key_exists($f, $vals) ? $vals[$f] : ($old[$f] ?? null);
        $assess = array_key_exists('assessment', $vals) ? $vals['assessment'] : ($old['assessment'] ?? null);
        if ($kind === 'pass') { foreach (self::FIELDS as $f) $new[$f] = null; $tbm = null; }
        else { $assess = null; $tbm = self::calcTbm($new, $cur); }

        $changes = [];
        foreach (array_merge(self::FIELDS, ['tbm', 'assessment']) as $f) {
            $o = $old[$f] ?? null;
            $n = $f === 'tbm' ? $tbm : ($f === 'assessment' ? $assess : $new[$f]);
            if ($o !== null && is_numeric($o)) $o = (float) $o;
            if ($n !== null && is_numeric($n)) $n = (float) $n;
            if ($o !== $n) $changes[] = [$f, $o, $n];
        }
        if (! $changes) return [];

        $data = array_merge($new, ['tbm' => $tbm, 'assessment' => $assess, 'class_id' => $classId, 'teacher_id' => $teacherId, 'updated_at' => now()]);
        if ($row) DB::table('sm_grades')->where('id', $row->id)->update($data);
        else DB::table('sm_grades')->insert(array_merge($data, ['student_id' => $studentId, 'school_year_id' => $ctx['year_id'], 'semester' => $ctx['sem'], 'subject_id' => $subjectId]));

        foreach ($changes as [$f, $o, $n]) {
            if ($f === 'tbm') continue; // TBM là hệ quả, không ghi từng dòng
            self::log($ctx, $a, ['class_id' => $classId, 'student_id' => $studentId, 'subject_id' => $subjectId, 'field' => $f,
                'old_value' => $o === null ? null : (string) $o, 'new_value' => $n === null ? null : (string) $n, 'action' => $action, 'reason' => $reason]);
        }
        return $changes;
    }

    // ---------- phân tích ----------
    /**
     * Phân tích điểm theo học sinh. $sem = 1|2 hoặc 0 (cả năm).
     * @return array ['students'=>[id=>stat], 'classes'=>..., 'subjects'=>...]
     */
    public static function analyze(int $yearId, int $sem, ?array $classIds = null): array
    {
        $subjects = self::subjects();
        $classes = self::classes($yearId);
        $w2 = (float) self::settings()['hk2_weight'];

        $eq = DB::table('sm_enrollments as e')->join('sm_students as s', 's.id', '=', 'e.student_id')->where('e.school_year_id', $yearId);
        if ($classIds !== null) $eq->whereIn('e.class_id', $classIds ?: [0]);
        $stu = [];
        foreach ($eq->get(['s.id', 's.code', 's.full_name', 's.gender', 'e.class_id']) as $s) {
            $stu[(int) $s->id] = ['id' => (int) $s->id, 'code' => $s->code, 'name' => $s->full_name, 'gender' => $s->gender, 'class_id' => (int) $s->class_id,
                'class' => $classes[(int) $s->class_id]['name'] ?? '', 'grade' => $classes[(int) $s->class_id]['grade'] ?? 0, 'cells' => []];
        }

        // môn học theo lớp
        $csq = DB::table('sm_class_subjects');
        if ($classIds !== null) $csq->whereIn('class_id', $classIds ?: [0]);
        $csub = [];
        foreach ($csq->get(['class_id', 'subject_id']) as $r) $csub[(int) $r->class_id][] = (int) $r->subject_id;

        $gq = DB::table('sm_grades')->where('school_year_id', $yearId);
        if ($sem > 0) $gq->where('semester', $sem);
        if ($classIds !== null && count($stu) < 2000) $gq->whereIn('student_id', array_keys($stu) ?: [0]);
        $raw = [];
        foreach ($gq->get(['student_id', 'semester', 'subject_id', 'tx1', 'tx2', 'tx3', 'tx4', 'gk', 'ck', 'tbm', 'assessment']) as $g) {
            if (! isset($stu[(int) $g->student_id])) continue;
            $raw[(int) $g->student_id][(int) $g->subject_id][(int) $g->semester] = $g;
        }

        foreach ($stu as $sid => &$st) {
            $expectedScore = 0; $expectedPass = 0; $vals = []; $passFail = 0; $filled = 0; $expected = 0;
            foreach ($csub[$st['class_id']] ?? [] as $subId) {
                $sub = $subjects[$subId] ?? null; if (! $sub) continue;
                $expected++;
                $kind = $sub['kind'];
                $kind === 'pass' ? $expectedPass++ : $expectedScore++;
                $r = $raw[$sid][$subId] ?? [];
                $cell = ['subject_id' => $subId, 'kind' => $kind, 'tbm' => null, 'assessment' => null, 'state' => 'empty'];
                if ($sem > 0) {
                    $g = $r[$sem] ?? null;
                    if ($g) {
                        if ($kind === 'pass') { $cell['assessment'] = $g->assessment; $cell['state'] = $g->assessment ? 'full' : 'empty'; }
                        else {
                            $cell['tbm'] = $g->tbm !== null ? (float) $g->tbm : null;
                            $any = false; foreach (self::FIELDS as $f) if ($g->$f !== null) $any = true;
                            $cell['state'] = $g->tbm !== null ? 'full' : ($any ? 'partial' : 'empty');
                        }
                    }
                } else {
                    $a1 = $r[1] ?? null; $a2 = $r[2] ?? null;
                    if ($kind === 'pass') {
                        if ($a1 && $a2 && $a1->assessment && $a2->assessment) { $cell['assessment'] = ($a1->assessment === 'Đạt' && $a2->assessment === 'Đạt') ? 'Đạt' : 'Chưa đạt'; $cell['state'] = 'full'; }
                    } elseif ($a1 && $a2 && $a1->tbm !== null && $a2->tbm !== null) {
                        $cell['tbm'] = self::round1(((float) $a1->tbm + $w2 * (float) $a2->tbm) / (1 + $w2)); $cell['state'] = 'full';
                    } elseif (($a1 && $a1->tbm !== null) || ($a2 && $a2->tbm !== null)) $cell['state'] = 'partial';
                }
                if ($cell['state'] === 'full') $filled++;
                if ($cell['tbm'] !== null) $vals[] = $cell['tbm'];
                if ($cell['assessment'] === 'Chưa đạt') $passFail++;
                $st['cells'][$subId] = $cell;
            }
            $st['expected'] = $expected; $st['filled'] = $filled;
            $st['avg'] = count($vals) ? self::round1(array_sum($vals) / count($vals)) : null;
            $st['min'] = count($vals) ? min($vals) : null;
            $st['complete'] = $expected > 0 && $filled === $expected;
            $st['level'] = ($st['complete'] && $st['avg'] !== null) ? self::level($st['avg'], $st['min']) : null;
            if ($st['level'] && $passFail && in_array($st['level'], ['Giỏi', 'Khá'], true)) $st['level'] = 'Trung bình';
            $st['pass_fail'] = $passFail;
            $st['weak'] = count(array_filter($vals, fn ($v) => $v < self::settings()['pass_line']));
        }
        unset($st);
        return ['students' => $stu, 'classes' => $classes, 'subjects' => $subjects, 'class_subjects' => $csub];
    }

    /** Gán hạng (đồng hạng kiểu 1,2,2,4) theo mảng id đã lọc */
    public static function rankAssign(array &$rows): void
    {
        usort($rows, fn ($a, $b) => ($b['avg'] ?? -1) <=> ($a['avg'] ?? -1) ?: strcmp(self::viKey($a['name']), self::viKey($b['name'])));
        $rank = 0; $i = 0; $prev = null;
        foreach ($rows as &$r) {
            $i++;
            if ($r['avg'] === null) { $r['rank'] = null; continue; }
            if ($prev === null || $r['avg'] !== $prev) { $rank = $i; $prev = $r['avg']; }
            $r['rank'] = $rank;
        }
    }

    public static function csv(string $name, array $head, array $rows)
    {
        $esc = fn ($v) => '"' . str_replace('"', '""', (string) ($v ?? '')) . '"';
        $out = "\xEF\xBB\xBF" . implode(',', array_map($esc, $head)) . "\r\n";
        foreach ($rows as $r) $out .= implode(',', array_map($esc, $r)) . "\r\n";
        return response($out, 200, ['Content-Type' => 'text/csv; charset=UTF-8', 'Content-Disposition' => 'attachment; filename="' . $name . '"']);
    }

    public static function actor(Request $r): ?Actor { return $r->attributes->get('gc_actor'); }
}
