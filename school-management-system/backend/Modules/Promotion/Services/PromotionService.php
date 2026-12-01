<?php

namespace Modules\Promotion\Services;

use Illuminate\Support\Facades\DB;
use Modules\Promotion\Support\PromotionException;
use Modules\Promotion\Support\Rules;
use Modules\Promotion\Support\Staff;

class PromotionService
{
    public function __construct(private EvaluationService $ev) {}

    // ------------------------------------------------------------------ meta
    public function meta(array $me, ?int $yearId): array
    {
        $y = $this->ev->yearId($yearId);
        return [
            'me' => ['name' => $me['name'], 'role' => $me['role'], 'can_manage' => Staff::canManage($me)],
            'years' => $this->ev->years(), 'year_id' => $y,
            'rule' => Rules::DESCRIPTION,
            'classes' => $this->ev->classes($y),
        ];
    }

    // -------------------------------------------------------------- overview
    public function overview(?int $yearId): array
    {
        $y = $this->ev->yearId($yearId);
        $all = $this->ev->evaluate($y);
        $classes = $this->ev->classes($y);
        $tot = ['students' => count($all), 'pass' => 0, 'review' => 0, 'retain' => 0, 'unknown' => 0, 'promote' => 0, 'retake' => 0, 'retain_final' => 0, 'undecided' => 0];
        $rows = [];
        foreach ($classes as $c) $rows[$c['id']] = $c + ['total' => 0, 'pass' => 0, 'review' => 0, 'retain' => 0, 'unknown' => 0, 'decided' => 0, 'locked' => false, 'gpa_sum' => 0.0, 'gpa_n' => 0];
        $grades = [];
        $ranks = ['Giỏi' => 0, 'Khá' => 0, 'Trung bình' => 0, 'Yếu' => 0, 'Kém' => 0];
        $risk = [];
        foreach ($all as $s) {
            $tot[$s['auto']]++;
            if ($s['final']) { $tot[$s['final'] === 'retain' ? 'retain_final' : $s['final']]++; } else { $tot['undecided']++; }
            $r = &$rows[$s['class_id']];
            $r['total']++; $r[$s['auto']]++; if ($s['final']) $r['decided']++; if ($s['locked']) $r['locked'] = true;
            if ($s['gpa'] !== null) { $r['gpa_sum'] += $s['gpa']; $r['gpa_n']++; }
            unset($r);
            $gr = &$grades[$s['grade']];
            $gr ??= ['grade' => $s['grade'], 'total' => 0, 'pass' => 0, 'review' => 0, 'retain' => 0, 'decided' => 0];
            $gr['total']++; if (isset($gr[$s['auto']])) $gr[$s['auto']]++; if ($s['final']) $gr['decided']++;
            unset($gr);
            if ($s['rank']) $ranks[$s['rank']]++;
            if ($s['auto'] === 'review' || $s['auto'] === 'retain') {
                $risk[] = ['student_id' => $s['student_id'], 'code' => $s['code'], 'full_name' => $s['full_name'], 'class_name' => $s['class_name'], 'class_id' => $s['class_id'],
                    'gpa' => $s['gpa'], 'rank' => $s['rank'], 'conduct' => $s['conduct'], 'auto' => $s['auto'], 'final' => $s['final'], 'below5' => $s['below5']];
            }
        }
        usort($risk, fn ($a, $b) => ($a['gpa'] ?? 99) <=> ($b['gpa'] ?? 99));
        $classRows = array_values(array_map(function ($r) {
            $r['gpa_avg'] = $r['gpa_n'] ? round($r['gpa_sum'] / $r['gpa_n'], 2) : null;
            unset($r['gpa_sum'], $r['gpa_n']);
            return $r;
        }, $rows));
        ksort($grades);
        $lockedCount = count(array_filter($classRows, fn ($c) => $c['locked']));
        $retakePending = (int) DB::table('pm_retakes')->where('school_year_id', $y)->where('status', 'pending')->count();

        return [
            'year_id' => $y, 'totals' => $tot, 'grades' => array_values($grades), 'classes' => $classRows, 'ranks' => $ranks,
            'risk' => array_slice($risk, 0, 12), 'risk_total' => count($risk),
            'progress' => ['decided' => $tot['students'] - $tot['undecided'], 'students' => $tot['students'], 'classes_locked' => $lockedCount, 'classes_total' => count(array_filter($classRows, fn ($c) => $c['total'] > 0))],
            'retake_pending' => $retakePending,
        ];
    }

    // ---------------------------------------------------------- class detail
    public function classDetail(int $classId, ?int $yearId): array
    {
        $y = $this->ev->yearId($yearId);
        $cls = collect($this->ev->classes($y))->firstWhere('id', $classId);
        if (!$cls) throw new PromotionException('Không tìm thấy lớp.', 404);
        $list = $this->ev->evaluate($y, $classId);
        $lock = DB::table('pm_locks')->where('school_year_id', $y)->where('class_id', $classId)->first();
        $students = array_map(function ($s) { unset($s['subjects']); return $s; }, $list);
        return [
            'class' => $cls, 'year_id' => $y, 'students' => $students,
            'locked' => $lock ? ['by' => $lock->locked_by, 'at' => $lock->locked_at, 'note' => $lock->note] : null,
            'counts' => [
                'total' => count($students),
                'pass' => count(array_filter($students, fn ($s) => $s['auto'] === 'pass')),
                'review' => count(array_filter($students, fn ($s) => $s['auto'] === 'review')),
                'retain' => count(array_filter($students, fn ($s) => $s['auto'] === 'retain')),
                'decided' => count(array_filter($students, fn ($s) => $s['final'] !== null)),
            ],
        ];
    }

    // -------------------------------------------------------- student detail
    public function student(int $sid, ?int $yearId): array
    {
        $y = $this->ev->yearId($yearId);
        $list = $this->ev->evaluate($y, null, $sid);
        if (!$list) throw new PromotionException('Học sinh không học trong năm học này.', 404);
        $s = $list[0];
        $retakes = DB::table('pm_retakes as r')->join('sm_subjects as sub', 'sub.id', '=', 'r.subject_id')
            ->where('r.school_year_id', $y)->where('r.student_id', $sid)->orderBy('sub.name')
            ->get(['r.id', 'r.subject_id', 'sub.name as subject', 'r.original_score', 'r.exam_date', 'r.score', 'r.status'])->map(fn ($r) => (array) $r)->all();
        $audit = DB::table('pm_audit')->where('school_year_id', $y)->where('student_id', $sid)->orderByDesc('id')->limit(30)
            ->get(['action', 'from_value', 'to_value', 'note', 'actor', 'created_at'])->map(fn ($r) => (array) $r)->all();
        $history = DB::table('pm_decisions as d')->join('sm_school_years as sy', 'sy.id', '=', 'd.school_year_id')
            ->where('d.student_id', $sid)->orderByDesc('sy.start_date')
            ->get(['sy.label', 'd.final_result', 'd.gpa'])->map(fn ($r) => (array) $r)->all();
        return ['student' => $s, 'retakes' => $retakes, 'audit' => $audit, 'history' => $history, 'year_id' => $y];
    }

    // ------------------------------------------------------------- decisions
    private function assertOpen(int $y, int $classId): void
    {
        if (DB::table('pm_locks')->where('school_year_id', $y)->where('class_id', $classId)->exists()) {
            throw new PromotionException('Lớp này đã khóa sổ xét lên lớp. Hãy mở khóa trước khi sửa.', 423);
        }
    }

    private function audit(int $y, ?int $classId, ?int $sid, string $action, ?string $from, ?string $to, ?string $note, string $actor): void
    {
        DB::table('pm_audit')->insert(['school_year_id' => $y, 'class_id' => $classId, 'student_id' => $sid, 'action' => $action,
            'from_value' => $from, 'to_value' => $to, 'note' => $note ? mb_substr($note, 0, 500) : null, 'actor' => $actor, 'created_at' => now()]);
    }

    /** Ghi quyết định cho nhiều học sinh cùng lớp. */
    public function decide(array $me, int $yearId, int $classId, array $studentIds, string $final, ?string $reason): array
    {
        Staff::requireManage($me);
        if (!in_array($final, ['promote', 'retake', 'retain'], true)) throw new PromotionException('Quyết định không hợp lệ.');
        $y = $this->ev->yearId($yearId);
        $this->assertOpen($y, $classId);
        $studentIds = array_values(array_unique(array_map('intval', $studentIds)));
        if (!$studentIds) throw new PromotionException('Chưa chọn học sinh nào.');
        $reason = $reason !== null ? trim($reason) : null;

        $list = collect($this->ev->evaluate($y, $classId))->keyBy('student_id');
        $n = 0;
        $errors = [];
        DB::transaction(function () use ($list, $studentIds, $final, $reason, $y, $classId, $me, &$n, &$errors) {
            foreach ($studentIds as $sid) {
                $s = $list[$sid] ?? null;
                if (!$s) { $errors[] = "HS #$sid không thuộc lớp này"; continue; }
                if ($s['auto'] === 'unknown') { $errors[] = "{$s['full_name']}: chưa đủ điểm để xét"; continue; }
                $needReason = $final === 'retain' || ($s['suggest'] && $s['suggest'] !== $final);
                if ($needReason && !$reason) { $errors[] = "{$s['full_name']}: cần nhập lý do (ở lại lớp hoặc khác gợi ý hệ thống)"; continue; }
                $before = $s['final'];
                DB::table('pm_decisions')->updateOrInsert(
                    ['school_year_id' => $y, 'student_id' => $sid],
                    ['class_id' => $classId, 'final_result' => $final, 'auto_result' => $s['auto'] === 'unknown' ? null : $s['auto'], 'gpa' => $s['gpa'],
                        'reason' => $reason, 'decided_by' => $me['name'], 'decided_at' => now()]
                );
                $this->syncRetakes($y, $sid, $final, $s['low_subjects'], $me['name']);
                $this->audit($y, $classId, $sid, $before ? 'change' : 'decide', $before, $final, $reason, $me['name']);
                $n++;
            }
        });
        return ['updated' => $n, 'skipped' => $errors];
    }

    /** Tạo/xóa danh sách môn thi lại theo quyết định. */
    private function syncRetakes(int $y, int $sid, string $final, array $low, string $actor): void
    {
        if ($final === 'retake') {
            foreach ($low as $sub) {
                DB::table('pm_retakes')->insertOrIgnore(['school_year_id' => $y, 'student_id' => $sid, 'subject_id' => $sub['subject_id'],
                    'original_score' => $sub['year'], 'status' => 'pending', 'updated_by' => $actor, 'updated_at' => now()]);
            }
        } else {
            DB::table('pm_retakes')->where('school_year_id', $y)->where('student_id', $sid)->where('status', 'pending')->whereNull('score')->delete();
        }
    }

    /** Áp dụng gợi ý hệ thống cho các học sinh chưa có quyết định. */
    public function applyAuto(array $me, int $yearId, int $classId): array
    {
        Staff::requireManage($me);
        $y = $this->ev->yearId($yearId);
        $this->assertOpen($y, $classId);
        $n = 0;
        DB::transaction(function () use ($y, $classId, $me, &$n) {
            foreach ($this->ev->evaluate($y, $classId) as $s) {
                if ($s['final'] !== null || !$s['suggest']) continue;
                DB::table('pm_decisions')->insert(['school_year_id' => $y, 'student_id' => $s['student_id'], 'class_id' => $classId, 'final_result' => $s['suggest'],
                    'auto_result' => $s['auto'], 'gpa' => $s['gpa'], 'reason' => 'Theo gợi ý hệ thống', 'decided_by' => $me['name'], 'decided_at' => now()]);
                $this->syncRetakes($y, $s['student_id'], $s['suggest'], $s['low_subjects'], $me['name']);
                $this->audit($y, $classId, $s['student_id'], 'auto', null, $s['suggest'], 'Áp dụng gợi ý hệ thống', $me['name']);
                $n++;
            }
        });
        return ['applied' => $n];
    }

    // ----------------------------------------------------------- khóa / mở
    public function lock(array $me, int $yearId, int $classId, ?string $note): array
    {
        Staff::requireManage($me);
        $y = $this->ev->yearId($yearId);
        $this->assertOpen($y, $classId);
        $list = $this->ev->evaluate($y, $classId);
        if (!$list) throw new PromotionException('Lớp chưa có học sinh.', 404);
        $missing = array_filter($list, fn ($s) => $s['final'] === null);
        if ($missing) throw new PromotionException('Còn ' . count($missing) . ' học sinh chưa có quyết định. Hãy hoàn tất trước khi khóa sổ.', 422);
        $pending = DB::table('pm_retakes')->where('school_year_id', $y)->where('status', 'pending')
            ->whereIn('student_id', array_column($list, 'student_id'))->count();
        if ($pending) throw new PromotionException("Còn $pending môn thi lại chưa có điểm. Hãy nhập điểm thi lại trước khi khóa sổ.", 422);
        DB::table('pm_locks')->insert(['school_year_id' => $y, 'class_id' => $classId, 'locked_by' => $me['name'], 'locked_at' => now(), 'note' => $note]);
        $this->audit($y, $classId, null, 'lock', null, 'locked', $note, $me['name']);
        return ['locked' => true];
    }

    public function unlock(array $me, int $yearId, int $classId, ?string $note): array
    {
        Staff::requireManage($me);
        if (!$note || trim($note) === '') throw new PromotionException('Cần nhập lý do mở khóa.');
        $y = $this->ev->yearId($yearId);
        $n = DB::table('pm_locks')->where('school_year_id', $y)->where('class_id', $classId)->delete();
        if (!$n) throw new PromotionException('Lớp này chưa khóa sổ.', 404);
        $this->audit($y, $classId, null, 'unlock', 'locked', null, $note, $me['name']);
        return ['locked' => false];
    }

    // -------------------------------------------------------------- thi lại
    public function retakes(?int $yearId, ?string $status, ?int $classId): array
    {
        $y = $this->ev->yearId($yearId);
        $q = DB::table('pm_retakes as r')
            ->join('sm_students as st', 'st.id', '=', 'r.student_id')
            ->join('sm_subjects as sub', 'sub.id', '=', 'r.subject_id')
            ->join('sm_enrollments as e', function ($j) { $j->on('e.student_id', '=', 'r.student_id')->on('e.school_year_id', '=', 'r.school_year_id'); })
            ->join('sm_classes as c', 'c.id', '=', 'e.class_id')
            ->where('r.school_year_id', $y)
            ->when($status, fn ($q) => $q->where('r.status', $status))
            ->when($classId, fn ($q) => $q->where('e.class_id', $classId))
            ->orderBy('c.grade')->orderBy('c.name')->orderBy('st.full_name');
        $rows = $q->get(['r.id', 'r.student_id', 'st.code', 'st.full_name', 'c.id as class_id', 'c.name as class_name', 'r.subject_id', 'sub.name as subject',
            'r.original_score', 'r.exam_date', 'r.score', 'r.status', 'r.updated_by', 'r.updated_at'])->map(fn ($r) => (array) $r)->all();
        $counts = DB::table('pm_retakes')->where('school_year_id', $y)->selectRaw('status, COUNT(*) as n')->groupBy('status')->pluck('n', 'status')->all();
        return ['rows' => $rows, 'counts' => ['pending' => (int) ($counts['pending'] ?? 0), 'passed' => (int) ($counts['passed'] ?? 0), 'failed' => (int) ($counts['failed'] ?? 0)], 'year_id' => $y];
    }

    public function saveRetake(array $me, int $id, ?float $score, ?string $examDate): array
    {
        Staff::requireManage($me);
        if ($score !== null && ($score < 0 || $score > 10)) throw new PromotionException('Điểm phải từ 0 đến 10.');
        $r = DB::table('pm_retakes')->where('id', $id)->first();
        if (!$r) throw new PromotionException('Không tìm thấy dòng thi lại.', 404);
        $en = DB::table('sm_enrollments')->where('student_id', $r->student_id)->where('school_year_id', $r->school_year_id)->first();
        if ($en) $this->assertOpen((int) $r->school_year_id, (int) $en->class_id);
        $status = $score === null ? 'pending' : ($score >= 5 ? 'passed' : 'failed');
        DB::transaction(function () use ($r, $score, $examDate, $status, $me, $en) {
            DB::table('pm_retakes')->where('id', $r->id)->update(['score' => $score, 'exam_date' => $examDate ?: $r->exam_date, 'status' => $status, 'updated_by' => $me['name'], 'updated_at' => now()]);
            $this->audit((int) $r->school_year_id, $en ? (int) $en->class_id : null, (int) $r->student_id, 'retake_score', (string) $r->score, $score === null ? null : (string) $score, "Môn #{$r->subject_id}", $me['name']);
            $this->resolveStudent((int) $r->school_year_id, (int) $r->student_id, $en ? (int) $en->class_id : null, $me['name']);
        });
        return ['status' => $status];
    }

    /** Khi mọi môn thi lại đã có điểm: đạt hết -> lên lớp, còn môn chưa đạt -> ở lại lớp. */
    private function resolveStudent(int $y, int $sid, ?int $classId, string $actor): void
    {
        $rows = DB::table('pm_retakes')->where('school_year_id', $y)->where('student_id', $sid)->pluck('status')->all();
        if (!$rows || in_array('pending', $rows, true)) return;
        $dec = DB::table('pm_decisions')->where('school_year_id', $y)->where('student_id', $sid)->first();
        if (!$dec || $dec->final_result !== 'retake') return;
        $to = in_array('failed', $rows, true) ? 'retain' : 'promote';
        DB::table('pm_decisions')->where('id', $dec->id)->update(['final_result' => $to, 'reason' => $to === 'promote' ? 'Đạt kết quả thi lại' : 'Không đạt kết quả thi lại', 'decided_by' => $actor, 'decided_at' => now()]);
        $this->audit($y, $classId, $sid, 'retake_result', 'retake', $to, 'Tự động theo kết quả thi lại', $actor);
    }

    // ------------------------------------------------------------- nhật ký
    public function audits(?int $yearId, ?int $classId, int $page): array
    {
        $y = $this->ev->yearId($yearId);
        $per = 30;
        $q = DB::table('pm_audit as a')
            ->leftJoin('sm_students as st', 'st.id', '=', 'a.student_id')
            ->leftJoin('sm_classes as c', 'c.id', '=', 'a.class_id')
            ->where('a.school_year_id', $y)->when($classId, fn ($q) => $q->where('a.class_id', $classId));
        $total = (clone $q)->count();
        $rows = $q->orderByDesc('a.id')->forPage(max(1, $page), $per)
            ->get(['a.id', 'a.action', 'a.from_value', 'a.to_value', 'a.note', 'a.actor', 'a.created_at', 'st.full_name as student', 'st.code', 'c.name as class_name'])
            ->map(fn ($r) => (array) $r)->all();
        return ['rows' => $rows, 'total' => $total, 'page' => max(1, $page), 'pages' => (int) max(1, ceil($total / $per))];
    }

    // --------------------------------------------------------------- tìm kiếm
    public function search(string $q, ?int $yearId): array
    {
        $y = $this->ev->yearId($yearId);
        $q = trim($q);
        if (mb_strlen($q) < 2) return [];
        return DB::table('sm_enrollments as e')->join('sm_students as st', 'st.id', '=', 'e.student_id')->join('sm_classes as c', 'c.id', '=', 'e.class_id')
            ->where('e.school_year_id', $y)->where(fn ($w) => $w->where('st.full_name', 'like', "%$q%")->orWhere('st.code', 'like', "%$q%"))
            ->orderBy('st.full_name')->limit(12)->get(['st.id as student_id', 'st.code', 'st.full_name', 'c.id as class_id', 'c.name as class_name'])
            ->map(fn ($r) => (array) $r)->all();
    }

    // --------------------------------------------------------------- xuất file
    public function csv(?int $yearId, ?int $classId): string
    {
        $y = $this->ev->yearId($yearId);
        $out = fopen('php://temp', 'r+');
        fwrite($out, "\xEF\xBB\xBF");
        fputcsv($out, ['Lớp', 'Mã HS', 'Họ và tên', 'Điểm TB', 'Học lực', 'Hạnh kiểm', 'Số môn dưới 5', 'Gợi ý hệ thống', 'Quyết định', 'Lý do', 'Người quyết định', 'Thời gian']);
        foreach ($this->ev->evaluate($y, $classId) as $s) {
            fputcsv($out, [$s['class_name'], $s['code'], $s['full_name'], $s['gpa'], $s['rank'], $s['conduct'], $s['below5'], $s['auto_label'], $s['final_label'], $s['reason'], $s['decided_by'], $s['decided_at']]);
        }
        rewind($out);
        $csv = stream_get_contents($out);
        fclose($out);
        return $csv;
    }
}
