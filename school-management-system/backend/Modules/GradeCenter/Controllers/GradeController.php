<?php

namespace Modules\GradeCenter\Controllers;

use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Routing\Controller;
use Illuminate\Support\Facades\DB;
use Modules\GradeCenter\Services\GcService as G;

class GradeController extends Controller
{
    private function ok($data = [], $extra = []): JsonResponse { return response()->json(array_merge(['success' => true, 'data' => $data], $extra)); }
    private function fail(string $m, int $c = 422, array $x = []): JsonResponse { return response()->json(array_merge(['success' => false, 'message' => $m], $x), $c); }

    // ===== Danh mục + ngữ cảnh =====
    public function meta(Request $r)
    {
        $ctx = G::ctx($r);
        $years = DB::table('sm_school_years')->orderByDesc('id')->get(['id', 'label', 'is_current'])
            ->map(fn ($y) => ['id' => (int) $y->id, 'label' => $y->label, 'current' => (bool) $y->is_current]);
        $classes = array_values(G::classes($ctx['year_id']));
        $w = G::windowRow($ctx['year_id'], $ctx['sem']);
        $a = G::actor($r);
        return $this->ok([
            'ctx' => $ctx, 'years' => $years, 'classes' => $classes, 'subjects' => array_values(G::subjects()),
            'settings' => G::settings(),
            'window' => ['open' => G::windowOpen($w), 'status' => $w->status ?? 'none', 'closes_at' => $w->closes_at ?? null],
            'levels' => G::LEVELS,
            'actor' => ['id' => $a->id, 'name' => $a->name, 'roles' => $a->roles, 'can_decide' => $a->hasAnyRole(['principal', 'vice_principal', 'super_admin', 'admin'])],
        ]);
    }

    // ===== Tổng quan =====
    public function overview(Request $r)
    {
        $ctx = G::ctx($r);
        $A = G::analyze($ctx['year_id'], $ctx['sem']);
        $stu = $A['students']; $classes = $A['classes']; $subjects = $A['subjects'];
        $lv = array_fill_keys(G::LEVELS, 0); $lv['Chưa đủ điểm'] = 0;
        $avgs = [];
        $byClass = []; $byGrade = []; $bySub = [];
        foreach ($classes as $c) {
            $byClass[$c['id']] = ['id' => $c['id'], 'name' => $c['name'], 'grade' => $c['grade'], 'homeroom' => $c['homeroom'], 'students' => 0, 'sum' => 0, 'n' => 0, 'filled' => 0, 'expected' => 0] + array_fill_keys(G::LEVELS, 0);
            $byGrade[$c['grade']] ??= ['grade' => $c['grade'], 'students' => 0, 'sum' => 0, 'n' => 0] + array_fill_keys(G::LEVELS, 0);
        }
        foreach ($subjects as $s) $bySub[$s['id']] = ['id' => $s['id'], 'name' => $s['name'], 'kind' => $s['kind'], 'color' => $s['color'], 'sum' => 0, 'n' => 0, 'pass' => 0, 'filled' => 0, 'expected' => 0, 'b' => [0, 0, 0, 0, 0]];
        $totExp = 0; $totFill = 0; $weak = 0; $top = [];
        foreach ($stu as $st) {
            $cid = $st['class_id']; $g = $st['grade'];
            if (! isset($byClass[$cid])) continue;
            $byClass[$cid]['students']++; $byGrade[$g]['students']++;
            $byClass[$cid]['filled'] += $st['filled']; $byClass[$cid]['expected'] += $st['expected'];
            $totExp += $st['expected']; $totFill += $st['filled'];
            if ($st['avg'] !== null) { $avgs[] = $st['avg']; $byClass[$cid]['sum'] += $st['avg']; $byClass[$cid]['n']++; $byGrade[$g]['sum'] += $st['avg']; $byGrade[$g]['n']++; }
            if ($st['level']) { $lv[$st['level']]++; $byClass[$cid][$st['level']]++; $byGrade[$g][$st['level']]++; if (in_array($st['level'], ['Yếu', 'Kém'])) $weak++; }
            else $lv['Chưa đủ điểm']++;
            if ($st['complete'] && $st['avg'] !== null) $top[] = ['id' => $st['id'], 'name' => $st['name'], 'class' => $st['class'], 'avg' => $st['avg'], 'level' => $st['level'], 'code' => $st['code']];
            foreach ($st['cells'] as $sid => $c) {
                if (! isset($bySub[$sid])) continue;
                $bySub[$sid]['expected']++;
                if ($c['state'] === 'full') $bySub[$sid]['filled']++;
                if ($c['tbm'] !== null) {
                    $v = $c['tbm']; $bySub[$sid]['sum'] += $v; $bySub[$sid]['n']++; if ($v >= 5) $bySub[$sid]['pass']++;
                    $bySub[$sid]['b'][$v < 3.5 ? 0 : ($v < 5 ? 1 : ($v < 6.5 ? 2 : ($v < 8 ? 3 : 4)))]++;
                } elseif ($c['assessment'] === 'Đạt') { $bySub[$sid]['pass']++; $bySub[$sid]['n']++; }
                elseif ($c['assessment'] === 'Chưa đạt') $bySub[$sid]['n']++;
            }
        }
        usort($top, fn ($a, $b) => $b['avg'] <=> $a['avg'] ?: strcmp(G::viKey($a['name']), G::viKey($b['name'])));
        $fmt = function ($row) {
            $row['avg'] = $row['n'] ? G::round1($row['sum'] / $row['n']) : null; unset($row['sum']);
            return $row;
        };
        $byClassOut = array_values(array_filter(array_map(function ($c) use ($fmt) {
            $c = $fmt($c); $c['completion'] = $c['expected'] ? round($c['filled'] * 100 / $c['expected'], 1) : 0; return $c;
        }, $byClass), fn ($c) => $c['students'] > 0));
        $bySubOut = array_values(array_map(function ($s) {
            $s['avg'] = ($s['kind'] === 'score' && $s['n']) ? G::round1($s['sum'] / $s['n']) : null; unset($s['sum']);
            $s['pass_rate'] = $s['n'] ? round($s['pass'] * 100 / $s['n'], 1) : null;
            $s['completion'] = $s['expected'] ? round($s['filled'] * 100 / $s['expected'], 1) : 0;
            return $s;
        }, array_filter($bySub, fn ($s) => $s['expected'] > 0)));
        $withAvg = count($avgs);
        $passRate = $withAvg ? round(count(array_filter($avgs, fn ($v) => $v >= 5)) * 100 / $withAvg, 1) : null;

        $alerts = [];
        $incompleteClasses = count(array_filter($byClassOut, fn ($c) => $c['completion'] < 100));
        if ($totExp > $totFill) $alerts[] = ['kind' => 'warn', 'tab' => 'progress', 'text' => 'Còn ' . number_format($totExp - $totFill) . ' ô điểm chưa nhập đủ (' . $incompleteClasses . ' lớp chưa hoàn tất).'];
        if ($weak) $alerts[] = ['kind' => 'err', 'tab' => 'ranking', 'text' => $weak . ' học sinh xếp loại Yếu/Kém cần theo dõi.'];
        $w = G::windowRow($ctx['year_id'], $ctx['sem']);
        if (! G::windowOpen($w) && $ctx['sem'] > 0) $alerts[] = ['kind' => 'info', 'tab' => 'windows', 'text' => 'Cổng nhập điểm HK' . $ctx['sem'] . ' đang đóng.'];
        $dup = $this->dupCount($ctx);
        if ($dup) $alerts[] = ['kind' => 'err', 'tab' => 'quality', 'text' => $dup . ' học sinh có bảng điểm trùng hệt học sinh khác — cần kiểm tra.'];
        $pend = (int) DB::table('gc_edit_requests')->where('status', 'pending')->count();
        if ($pend) $alerts[] = ['kind' => 'info', 'tab' => 'history', 'text' => $pend . ' yêu cầu sửa điểm đang chờ duyệt.'];

        $recent = DB::table('gc_history as h')->leftJoin('sm_students as s', 's.id', '=', 'h.student_id')->leftJoin('sm_subjects as b', 'b.id', '=', 'h.subject_id')
            ->leftJoin('sm_classes as c', 'c.id', '=', 'h.class_id')->orderByDesc('h.id')->limit(8)
            ->get(['h.id', 'h.field', 'h.old_value', 'h.new_value', 'h.action', 'h.actor_name', 'h.created_at', 's.full_name as student', 'b.name as subject', 'c.name as class']);

        return $this->ok([
            'ctx' => $ctx,
            'kpi' => ['students' => count($stu), 'classes' => count($byClassOut), 'completion' => $totExp ? round($totFill * 100 / $totExp, 1) : 0, 'filled' => $totFill, 'expected' => $totExp,
                'avg' => $withAvg ? G::round1(array_sum($avgs) / $withAvg) : null, 'pass_rate' => $passRate, 'weak' => $weak,
                'good' => ($lv['Giỏi'] + $lv['Khá']), 'with_level' => count($stu) - $lv['Chưa đủ điểm']],
            'levels' => $lv, 'by_class' => $byClassOut, 'by_grade' => array_values(array_map($fmt, $byGrade)), 'by_subject' => $bySubOut,
            'top' => array_slice($top, 0, 10), 'alerts' => $alerts, 'recent' => $recent,
        ]);
    }

    private function dupCount(array $ctx): int
    {
        $groups = ControlController::duplicateGroups($ctx);
        $n = 0; foreach ($groups as $g) $n += count($g['students']);
        return $n;
    }

    // ===== Bảng điểm lớp (ma trận học sinh × môn) =====
    public function book(Request $r)
    {
        $ctx = G::ctx($r);
        $cid = (int) $r->query('class_id');
        if (! $cid) return $this->fail('Chọn lớp để xem bảng điểm.');
        $A = G::analyze($ctx['year_id'], $ctx['sem'], [$cid]);
        $cs = G::classSubjects($cid);
        $rows = array_values($A['students']);
        G::rankAssign($rows);
        $ranked = $rows; G::sortStudents($rows);
        $rankMap = []; foreach ($ranked as $x) $rankMap[$x['id']] = $x['rank'];
        foreach ($rows as $i => &$x) { $x['stt'] = $i + 1; $x['rank'] = $rankMap[$x['id']]; } unset($x);

        $subStat = [];
        foreach ($cs as $sid => $s) {
            $vals = []; $filled = 0;
            foreach ($rows as $x) { $c = $x['cells'][$sid] ?? null; if ($c && $c['tbm'] !== null) $vals[] = $c['tbm']; if ($c && $c['state'] === 'full') $filled++; }
            $subStat[$sid] = ['avg' => count($vals) ? G::round1(array_sum($vals) / count($vals)) : null, 'max' => count($vals) ? max($vals) : null, 'min' => count($vals) ? min($vals) : null, 'filled' => $filled, 'total' => count($rows)];
        }
        $lv = array_fill_keys(G::LEVELS, 0);
        foreach ($rows as $x) if ($x['level']) $lv[$x['level']]++;
        $avgs = array_filter(array_column($rows, 'avg'), fn ($v) => $v !== null);
        $cls = $A['classes'][$cid] ?? null;
        return $this->ok(['ctx' => $ctx, 'class' => $cls, 'subjects' => array_values($cs), 'students' => $rows, 'sub_stat' => $subStat, 'levels' => $lv,
            'class_avg' => count($avgs) ? G::round1(array_sum($avgs) / count($avgs)) : null]);
    }

    // ===== Nhập điểm theo môn =====
    public function sheet(Request $r)
    {
        $ctx = G::ctx($r);
        $cid = (int) $r->query('class_id'); $sid = (int) $r->query('subject_id');
        if (! $cid || ! $sid) return $this->fail('Chọn lớp và môn học.');
        if ($ctx['sem'] < 1) return $this->fail('Chọn học kỳ 1 hoặc 2 để nhập điểm.');
        $cls = DB::table('sm_classes')->where('id', $cid)->first();
        $cs = G::classSubjects($cid)[$sid] ?? null;
        if (! $cls || ! $cs) return $this->fail('Môn học này không thuộc lớp đã chọn.', 404);
        $cur = G::cur(G::curriculum(), $sid, (int) $cls->grade);
        $students = DB::table('sm_enrollments as e')->join('sm_students as s', 's.id', '=', 'e.student_id')->where('e.class_id', $cid)->where('e.school_year_id', $ctx['year_id'])
            ->get(['s.id', 's.code', 's.full_name as name', 's.gender'])->map(fn ($x) => (array) $x)->all();
        G::sortStudents($students);
        $grades = DB::table('sm_grades')->where('school_year_id', $ctx['year_id'])->where('semester', $ctx['sem'])->where('subject_id', $sid)
            ->whereIn('student_id', array_column($students, 'id') ?: [0])->get()->keyBy('student_id');
        $out = [];
        foreach ($students as $i => $s) {
            $g = $grades[$s['id']] ?? null;
            $row = ['stt' => $i + 1, 'student_id' => (int) $s['id'], 'code' => $s['code'], 'name' => $s['name'], 'gender' => $s['gender']];
            foreach (G::FIELDS as $f) $row[$f] = $g && $g->$f !== null ? (float) $g->$f : null;
            $row['tbm'] = $g && $g->tbm !== null ? (float) $g->tbm : null;
            $row['assessment'] = $g->assessment ?? null;
            $row['updated_at'] = $g->updated_at ?? null;
            $out[] = $row;
        }
        [$can, $via] = G::canEdit($ctx['year_id'], $ctx['sem'], $cid, $sid);
        return $this->ok(['ctx' => $ctx, 'class' => ['id' => $cid, 'name' => $cls->name, 'grade' => (int) $cls->grade], 'subject' => $cs, 'cur' => $cur,
            'rows' => $out, 'lock' => ['can_edit' => $can, 'via' => $via]]);
    }

    public function saveSheet(Request $r)
    {
        $ctx = G::ctx($r); $a = G::actor($r);
        $cid = (int) $r->input('class_id'); $sid = (int) $r->input('subject_id');
        $rows = $r->input('rows', []);
        if (! $cid || ! $sid || ! is_array($rows)) return $this->fail('Dữ liệu gửi lên không hợp lệ.');
        if ($ctx['sem'] < 1) return $this->fail('Chọn học kỳ 1 hoặc 2.');
        $cls = DB::table('sm_classes')->where('id', $cid)->first();
        $cs = G::classSubjects($cid)[$sid] ?? null;
        if (! $cls || ! $cs) return $this->fail('Môn học không thuộc lớp.', 404);
        if (! $cs['teacher_id']) return $this->fail('Môn này chưa được phân công giáo viên (sm_class_subjects).');

        [$can, $via] = G::canEdit($ctx['year_id'], $ctx['sem'], $cid, $sid);
        $override = (bool) $r->input('override'); $reason = trim((string) $r->input('reason', ''));
        if (! $can) {
            if (! $override) return $this->fail('Cổng nhập điểm đang đóng. Hãy mở cổng, cấp ngoại lệ cho lớp, hoặc xác nhận ghi đè kèm lý do.', 423, ['code' => 'locked']);
            if (mb_strlen($reason) < 5) return $this->fail('Ghi đè khi cổng đóng phải có lý do (tối thiểu 5 ký tự).', 422, ['code' => 'reason']);
        }
        $enrolled = DB::table('sm_enrollments')->where('class_id', $cid)->where('school_year_id', $ctx['year_id'])->pluck('student_id')->map(fn ($x) => (int) $x)->flip();
        $cur = G::cur(G::curriculum(), $sid, (int) $cls->grade);

        $errors = []; $clean = [];
        foreach ($rows as $i => $row) {
            $stId = (int) ($row['student_id'] ?? 0);
            if (! isset($enrolled[$stId])) { $errors[] = "Dòng " . ($i + 1) . ": học sinh không thuộc lớp."; continue; }
            $vals = [];
            if ($cs['kind'] === 'pass') {
                $as = $row['assessment'] ?? null;
                if ($as !== null && $as !== '' && ! in_array($as, ['Đạt', 'Chưa đạt'], true)) { $errors[] = "Dòng " . ($i + 1) . ": nhận xét phải là Đạt / Chưa đạt."; continue; }
                $vals['assessment'] = $as === '' ? null : $as;
            } else {
                foreach (G::FIELDS as $f) {
                    if (! array_key_exists($f, $row)) continue;
                    $e = null; $v = G::parseVal($row[$f], $e);
                    if ($e) { $errors[] = "Dòng " . ($i + 1) . " (" . strtoupper($f) . "): $e."; continue 2; }
                    $vals[$f] = $v;
                }
            }
            $clean[] = [$stId, $vals];
        }
        if ($errors) return $this->fail('Có ' . count($errors) . ' lỗi dữ liệu.', 422, ['errors' => array_slice($errors, 0, 20)]);

        $changed = 0; $cells = 0;
        DB::transaction(function () use ($clean, $ctx, $cid, $sid, $cs, $cur, $a, $can, $reason, &$changed, &$cells) {
            foreach ($clean as [$stId, $vals]) {
                $ch = G::upsertGrade($ctx, $cid, $stId, $sid, $cs['teacher_id'], $vals, $cur, $cs['kind'], $a, $can ? null : $reason, $can ? 'edit' : 'override');
                if ($ch) { $changed++; $cells += count(array_filter($ch, fn ($c) => $c[0] !== 'tbm')); }
            }
            if ($cells) G::activity($ctx, $a, $can ? 'edit' : 'override', ($a->name ?? '') . ' sửa ' . $cells . ' ô điểm lớp #' . $cid . ' môn #' . $sid . ($can ? '' : ' (ghi đè: ' . $reason . ')'));
        });
        return $this->ok(['students_changed' => $changed, 'cells_changed' => $cells], ['message' => $cells ? "Đã lưu $cells ô điểm của $changed học sinh." : 'Không có thay đổi nào để lưu.']);
    }

    // ===== Tính lại TBM =====
    public function recompute(Request $r)
    {
        $ctx = G::ctx($r); $a = G::actor($r);
        $cid = (int) $r->input('class_id'); $sid = (int) $r->input('subject_id'); $dry = (bool) $r->input('dry_run');
        $n = self::recomputeScope($ctx, $cid ?: null, $sid ?: null, $dry, $a);
        return $this->ok(['fixed' => $n], ['message' => $dry ? "Có $n dòng có TBM chưa khớp công thức." : "Đã tính lại TBM cho $n dòng."]);
    }

    public static function recomputeScope(array $ctx, ?int $classId, ?int $subjectId, bool $dry, $actor): int
    {
        $subjects = G::subjects(); $curr = G::curriculum(); $classes = G::classes($ctx['year_id']);
        $q = DB::table('sm_grades')->where('school_year_id', $ctx['year_id']);
        if ($ctx['sem'] > 0) $q->where('semester', $ctx['sem']);
        if ($classId) $q->where('class_id', $classId);
        if ($subjectId) $q->where('subject_id', $subjectId);
        $n = 0; $upd = [];
        foreach ($q->get() as $g) {
            if (($subjects[$g->subject_id]['kind'] ?? 'score') === 'pass') continue;
            $cur = G::cur($curr, (int) $g->subject_id, (int) ($classes[$g->class_id]['grade'] ?? 10));
            $new = G::calcTbm((array) $g, $cur);
            $old = $g->tbm !== null ? (float) $g->tbm : null;
            if ($new !== $old) { $n++; $upd[] = [$g->id, $new, $old, $g]; }
        }
        if ($dry || ! $n) return $n;
        DB::transaction(function () use ($upd, $ctx, $actor) {
            foreach ($upd as [$id, $new, $old, $g]) {
                DB::table('sm_grades')->where('id', $id)->update(['tbm' => $new, 'updated_at' => now()]);
                G::log(['year_id' => $ctx['year_id'], 'sem' => (int) $g->semester], $actor, ['class_id' => $g->class_id, 'student_id' => $g->student_id, 'subject_id' => $g->subject_id,
                    'field' => 'tbm', 'old_value' => $old === null ? null : (string) $old, 'new_value' => $new === null ? null : (string) $new, 'action' => 'recompute', 'reason' => 'Tính lại TBM theo công thức']);
            }
            G::activity($ctx, $actor, 'recompute', 'Tính lại TBM ' . count($upd) . ' dòng');
        });
        return $n;
    }

    // ===== Hồ sơ học sinh =====
    public function students(Request $r)
    {
        $ctx = G::ctx($r);
        $q = trim((string) $r->query('q', '')); $cid = (int) $r->query('class_id');
        $qq = DB::table('sm_students as s')->leftJoin('sm_enrollments as e', fn ($j) => $j->on('e.student_id', '=', 's.id')->where('e.school_year_id', $ctx['year_id']))
            ->leftJoin('sm_classes as c', 'c.id', '=', 'e.class_id');
        if ($q !== '') $qq->where(fn ($w) => $w->where('s.full_name', 'like', "%$q%")->orWhere('s.code', 'like', "%$q%"));
        if ($cid) $qq->where('e.class_id', $cid);
        $rows = $qq->orderBy('c.name')->orderBy('s.full_name')->limit(40)->get(['s.id', 's.code', 's.full_name as name', 's.gender', 'c.name as class', 'e.class_id']);
        return $this->ok($rows);
    }

    public function student(Request $r, $id)
    {
        $ctx = G::ctx($r); $id = (int) $id;
        $st = DB::table('sm_students')->where('id', $id)->first();
        if (! $st) return $this->fail('Không tìm thấy học sinh.', 404);
        $subjects = G::subjects(); $curr = G::curriculum(); $w2 = G::settings()['hk2_weight'];
        $enr = DB::table('sm_enrollments as e')->join('sm_classes as c', 'c.id', '=', 'e.class_id')->join('sm_school_years as y', 'y.id', '=', 'e.school_year_id')
            ->where('e.student_id', $id)->orderBy('y.id')->get(['y.id as year_id', 'y.label', 'c.id as class_id', 'c.name as class', 'c.grade']);
        $conduct = DB::table('sm_conduct')->where('student_id', $id)->get()->keyBy('school_year_id');
        $grades = DB::table('sm_grades')->where('student_id', $id)->get()->groupBy('school_year_id');
        $years = [];
        foreach ($enr as $e) {
            $semOut = [];
            $byYearSub = [];
            foreach ([1, 2] as $sm) {
                $subs = []; $vals = [];
                foreach (($grades[$e->year_id] ?? collect())->where('semester', $sm) as $g) {
                    $sub = $subjects[$g->subject_id] ?? null; if (! $sub) continue;
                    $subs[] = ['subject_id' => (int) $g->subject_id, 'name' => $sub['name'], 'kind' => $sub['kind'], 'color' => $sub['color'], 'tx' => array_map(fn ($f) => $g->$f !== null ? (float) $g->$f : null, ['tx1', 'tx2', 'tx3', 'tx4']),
                        'gk' => $g->gk !== null ? (float) $g->gk : null, 'ck' => $g->ck !== null ? (float) $g->ck : null, 'tbm' => $g->tbm !== null ? (float) $g->tbm : null, 'assessment' => $g->assessment, 'sort' => $sub['sort']];
                    if ($g->tbm !== null) { $vals[] = (float) $g->tbm; $byYearSub[$g->subject_id][$sm] = (float) $g->tbm; }
                }
                usort($subs, fn ($a, $b) => $a['sort'] <=> $b['sort']);
                $avg = count($vals) ? G::round1(array_sum($vals) / count($vals)) : null;
                $semOut[$sm] = ['subjects' => $subs, 'avg' => $avg, 'level' => $avg !== null && count($subs) ? G::level($avg, min($vals)) : null];
            }
            $yv = [];
            foreach ($byYearSub as $sid => $p) if (isset($p[1], $p[2])) $yv[] = G::round1(($p[1] + $w2 * $p[2]) / (1 + $w2));
            $yavg = count($yv) ? G::round1(array_sum($yv) / count($yv)) : null;
            $cd = $conduct[$e->year_id] ?? null;
            $years[] = ['year_id' => (int) $e->year_id, 'label' => $e->label, 'class_id' => (int) $e->class_id, 'class' => $e->class, 'grade' => (int) $e->grade,
                'sem' => $semOut, 'year_avg' => $yavg, 'year_level' => $yavg !== null ? G::level($yavg, min($yv)) : null,
                'conduct' => $cd ? ['hk1' => $cd->hk1, 'hk2' => $cd->hk2, 'year' => $cd->year_result] : null];
        }
        $cur = null; foreach ($years as $y) if ($y['year_id'] === $ctx['year_id']) $cur = $y;
        // so sánh với trung bình lớp (học kỳ đang chọn)
        $cmp = [];
        if ($cur && $ctx['sem'] > 0) {
            $avgRows = DB::table('sm_grades')->where('school_year_id', $ctx['year_id'])->where('semester', $ctx['sem'])->where('class_id', $cur['class_id'])->whereNotNull('tbm')
                ->select('subject_id', DB::raw('ROUND(AVG(tbm),1) a'))->groupBy('subject_id')->pluck('a', 'subject_id');
            foreach ($cur['sem'][$ctx['sem']]['subjects'] as $s) if ($s['tbm'] !== null) $cmp[] = ['name' => $s['name'], 'student' => $s['tbm'], 'class' => isset($avgRows[$s['subject_id']]) ? (float) $avgRows[$s['subject_id']] : null];
        }
        $hist = DB::table('gc_history as h')->leftJoin('sm_subjects as b', 'b.id', '=', 'h.subject_id')->where('h.student_id', $id)->orderByDesc('h.id')->limit(15)
            ->get(['h.field', 'h.old_value', 'h.new_value', 'h.action', 'h.reason', 'h.actor_name', 'h.created_at', 'b.name as subject']);
        $rank = null;
        if ($cur) {
            $A = G::analyze($ctx['year_id'], $ctx['sem'], [$cur['class_id']]);
            $rows = array_values($A['students']); G::rankAssign($rows);
            foreach ($rows as $x) if ($x['id'] === $id) $rank = ['rank' => $x['rank'], 'of' => count($rows)];
        }
        return $this->ok(['student' => ['id' => $id, 'code' => $st->code, 'name' => $st->full_name, 'gender' => $st->gender, 'birth_date' => $st->birth_date, 'admission_year' => $st->admission_year],
            'years' => $years, 'compare' => $cmp, 'history' => $hist, 'rank' => $rank, 'ctx' => $ctx]);
    }

    // ===== Xếp hạng & học lực =====
    public function ranking(Request $r)
    {
        $ctx = G::ctx($r);
        $scope = $r->query('scope', 'school'); $cid = (int) $r->query('class_id'); $grade = (int) $r->query('grade');
        $A = G::analyze($ctx['year_id'], $ctx['sem']);
        $rows = array_values(array_filter($A['students'], function ($s) use ($scope, $cid, $grade) {
            if ($scope === 'class') return $s['class_id'] === $cid;
            if ($scope === 'grade') return $s['grade'] === $grade;
            return true;
        }));
        $out = array_map(fn ($s) => ['id' => $s['id'], 'code' => $s['code'], 'name' => $s['name'], 'class' => $s['class'], 'class_id' => $s['class_id'], 'grade' => $s['grade'],
            'avg' => $s['avg'], 'min' => $s['min'], 'level' => $s['level'], 'weak' => $s['weak'], 'complete' => $s['complete'], 'pass_fail' => $s['pass_fail']], $rows);
        G::rankAssign($out);
        $lv = array_fill_keys(G::LEVELS, 0); $lv['Chưa đủ điểm'] = 0;
        foreach ($out as $s) $lv[$s['level'] ?? 'Chưa đủ điểm']++;
        $risk = array_values(array_filter($out, fn ($s) => in_array($s['level'], ['Yếu', 'Kém'], true) || $s['weak'] >= 3));
        return $this->ok(['ctx' => $ctx, 'rows' => $out, 'levels' => $lv, 'risk' => array_slice($risk, 0, 100), 'settings' => G::settings()]);
    }

    // ===== Xuất CSV =====
    public function export(Request $r)
    {
        $ctx = G::ctx($r); $type = $r->query('type', 'book'); $cid = (int) $r->query('class_id');
        $semLabel = $ctx['sem'] ? 'HK' . $ctx['sem'] : 'CaNam';
        if ($type === 'ranking') {
            $A = G::analyze($ctx['year_id'], $ctx['sem']);
            $rows = array_values($A['students']); G::rankAssign($rows);
            $data = array_map(fn ($s) => [$s['rank'], $s['code'], $s['name'], $s['class'], $s['avg'], $s['level'] ?? 'Chưa đủ điểm'], $rows);
            return G::csv("xep-hang-$semLabel.csv", ['Hạng', 'Mã HS', 'Họ tên', 'Lớp', 'ĐTB', 'Học lực'], $data);
        }
        if (! $cid) return $this->fail('Chọn lớp để xuất.');
        $cls = DB::table('sm_classes')->where('id', $cid)->value('name');
        if ($type === 'sheet') {
            $sid = (int) $r->query('subject_id');
            $rows = DB::table('sm_enrollments as e')->join('sm_students as s', 's.id', '=', 'e.student_id')
                ->leftJoin('sm_grades as g', fn ($j) => $j->on('g.student_id', '=', 's.id')->where('g.school_year_id', $ctx['year_id'])->where('g.semester', $ctx['sem'])->where('g.subject_id', $sid))
                ->where('e.class_id', $cid)->where('e.school_year_id', $ctx['year_id'])
                ->get(['s.code', 's.full_name', 'g.tx1', 'g.tx2', 'g.tx3', 'g.tx4', 'g.gk', 'g.ck', 'g.tbm', 'g.assessment'])->map(fn ($x) => (array) $x)->all();
            usort($rows, fn ($a, $b) => strcmp(G::viKey($a['full_name']), G::viKey($b['full_name'])));
            $i = 0; $data = array_map(fn ($x) => [++$i, $x['code'], $x['full_name'], $x['tx1'], $x['tx2'], $x['tx3'], $x['tx4'], $x['gk'], $x['ck'], $x['tbm'], $x['assessment']], $rows);
            return G::csv("nhap-diem-$cls-$semLabel.csv", ['STT', 'Mã HS', 'Họ tên', 'TX1', 'TX2', 'TX3', 'TX4', 'GK', 'CK', 'TBM', 'Nhận xét'], $data);
        }
        $A = G::analyze($ctx['year_id'], $ctx['sem'], [$cid]); $cs = G::classSubjects($cid);
        $rows = array_values($A['students']); G::rankAssign($rows); $rk = []; foreach ($rows as $x) $rk[$x['id']] = $x['rank'];
        G::sortStudents($rows);
        $head = ['STT', 'Mã HS', 'Họ tên']; foreach ($cs as $s) $head[] = $s['name']; array_push($head, 'ĐTB', 'Học lực', 'Hạng');
        $data = []; $i = 0;
        foreach ($rows as $x) {
            $line = [++$i, $x['code'], $x['name']];
            foreach ($cs as $sid => $s) { $c = $x['cells'][$sid] ?? null; $line[] = $c ? ($c['kind'] === 'pass' ? $c['assessment'] : $c['tbm']) : ''; }
            array_push($line, $x['avg'], $x['level'] ?? 'Chưa đủ điểm', $rk[$x['id']]);
            $data[] = $line;
        }
        return G::csv("bang-diem-$cls-$semLabel.csv", $head, $data);
    }
}
