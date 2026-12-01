<?php

namespace Modules\GradeCenter\Controllers;

use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Routing\Controller;
use Illuminate\Support\Facades\DB;
use Modules\GradeCenter\Services\GcService as G;

class ControlController extends Controller
{
    private function ok($data = [], $extra = []): JsonResponse { return response()->json(array_merge(['success' => true, 'data' => $data], $extra)); }
    private function fail(string $m, int $c = 422): JsonResponse { return response()->json(['success' => false, 'message' => $m], $c); }

    // ===== Tiến độ nhập điểm =====
    public function progress(Request $r)
    {
        $ctx = G::ctx($r);
        $sem = max(1, $ctx['sem']); $ctx['sem'] = $sem;
        $classes = G::classes($ctx['year_id']);
        $subjects = G::subjects();
        $cs = DB::table('sm_class_subjects as cs')->join('sm_classes as c', 'c.id', '=', 'cs.class_id')->leftJoin('sm_teachers as t', 't.id', '=', 'cs.teacher_id')
            ->where('c.school_year_id', $ctx['year_id'])->get(['cs.class_id', 'cs.subject_id', 'cs.teacher_id', 't.full_name as teacher']);
        $g = DB::table('sm_grades')->where('school_year_id', $ctx['year_id'])->where('semester', $sem)
            ->select('class_id', 'subject_id', DB::raw('SUM(CASE WHEN tbm IS NOT NULL OR assessment IS NOT NULL THEN 1 ELSE 0 END) full_n'),
                DB::raw('SUM(CASE WHEN tbm IS NULL AND assessment IS NULL AND (tx1 IS NOT NULL OR tx2 IS NOT NULL OR tx3 IS NOT NULL OR tx4 IS NOT NULL OR gk IS NOT NULL OR ck IS NOT NULL) THEN 1 ELSE 0 END) part_n'),
                DB::raw('MAX(updated_at) last_at'))->groupBy('class_id', 'subject_id')->get()->keyBy(fn ($x) => $x->class_id . '-' . $x->subject_id);
        $items = []; $byTeacher = []; $byClass = [];
        $remind = DB::table('gc_reminders')->where('school_year_id', $ctx['year_id'])->where('semester', $sem)->select('teacher_id', 'class_id', 'subject_id', DB::raw('MAX(created_at) last_remind'), DB::raw('COUNT(*) cnt'))
            ->groupBy('teacher_id', 'class_id', 'subject_id')->get()->keyBy(fn ($x) => $x->teacher_id . '-' . $x->class_id . '-' . $x->subject_id);
        foreach ($cs as $x) {
            $c = $classes[(int) $x->class_id] ?? null; if (! $c || ! isset($subjects[(int) $x->subject_id])) continue;
            $row = $g[$x->class_id . '-' . $x->subject_id] ?? null;
            $n = $c['students']; $full = (int) ($row->full_n ?? 0); $part = (int) ($row->part_n ?? 0);
            $rm = $remind[$x->teacher_id . '-' . $x->class_id . '-' . $x->subject_id] ?? null;
            $items[] = ['class_id' => (int) $x->class_id, 'class' => $c['name'], 'grade' => $c['grade'], 'subject_id' => (int) $x->subject_id, 'subject' => $subjects[(int) $x->subject_id]['name'],
                'teacher_id' => (int) $x->teacher_id, 'teacher' => $x->teacher, 'students' => $n, 'full' => $full, 'partial' => $part, 'missing' => max(0, $n - $full),
                'pct' => $n ? round($full * 100 / $n, 1) : 0, 'last_at' => $row->last_at ?? null, 'last_remind' => $rm->last_remind ?? null, 'remind_count' => (int) ($rm->cnt ?? 0)];
            $t = (int) $x->teacher_id;
            $byTeacher[$t] ??= ['teacher_id' => $t, 'teacher' => $x->teacher, 'slots' => 0, 'students' => 0, 'full' => 0];
            $byTeacher[$t]['slots']++; $byTeacher[$t]['students'] += $n; $byTeacher[$t]['full'] += $full;
            $byClass[$x->class_id] ??= ['class_id' => (int) $x->class_id, 'class' => $c['name'], 'students' => 0, 'full' => 0];
            $byClass[$x->class_id]['students'] += $n; $byClass[$x->class_id]['full'] += $full;
        }
        $pct = fn ($a) => array_map(fn ($x) => $x + ['pct' => $x['students'] ? round($x['full'] * 100 / $x['students'], 1) : 0], array_values($a));
        $tot = array_sum(array_column($items, 'students')); $done = array_sum(array_column($items, 'full'));
        return $this->ok(['ctx' => $ctx, 'items' => $items, 'by_teacher' => $pct($byTeacher), 'by_class' => $pct($byClass),
            'total' => ['students' => $tot, 'full' => $done, 'pct' => $tot ? round($done * 100 / $tot, 1) : 0,
                'slots' => count($items), 'slots_done' => count(array_filter($items, fn ($i) => $i['pct'] >= 100)), 'slots_none' => count(array_filter($items, fn ($i) => $i['full'] === 0))]]);
    }

    public function remind(Request $r)
    {
        $ctx = G::ctx($r); $a = G::actor($r);
        $items = $r->input('items', []);
        $msg = trim((string) $r->input('message', ''));
        if (! is_array($items) || ! count($items)) return $this->fail('Chọn ít nhất một giáo viên / môn để nhắc.');
        if (mb_strlen($msg) < 5) return $this->fail('Nội dung nhắc tối thiểu 5 ký tự.');
        $due = $r->input('due_date') ?: null;
        $n = 0;
        DB::transaction(function () use ($items, $msg, $due, $ctx, $a, &$n) {
            foreach ($items as $it) {
                $tid = (int) ($it['teacher_id'] ?? 0); if (! $tid) continue;
                DB::table('gc_reminders')->insert(['school_year_id' => $ctx['year_id'], 'semester' => max(1, $ctx['sem']), 'teacher_id' => $tid,
                    'class_id' => ($it['class_id'] ?? null) ?: null, 'subject_id' => ($it['subject_id'] ?? null) ?: null, 'message' => mb_substr($msg, 0, 500), 'due_date' => $due,
                    'status' => 'sent', 'sender_id' => $a->id, 'sender_name' => $a->name, 'created_at' => now()]);
                $n++;
            }
            G::activity(['year_id' => $ctx['year_id'], 'sem' => max(1, $ctx['sem'])], $a, 'remind', "Nhắc nhập điểm $n mục");
        });
        return $this->ok(['sent' => $n], ['message' => "Đã gửi nhắc nhập điểm tới $n mục phân công."]);
    }

    public function reminders(Request $r)
    {
        $ctx = G::ctx($r);
        $rows = DB::table('gc_reminders as m')->leftJoin('sm_teachers as t', 't.id', '=', 'm.teacher_id')->leftJoin('sm_classes as c', 'c.id', '=', 'm.class_id')->leftJoin('sm_subjects as s', 's.id', '=', 'm.subject_id')
            ->where('m.school_year_id', $ctx['year_id'])->orderByDesc('m.id')->limit(50)
            ->get(['m.id', 'm.message', 'm.due_date', 'm.status', 'm.sender_name', 'm.created_at', 't.full_name as teacher', 'c.name as class', 's.name as subject']);
        return $this->ok($rows);
    }

    // ===== Khóa / mở điểm =====
    public function windows(Request $r)
    {
        $ctx = G::ctx($r);
        $classes = G::classes($ctx['year_id']); $subjects = G::subjects();
        $out = [];
        foreach ([1, 2] as $sem) {
            $w = G::windowRow($ctx['year_id'], $sem);
            $ex = [];
            if ($w) {
                foreach (DB::table('sm_grade_window_exceptions')->where('window_id', $w->id)->orderByDesc('id')->get() as $e) {
                    $ex[] = ['id' => (int) $e->id, 'class_id' => (int) $e->class_id, 'class' => $classes[$e->class_id]['name'] ?? '#' . $e->class_id, 'subject_id' => $e->subject_id ? (int) $e->subject_id : null,
                        'subject' => $e->subject_id ? ($subjects[$e->subject_id]['name'] ?? '') : 'Tất cả môn', 'expires_at' => $e->expires_at, 'expired' => $e->expires_at && strtotime($e->expires_at) < time(), 'created_at' => $e->created_at];
                }
            }
            $out[] = ['semester' => $sem, 'exists' => (bool) $w, 'status' => $w->status ?? 'none', 'open' => G::windowOpen($w), 'opened_at' => $w->opened_at ?? null, 'closes_at' => $w->closes_at ?? null,
                'closed_at' => $w->closed_at ?? null, 'note' => $w->note ?? null, 'exceptions' => $ex];
        }
        $acts = DB::table('sm_grade_activity')->where('school_year_id', $ctx['year_id'])->whereIn('action', ['open', 'close', 'exception', 'override'])->orderByDesc('id')->limit(15)->get(['action', 'detail', 'semester', 'created_at']);
        return $this->ok(['ctx' => $ctx, 'windows' => $out, 'activity' => $acts]);
    }

    private function ensureWindow(array $ctx, $a)
    {
        $w = G::windowRow($ctx['year_id'], $ctx['sem']);
        if ($w) return $w;
        $id = DB::table('sm_grade_windows')->insertGetId(['school_year_id' => $ctx['year_id'], 'semester' => $ctx['sem'], 'status' => 'closed', 'created_at' => now(), 'updated_at' => now()]);
        return DB::table('sm_grade_windows')->where('id', $id)->first();
    }

    public function openWindow(Request $r)
    {
        $ctx = G::ctx($r); $a = G::actor($r);
        if (! in_array($ctx['sem'], [1, 2], true)) return $this->fail('Chọn học kỳ 1 hoặc 2.');
        $closes = $r->input('closes_at') ?: null;
        if ($closes && strtotime($closes) <= time()) return $this->fail('Hạn đóng cổng phải ở tương lai.');
        $w = $this->ensureWindow($ctx, $a);
        DB::table('sm_grade_windows')->where('id', $w->id)->update(['status' => 'open', 'opened_at' => now(), 'opened_by' => $a->id, 'closes_at' => $closes ? date('Y-m-d H:i:s', strtotime($closes)) : null,
            'closed_at' => null, 'closed_by' => null, 'note' => mb_substr((string) $r->input('note', ''), 0, 255) ?: null, 'updated_at' => now()]);
        G::activity($ctx, $a, 'open', 'Mở cổng nhập điểm HK' . $ctx['sem'] . ($closes ? ' đến ' . $closes : ''));
        G::log($ctx, $a, ['action' => 'open', 'reason' => 'Mở cổng nhập điểm HK' . $ctx['sem']]);
        return $this->ok([], ['message' => 'Đã mở cổng nhập điểm HK' . $ctx['sem'] . '.']);
    }

    public function closeWindow(Request $r)
    {
        $ctx = G::ctx($r); $a = G::actor($r);
        $w = G::windowRow($ctx['year_id'], $ctx['sem']);
        if (! $w) return $this->fail('Cổng này chưa từng được mở.');
        DB::table('sm_grade_windows')->where('id', $w->id)->update(['status' => 'closed', 'closed_at' => now(), 'closed_by' => $a->id, 'updated_at' => now()]);
        G::activity($ctx, $a, 'close', 'Khóa cổng nhập điểm HK' . $ctx['sem']);
        G::log($ctx, $a, ['action' => 'close', 'reason' => 'Khóa cổng nhập điểm HK' . $ctx['sem']]);
        return $this->ok([], ['message' => 'Đã khóa cổng nhập điểm HK' . $ctx['sem'] . '.']);
    }

    public function addException(Request $r)
    {
        $ctx = G::ctx($r); $a = G::actor($r);
        $cid = (int) $r->input('class_id'); $sid = (int) $r->input('subject_id') ?: null; $exp = $r->input('expires_at') ?: null;
        if (! $cid) return $this->fail('Chọn lớp được cấp ngoại lệ.');
        if (! in_array($ctx['sem'], [1, 2], true)) return $this->fail('Chọn học kỳ 1 hoặc 2.');
        if ($exp && strtotime($exp) <= time()) return $this->fail('Thời hạn ngoại lệ phải ở tương lai.');
        $w = $this->ensureWindow($ctx, $a);
        DB::table('sm_grade_window_exceptions')->insert(['window_id' => $w->id, 'class_id' => $cid, 'subject_id' => $sid, 'expires_at' => $exp ? date('Y-m-d H:i:s', strtotime($exp)) : null,
            'created_by' => $a->id, 'created_at' => now(), 'updated_at' => now()]);
        G::activity($ctx, $a, 'exception', "Cấp ngoại lệ nhập điểm lớp #$cid" . ($sid ? " môn #$sid" : ''));
        return $this->ok([], ['message' => 'Đã cấp quyền nhập điểm ngoại lệ.']);
    }

    public function delException(Request $r, $id)
    {
        $e = DB::table('sm_grade_window_exceptions')->where('id', (int) $id)->first();
        if (! $e) return $this->fail('Không tìm thấy ngoại lệ.', 404);
        DB::table('sm_grade_window_exceptions')->where('id', $e->id)->delete();
        return $this->ok([], ['message' => 'Đã thu hồi ngoại lệ.']);
    }

    // ===== Kiểm tra chất lượng dữ liệu =====
    /** Các nhóm học sinh có véc-tơ điểm giống hệt nhau (≥4 ô điểm đã nhập) */
    public static function duplicateGroups(array $ctx): array
    {
        $q = DB::table('sm_grades as g')->join('sm_enrollments as e', fn ($j) => $j->on('e.student_id', '=', 'g.student_id')->on('e.school_year_id', '=', 'g.school_year_id'))
            ->where('g.school_year_id', $ctx['year_id'])->whereNotNull('g.gk')->whereNotNull('g.ck');
        if ($ctx['sem'] > 0) $q->where('g.semester', $ctx['sem']);
        $vec = [];
        foreach ($q->orderBy('g.student_id')->orderBy('g.semester')->orderBy('g.subject_id')->get(['g.student_id', 'g.semester', 'g.subject_id', 'g.tx1', 'g.tx2', 'g.tx3', 'g.tx4', 'g.gk', 'g.ck']) as $g) {
            $vec[$g->student_id][] = $g->semester . ':' . $g->subject_id . ':' . implode(',', [$g->tx1, $g->tx2, $g->tx3, $g->tx4, $g->gk, $g->ck]);
        }
        $groups = [];
        foreach ($vec as $sid => $parts) if (count($parts) >= 4) $groups[md5(implode('|', $parts))][] = $sid;
        $out = [];
        foreach ($groups as $h => $ids) {
            if (count($ids) < 2) continue;
            $rows = DB::table('sm_students as s')->join('sm_enrollments as e', fn ($j) => $j->on('e.student_id', '=', 's.id')->where('e.school_year_id', $ctx['year_id']))
                ->join('sm_classes as c', 'c.id', '=', 'e.class_id')->whereIn('s.id', $ids)->get(['s.id', 's.code', 's.full_name as name', 'c.name as class']);
            $out[] = ['hash' => substr($h, 0, 8), 'students' => $rows->map(fn ($x) => (array) $x)->all()];
        }
        return $out;
    }

    public function quality(Request $r)
    {
        $ctx = G::ctx($r);
        $classes = G::classes($ctx['year_id']); $subjects = G::subjects(); $curr = G::curriculum();
        $base = fn () => DB::table('sm_grades as g')->join('sm_students as s', 's.id', '=', 'g.student_id')->where('g.school_year_id', $ctx['year_id'])
            ->when($ctx['sem'] > 0, fn ($q) => $q->where('g.semester', $ctx['sem']));
        $sample = fn ($q, $extra = []) => $q->leftJoin('sm_classes as c', 'c.id', '=', 'g.class_id')->leftJoin('sm_subjects as b', 'b.id', '=', 'g.subject_id')->limit(30)
            ->get(array_merge(['g.id', 's.code', 's.full_name as student', 'c.name as class', 'b.name as subject', 'g.semester'], $extra));
        $checks = [];

        // 1. Điểm ngoài khoảng
        $q = $base()->where(fn ($w) => $w->where('g.tx1', '<', 0)->orWhere('g.tx1', '>', 10)->orWhere('g.tx2', '<', 0)->orWhere('g.tx2', '>', 10)->orWhere('g.tx3', '<', 0)->orWhere('g.tx3', '>', 10)
            ->orWhere('g.tx4', '<', 0)->orWhere('g.tx4', '>', 10)->orWhere('g.gk', '<', 0)->orWhere('g.gk', '>', 10)->orWhere('g.ck', '<', 0)->orWhere('g.ck', '>', 10));
        $checks[] = ['key' => 'range', 'title' => 'Điểm ngoài khoảng 0–10', 'severity' => 'err', 'count' => (clone $q)->count(), 'fixable' => false, 'items' => $sample($q, ['g.tx1', 'g.tx2', 'g.tx3', 'g.tx4', 'g.gk', 'g.ck'])];

        // 2. TBM không khớp công thức
        $mis = []; $cnt = 0;
        $qq = $base()->whereNotNull('g.gk')->whereNotNull('g.ck')->get(['g.id', 's.code', 's.full_name as student', 'g.class_id', 'g.subject_id', 'g.semester', 'g.tx1', 'g.tx2', 'g.tx3', 'g.tx4', 'g.gk', 'g.ck', 'g.tbm']);
        foreach ($qq as $g) {
            if (($subjects[$g->subject_id]['kind'] ?? 'score') === 'pass') continue;
            $calc = G::calcTbm((array) $g, G::cur($curr, (int) $g->subject_id, (int) ($classes[$g->class_id]['grade'] ?? 10)));
            $stored = $g->tbm !== null ? (float) $g->tbm : null;
            if ($calc !== null && ($stored === null || abs($calc - $stored) > 0.051)) {
                $cnt++;
                if (count($mis) < 30) $mis[] = ['id' => $g->id, 'code' => $g->code, 'student' => $g->student, 'class' => $classes[$g->class_id]['name'] ?? '', 'subject' => $subjects[$g->subject_id]['name'] ?? '', 'semester' => $g->semester, 'stored' => $stored, 'calc' => $calc];
            }
        }
        $checks[] = ['key' => 'tbm', 'title' => 'TBM lưu trong DB không khớp công thức', 'severity' => 'warn', 'count' => $cnt, 'fixable' => true, 'fix' => 'tbm', 'items' => $mis];

        // 3. Có TBM nhưng thiếu GK/CK
        $q = $base()->whereNotNull('g.tbm')->where(fn ($w) => $w->whereNull('g.gk')->orWhereNull('g.ck'));
        $checks[] = ['key' => 'tbm_incomplete', 'title' => 'Có TBM nhưng thiếu điểm GK/CK', 'severity' => 'warn', 'count' => (clone $q)->count(), 'fixable' => true, 'fix' => 'clear_tbm', 'items' => $sample($q, ['g.tbm', 'g.gk', 'g.ck'])];

        // 4. Nhập dở dang
        $q = $base()->whereNull('g.tbm')->whereNull('g.assessment')->where(fn ($w) => $w->whereNotNull('g.tx1')->orWhereNotNull('g.gk')->orWhereNotNull('g.ck'));
        $checks[] = ['key' => 'partial', 'title' => 'Dòng điểm nhập dở dang (chưa có TBM)', 'severity' => 'info', 'count' => (clone $q)->count(), 'fixable' => false, 'items' => $sample($q, ['g.tx1', 'g.tx2', 'g.gk', 'g.ck'])];

        // 5. Thiếu dòng điểm so với phân công môn
        $exp = DB::table('sm_enrollments as e')->join('sm_class_subjects as cs', 'cs.class_id', '=', 'e.class_id')->where('e.school_year_id', $ctx['year_id'])->count();
        $have = DB::table('sm_grades as g')->join('sm_enrollments as e', fn ($j) => $j->on('e.student_id', '=', 'g.student_id')->on('e.school_year_id', '=', 'g.school_year_id')->on('e.class_id', '=', 'g.class_id'))
            ->join('sm_class_subjects as cs', fn ($j) => $j->on('cs.class_id', '=', 'g.class_id')->on('cs.subject_id', '=', 'g.subject_id'))->where('g.school_year_id', $ctx['year_id'])->where('g.semester', max(1, $ctx['sem']))->count();
        $checks[] = ['key' => 'missing', 'title' => 'Thiếu dòng điểm (học sinh × môn phân công)', 'severity' => 'warn', 'count' => max(0, $exp - $have), 'fixable' => false, 'items' => [], 'hint' => 'Xem tab Tiến độ nhập điểm để biết lớp/môn nào còn thiếu.'];

        // 6. Dòng điểm mồ côi (học sinh không còn trong lớp / môn không phân công)
        $q = DB::table('sm_grades as g')->join('sm_students as s', 's.id', '=', 'g.student_id')->where('g.school_year_id', $ctx['year_id'])
            ->when($ctx['sem'] > 0, fn ($x) => $x->where('g.semester', $ctx['sem']))
            ->whereNotExists(fn ($x) => $x->select(DB::raw(1))->from('sm_enrollments as e')->whereColumn('e.student_id', 'g.student_id')->whereColumn('e.school_year_id', 'g.school_year_id')->whereColumn('e.class_id', 'g.class_id'));
        $checks[] = ['key' => 'orphan', 'title' => 'Điểm gắn sai lớp (học sinh không thuộc lớp ghi trong bảng điểm)', 'severity' => 'err', 'count' => (clone $q)->count(), 'fixable' => true, 'fix' => 'class', 'items' => $sample($q)];

        // 7. Giáo viên nhập khác phân công
        $q = $base()->join('sm_class_subjects as cs', fn ($j) => $j->on('cs.class_id', '=', 'g.class_id')->on('cs.subject_id', '=', 'g.subject_id'))->whereColumn('cs.teacher_id', '!=', 'g.teacher_id');
        $checks[] = ['key' => 'teacher', 'title' => 'Giáo viên ghi trên điểm khác giáo viên được phân công', 'severity' => 'info', 'count' => (clone $q)->count(), 'fixable' => true, 'fix' => 'teacher', 'items' => $sample($q)];

        // 8. Trùng bảng điểm giữa các học sinh
        $dups = self::duplicateGroups($ctx);
        $dn = 0; foreach ($dups as $d) $dn += count($d['students']);
        $checks[] = ['key' => 'duplicate', 'title' => 'Học sinh có bảng điểm trùng hệt học sinh khác', 'severity' => 'err', 'count' => $dn, 'fixable' => false, 'items' => $dups,
            'hint' => 'Mỗi học sinh phải có dữ liệu học tập riêng. Mở hồ sơ từng em để đối chiếu và sửa lại.'];

        // 9. Điểm "phẳng": mọi môn cùng một giá trị
        $flat = $base()->whereNotNull('g.tbm')->select('g.student_id', 's.code', 's.full_name', DB::raw('COUNT(*) n'), DB::raw('MIN(g.tbm) mn'), DB::raw('MAX(g.tbm) mx'))->groupBy('g.student_id', 's.code', 's.full_name', 'g.semester')
            ->havingRaw('COUNT(*) >= 6 AND MIN(g.tbm) = MAX(g.tbm)')->limit(30)->get();
        $checks[] = ['key' => 'flat', 'title' => 'Mọi môn cùng một điểm TBM (nghi nhập sao chép)', 'severity' => 'warn', 'count' => $flat->count(), 'fixable' => false,
            'items' => $flat->map(fn ($f) => ['code' => $f->code, 'student' => $f->full_name, 'value' => (float) $f->mn, 'subjects' => (int) $f->n])];

        $score = 100; foreach ($checks as $c) $score -= min(25, $c['count'] ? ($c['severity'] === 'err' ? 12 : ($c['severity'] === 'warn' ? 6 : 2)) : 0);
        return $this->ok(['ctx' => $ctx, 'checks' => $checks, 'score' => max(0, $score), 'issues' => array_sum(array_map(fn ($c) => $c['count'] ? 1 : 0, $checks))]);
    }

    public function fix(Request $r)
    {
        $ctx = G::ctx($r); $a = G::actor($r); $type = $r->input('type'); $n = 0;
        if ($type === 'tbm') {
            $n = GradeController::recomputeScope($ctx, null, null, false, $a);
        } elseif ($type === 'clear_tbm') {
            $q = DB::table('sm_grades')->where('school_year_id', $ctx['year_id'])->when($ctx['sem'] > 0, fn ($x) => $x->where('semester', $ctx['sem']))->whereNotNull('tbm')->where(fn ($w) => $w->whereNull('gk')->orWhereNull('ck'));
            $n = (clone $q)->count(); $q->update(['tbm' => null, 'updated_at' => now()]);
            G::log($ctx, $a, ['action' => 'fix', 'reason' => "Xóa TBM của $n dòng thiếu GK/CK"]);
        } elseif ($type === 'teacher') {
            $n = DB::update('UPDATE sm_grades g JOIN sm_class_subjects cs ON cs.class_id=g.class_id AND cs.subject_id=g.subject_id SET g.teacher_id=cs.teacher_id WHERE g.school_year_id=? AND g.teacher_id<>cs.teacher_id', [$ctx['year_id']]);
            G::log($ctx, $a, ['action' => 'fix', 'reason' => "Đồng bộ giáo viên theo phân công: $n dòng"]);
        } elseif ($type === 'class') {
            $n = DB::update('UPDATE sm_grades g JOIN sm_enrollments e ON e.student_id=g.student_id AND e.school_year_id=g.school_year_id SET g.class_id=e.class_id WHERE g.school_year_id=? AND g.class_id<>e.class_id', [$ctx['year_id']]);
            G::log($ctx, $a, ['action' => 'fix', 'reason' => "Đồng bộ lớp theo ghi danh: $n dòng"]);
        } else return $this->fail('Loại sửa không hợp lệ.');
        G::activity($ctx, $a, 'fix', "Sửa lỗi dữ liệu ($type): $n dòng");
        return $this->ok(['fixed' => $n], ['message' => "Đã xử lý $n dòng."]);
    }

    // ===== Nhật ký =====
    public function history(Request $r)
    {
        $ctx = G::ctx($r);
        $q = DB::table('gc_history as h')->leftJoin('sm_students as s', 's.id', '=', 'h.student_id')->leftJoin('sm_subjects as b', 'b.id', '=', 'h.subject_id')->leftJoin('sm_classes as c', 'c.id', '=', 'h.class_id')
            ->where('h.school_year_id', $ctx['year_id']);
        if ($r->query('all_sem') !== '1' && $ctx['sem'] > 0) $q->where('h.semester', $ctx['sem']);
        if ($v = (int) $r->query('class_id')) $q->where('h.class_id', $v);
        if ($v = (int) $r->query('student_id')) $q->where('h.student_id', $v);
        if ($v = $r->query('action')) $q->where('h.action', $v);
        if ($v = trim((string) $r->query('q', ''))) $q->where(fn ($w) => $w->where('s.full_name', 'like', "%$v%")->orWhere('s.code', 'like', "%$v%")->orWhere('h.actor_name', 'like', "%$v%")->orWhere('h.reason', 'like', "%$v%"));
        $total = (clone $q)->count();
        $page = max(1, (int) $r->query('page', 1)); $per = min(100, max(10, (int) $r->query('per', 30)));
        $rows = $q->orderByDesc('h.id')->forPage($page, $per)->get(['h.id', 'h.semester', 'h.field', 'h.old_value', 'h.new_value', 'h.action', 'h.reason', 'h.actor_name', 'h.created_at',
            's.full_name as student', 's.code', 'b.name as subject', 'c.name as class']);
        $perDay = DB::table('gc_history')->where('school_year_id', $ctx['year_id'])->where('created_at', '>=', now()->subDays(13)->startOfDay())->whereNotIn('action', ['open', 'close'])
            ->select(DB::raw('DATE(created_at) d'), DB::raw('COUNT(*) n'))->groupBy('d')->pluck('n', 'd');
        $days = []; for ($i = 13; $i >= 0; $i--) { $d = now()->subDays($i)->format('Y-m-d'); $days[] = ['d' => $d, 'n' => (int) ($perDay[$d] ?? 0)]; }
        $top = DB::table('gc_history')->where('school_year_id', $ctx['year_id'])->whereNotNull('actor_name')->select('actor_name', DB::raw('COUNT(*) n'))->groupBy('actor_name')->orderByDesc('n')->limit(5)->get();
        return $this->ok(['ctx' => $ctx, 'items' => $rows, 'total' => $total, 'page' => $page, 'per' => $per, 'per_day' => $days, 'top_actors' => $top]);
    }

    // ===== Yêu cầu sửa điểm =====
    public function requests(Request $r)
    {
        $ctx = G::ctx($r);
        $q = DB::table('gc_edit_requests as q')->leftJoin('sm_students as s', 's.id', '=', 'q.student_id')->leftJoin('sm_subjects as b', 'b.id', '=', 'q.subject_id')->leftJoin('sm_classes as c', 'c.id', '=', 'q.class_id')
            ->where('q.school_year_id', $ctx['year_id']);
        if ($st = $r->query('status')) $q->where('q.status', $st);
        $rows = $q->orderByRaw("FIELD(q.status,'pending','approved','rejected')")->orderByDesc('q.id')->limit(100)
            ->get(['q.*', 's.full_name as student', 's.code', 'b.name as subject', 'c.name as class']);
        $counts = DB::table('gc_edit_requests')->where('school_year_id', $ctx['year_id'])->select('status', DB::raw('COUNT(*) n'))->groupBy('status')->pluck('n', 'status');
        return $this->ok(['items' => $rows, 'counts' => ['pending' => (int) ($counts['pending'] ?? 0), 'approved' => (int) ($counts['approved'] ?? 0), 'rejected' => (int) ($counts['rejected'] ?? 0)]]);
    }

    public function createRequest(Request $r)
    {
        $ctx = G::ctx($r); $a = G::actor($r);
        $cid = (int) $r->input('class_id'); $stId = (int) $r->input('student_id'); $sid = (int) $r->input('subject_id'); $field = (string) $r->input('field'); $reason = trim((string) $r->input('reason', ''));
        if (! in_array($field, G::FIELDS, true) && $field !== 'assessment') return $this->fail('Cột điểm không hợp lệ.');
        if (mb_strlen($reason) < 5) return $this->fail('Nêu rõ lý do sửa điểm (tối thiểu 5 ký tự).');
        $new = $r->input('new_value');
        if ($field !== 'assessment') { $e = null; $new = G::parseVal($new, $e); if ($e) return $this->fail($e . '.'); }
        $enr = DB::table('sm_enrollments')->where('student_id', $stId)->where('school_year_id', $ctx['year_id'])->where('class_id', $cid)->exists();
        if (! $enr) return $this->fail('Học sinh không thuộc lớp đã chọn.');
        $old = DB::table('sm_grades')->where('student_id', $stId)->where('school_year_id', $ctx['year_id'])->where('semester', $ctx['sem'])->where('subject_id', $sid)->value($field);
        $id = DB::table('gc_edit_requests')->insertGetId(['school_year_id' => $ctx['year_id'], 'semester' => $ctx['sem'], 'class_id' => $cid, 'student_id' => $stId, 'subject_id' => $sid, 'field' => $field,
            'old_value' => $old === null ? null : (string) $old, 'new_value' => $new === null ? null : (string) $new, 'reason' => mb_substr($reason, 0, 255), 'status' => 'pending', 'requested_by' => $a->name, 'created_at' => now()]);
        return $this->ok(['id' => $id], ['message' => 'Đã gửi yêu cầu sửa điểm, chờ lãnh đạo duyệt.']);
    }

    public function decideRequest(Request $r, $id)
    {
        $a = G::actor($r);
        if (! $a->hasAnyRole(['principal', 'vice_principal', 'super_admin', 'admin'])) return $this->fail('Chỉ Ban giám hiệu / quản trị mới được duyệt yêu cầu sửa điểm.', 403);
        $req = DB::table('gc_edit_requests')->where('id', (int) $id)->first();
        if (! $req) return $this->fail('Không tìm thấy yêu cầu.', 404);
        if ($req->status !== 'pending') return $this->fail('Yêu cầu này đã được xử lý.');
        $dec = $r->input('decision'); $note = trim((string) $r->input('note', ''));
        if (! in_array($dec, ['approve', 'reject'], true)) return $this->fail('Quyết định không hợp lệ.');
        if ($dec === 'reject' && mb_strlen($note) < 3) return $this->fail('Nêu lý do từ chối.');
        DB::transaction(function () use ($req, $dec, $note, $a) {
            if ($dec === 'approve') {
                $ctx = ['year_id' => (int) $req->school_year_id, 'sem' => (int) $req->semester];
                $cls = DB::table('sm_classes')->where('id', $req->class_id)->first();
                $cs = G::classSubjects((int) $req->class_id)[(int) $req->subject_id] ?? null;
                if (! $cls || ! $cs) abort(422, 'Môn không thuộc lớp.');
                $cur = G::cur(G::curriculum(), (int) $req->subject_id, (int) $cls->grade);
                $val = $req->field === 'assessment' ? ['assessment' => $req->new_value] : [$req->field => $req->new_value === null ? null : (float) $req->new_value];
                G::upsertGrade($ctx, (int) $req->class_id, (int) $req->student_id, (int) $req->subject_id, $cs['teacher_id'], $val, $cur, $cs['kind'], $a, 'Yêu cầu #' . $req->id . ': ' . $req->reason, 'request');
                G::activity($ctx, $a, 'request', 'Duyệt yêu cầu sửa điểm #' . $req->id);
            }
            DB::table('gc_edit_requests')->where('id', $req->id)->update(['status' => $dec === 'approve' ? 'approved' : 'rejected', 'decided_by' => $a->name, 'decided_note' => mb_substr($note, 0, 255) ?: null, 'decided_at' => now()]);
        });
        return $this->ok([], ['message' => $dec === 'approve' ? 'Đã duyệt và áp dụng điểm mới.' : 'Đã từ chối yêu cầu.']);
    }

    // ===== Cài đặt =====
    public function settings() { return $this->ok(G::settings()); }

    public function saveSettings(Request $r)
    {
        $a = G::actor($r);
        $in = $r->input('settings', []);
        $keys = ['gioi_avg', 'gioi_min', 'kha_avg', 'kha_min', 'tb_avg', 'tb_min', 'yeu_avg', 'yeu_min', 'pass_line', 'hk2_weight', 'default_tx_count', 'remind_days'];
        $clean = [];
        foreach ($keys as $k) {
            if (! array_key_exists($k, $in)) continue;
            if (! is_numeric($in[$k])) return $this->fail("Giá trị '$k' phải là số.");
            $v = (float) $in[$k];
            if (str_ends_with($k, '_avg') || str_ends_with($k, '_min') || $k === 'pass_line') { if ($v < 0 || $v > 10) return $this->fail('Ngưỡng điểm phải trong 0–10.'); }
            if ($k === 'hk2_weight' && ($v < 1 || $v > 5)) return $this->fail('Hệ số HK2 từ 1 đến 5.');
            if ($k === 'default_tx_count' && ($v < 1 || $v > 4)) return $this->fail('Số cột TX từ 1 đến 4.');
            $clean[$k] = $v;
        }
        $s = array_merge(G::settings(), $clean);
        if (! ($s['gioi_avg'] > $s['kha_avg'] && $s['kha_avg'] > $s['tb_avg'] && $s['tb_avg'] > $s['yeu_avg'])) return $this->fail('Ngưỡng ĐTB phải giảm dần: Giỏi > Khá > Trung bình > Yếu.');
        foreach ($clean as $k => $v) DB::table('gc_settings')->updateOrInsert(['skey' => $k], ['svalue' => (string) $v, 'updated_at' => now()]);
        G::resetSettings();
        G::log(G::ctx($r), $a, ['action' => 'settings', 'reason' => 'Cập nhật cài đặt xếp loại: ' . implode(', ', array_keys($clean))]);
        return $this->ok(G::settings(), ['message' => 'Đã lưu cài đặt.']);
    }
}
