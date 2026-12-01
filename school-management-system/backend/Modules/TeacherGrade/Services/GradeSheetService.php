<?php

namespace Modules\TeacherGrade\Services;

use Illuminate\Support\Facades\DB;
use Modules\TeacherGrade\Exceptions\GradeException;
use Modules\TeacherGrade\Support\GradeRules;

/** Bảng điểm một lớp-môn-học kỳ: tải, lưu (an toàn, có nhật ký), xem lịch sử. */
class GradeSheetService
{
    public function __construct(private GradeScope $scope) {}

    private function subject(int $subjectId): object
    {
        $s = DB::table('sm_subjects')->where('id', $subjectId)->first(['id', 'name', 'kind', 'periods_per_week', 'color']);
        if (! $s) {
            throw new GradeException('Không tìm thấy môn học.', 404);
        }

        return $s;
    }

    private function classRow(array $ctx, int $classId): object
    {
        $c = DB::table('sm_classes')->where('id', $classId)->where('school_year_id', $ctx['year']->id)->first(['id', 'name', 'grade']);
        if (! $c) {
            throw new GradeException('Không tìm thấy lớp trong năm học hiện tại.', 404);
        }

        return $c;
    }

    private function fmt(?object $g): array
    {
        $o = ['id' => $g->id ?? null, 'version' => $g->updated_at ?? null, 'tbm' => isset($g->tbm) ? (float) $g->tbm : null,
            'assessment' => $g->assessment ?? null];
        foreach (GradeRules::COLUMNS as $c) {
            $o[$c] = isset($g->$c) ? (float) $g->$c : null;
        }

        return $o;
    }

    public function sheet(array $ctx, int $classId, int $subjectId, int $semester): array
    {
        $this->scope->assertSemester($semester);
        $this->scope->assertCanView($ctx, $classId);
        $class = $this->classRow($ctx, $classId);
        $subject = $this->subject($subjectId);
        $cs = DB::table('sm_class_subjects')->where('class_id', $classId)->where('subject_id', $subjectId)->first(['teacher_id']);
        if (! $cs) {
            throw new GradeException('Lớp này không học môn đó.', 404);
        }
        $teaches = $this->scope->teaches($ctx, $classId, $subjectId);
        $lock = $this->scope->lockState($ctx, $semester, $classId, $subjectId);
        $canEdit = $teaches && ! $ctx['read_only'] && $lock['open'];

        $students = $this->scope->classStudents((int) $ctx['year']->id, $classId);
        $grades = DB::table('sm_grades')->where('school_year_id', $ctx['year']->id)->where('semester', $semester)
            ->where('class_id', $classId)->where('subject_id', $subjectId)->get()->keyBy('student_id');

        $required = GradeRules::requiredTx((int) $subject->periods_per_week);
        $rows = [];
        $done = 0;
        $sum = 0.0;
        $n = 0;
        $dist = array_fill_keys(array_column(GradeRules::BANDS, 'key'), 0);
        $pass = ['Đạt' => 0, 'Chưa đạt' => 0];
        foreach ($students as $i => $st) {
            $g = $this->fmt($grades->get($st->id));
            $complete = $subject->kind === 'pass' ? $g['assessment'] !== null : $g['tbm'] !== null;
            if ($complete) {
                $done++;
            }
            if ($subject->kind === 'pass' && $g['assessment']) {
                $pass[$g['assessment']] = ($pass[$g['assessment']] ?? 0) + 1;
            }
            if ($g['tbm'] !== null) {
                $sum += $g['tbm'];
                $n++;
                $dist[GradeRules::band($g['tbm'])]++;
            }
            $rows[] = ['no' => $i + 1, 'student_id' => (int) $st->id, 'code' => $st->code, 'full_name' => $st->full_name,
                'gender' => $st->gender, 'birth_date' => $st->birth_date, 'grade' => $g, 'complete' => $complete];
        }

        return [
            'class' => ['id' => (int) $class->id, 'name' => $class->name, 'grade' => (int) $class->grade],
            'subject' => ['id' => (int) $subject->id, 'name' => $subject->name, 'kind' => $subject->kind,
                'color' => $subject->color, 'required_tx' => $required],
            'semester' => $semester,
            'teaches' => $teaches,
            'can_edit' => $canEdit,
            'lock' => $lock,
            'rows' => $rows,
            'stats' => [
                'total' => count($rows), 'done' => $done, 'avg' => $n ? round($sum / $n, 2) : null,
                'max' => $n ? max(array_map(fn ($r) => $r['grade']['tbm'] ?? 0, $rows)) : null,
                'min' => $n ? min(array_filter(array_map(fn ($r) => $r['grade']['tbm'], $rows), fn ($x) => $x !== null)) : null,
                'distribution' => $dist, 'pass' => $pass,
            ],
        ];
    }

    private function num(mixed $v, string $label, string $studentName): ?float
    {
        if ($v === null || $v === '') {
            return null;
        }
        if (! is_numeric($v)) {
            throw new GradeException("Điểm {$label} của {$studentName} không phải là số.", 422);
        }
        $f = (float) $v;
        if ($f < 0 || $f > 10) {
            throw new GradeException("Điểm {$label} của {$studentName} phải từ 0 đến 10.", 422);
        }

        return round($f, 1);
    }

    /**
     * Lưu điểm. Chỉ ghi những ô thực sự thay đổi. Mỗi thay đổi được ghi nhật ký.
     * - Sửa một điểm ĐÃ có sẵn bắt buộc có lý do.
     * - Nếu người khác đã sửa dòng đó từ lúc bạn mở bảng (version lệch) thì dòng đó bị bỏ qua và báo xung đột.
     */
    public function save(array $ctx, int $classId, int $subjectId, int $semester, array $rows, ?string $reason): array
    {
        $this->scope->assertCanEdit($ctx, $semester, $classId, $subjectId);
        $subject = $this->subject($subjectId);
        $isPass = $subject->kind === 'pass';
        if (count($rows) > 120) {
            throw new GradeException('Mỗi lần lưu tối đa 120 học sinh.', 422);
        }
        $yearId = (int) $ctx['year']->id;
        $valid = DB::table('sm_enrollments')->where('class_id', $classId)->where('school_year_id', $yearId)->pluck('student_id')->map(fn ($x) => (int) $x)->all();
        $names = DB::table('sm_students')->whereIn('id', array_column($rows, 'student_id'))->pluck('full_name', 'id');
        $reason = $reason !== null ? trim($reason) : null;

        // 1) Chuẩn hóa + kiểm tra toàn bộ trước khi ghi (sai một dòng thì không ghi dòng nào).
        $clean = [];
        foreach ($rows as $r) {
            $sid = (int) ($r['student_id'] ?? 0);
            if (! in_array($sid, $valid, true)) {
                throw new GradeException('Có học sinh không thuộc lớp này (mã ' . $sid . ').', 422);
            }
            $name = $names[$sid] ?? ('#' . $sid);
            $v = [];
            if ($isPass) {
                $a = $r['assessment'] ?? null;
                if ($a !== null && $a !== '' && ! in_array($a, GradeRules::PASS_VALUES, true)) {
                    throw new GradeException("Nhận xét của {$name} chỉ được là Đạt hoặc Chưa đạt.", 422);
                }
                $v['assessment'] = ($a === '' ? null : $a);
            } else {
                foreach (GradeRules::COLUMNS as $c) {
                    if (array_key_exists($c, $r)) {
                        $v[$c] = $this->num($r[$c], GradeRules::LABELS[$c], $name);
                    }
                }
            }
            $clean[$sid] = ['values' => $v, 'version' => $r['version'] ?? null];
        }

        $conflicts = [];
        $changes = [];
        $saved = [];
        $needReason = false;

        DB::transaction(function () use ($ctx, $classId, $subjectId, $semester, $isPass, $yearId, $clean, $names, $reason, &$conflicts, &$changes, &$saved, &$needReason) {
            $existing = DB::table('sm_grades')->where('school_year_id', $yearId)->where('semester', $semester)
                ->where('subject_id', $subjectId)->whereIn('student_id', array_keys($clean))->lockForUpdate()->get()->keyBy('student_id');

            // Quét trước: có ô nào là sửa điểm đã có không → cần lý do.
            $plan = [];
            foreach ($clean as $sid => $c) {
                $old = $existing->get($sid);
                if ($old && $c['version'] !== null && (string) $old->updated_at !== (string) $c['version']) {
                    $conflicts[] = ['student_id' => $sid, 'full_name' => $names[$sid] ?? ''];
                    continue;
                }
                $diff = [];
                foreach ($c['values'] as $col => $new) {
                    $o = $old->$col ?? null;
                    $o = ($o !== null && $col !== 'assessment') ? round((float) $o, 1) : $o;
                    if ($o !== $new) {
                        $diff[$col] = [$o, $new];
                        if ($o !== null) {
                            $needReason = true;
                        }
                    }
                }
                if ($diff) {
                    $plan[$sid] = ['old' => $old, 'diff' => $diff, 'values' => $c['values']];
                }
            }
            if ($needReason && (! $reason || mb_strlen($reason) < 5)) {
                throw new GradeException('Bạn đang sửa điểm đã nhập. Vui lòng ghi lý do điều chỉnh (tối thiểu 5 ký tự).', 422, ['need_reason' => true]);
            }

            foreach ($plan as $sid => $p) {
                $old = $p['old'];
                $merged = [];
                foreach (GradeRules::COLUMNS as $col) {
                    $merged[$col] = array_key_exists($col, $p['values']) ? $p['values'][$col] : ($old->$col ?? null);
                }
                $tbm = $isPass ? null : GradeRules::tbm($merged);
                $data = $isPass ? ['assessment' => $p['values']['assessment'] ?? null] : $merged + ['tbm' => $tbm];
                $now = now()->format('Y-m-d H:i:s');
                if ($old) {
                    DB::table('sm_grades')->where('id', $old->id)->update($data + ['updated_at' => $now]);
                    $gid = $old->id;
                } else {
                    $gid = DB::table('sm_grades')->insertGetId($data + [
                        'student_id' => $sid, 'school_year_id' => $yearId, 'semester' => $semester,
                        'subject_id' => $subjectId, 'class_id' => $classId, 'teacher_id' => $ctx['teacher']->id, 'updated_at' => $now,
                    ]);
                }
                // Nếu TB môn thay đổi vì tính lại, cũng ghi vết.
                $oldTbm = isset($old->tbm) ? round((float) $old->tbm, 1) : null;
                if (! $isPass && $oldTbm !== $tbm) {
                    $p['diff']['tbm'] = [$oldTbm, $tbm];
                }
                foreach ($p['diff'] as $col => [$o, $n]) {
                    $changes[] = [
                        'grade_id' => $gid, 'student_id' => $sid, 'school_year_id' => $yearId, 'semester' => $semester,
                        'class_id' => $classId, 'subject_id' => $subjectId, 'column_name' => $col,
                        'old_value' => $o === null ? null : (string) $o, 'new_value' => $n === null ? null : (string) $n,
                        'reason' => $o !== null && $col !== 'tbm' ? $reason : null,
                        'teacher_id' => $ctx['teacher']->id, 'account_id' => $ctx['actor']['id'],
                        'account_name' => mb_substr((string) $ctx['actor']['name'], 0, 80), 'ip' => $ctx['actor']['ip'] ?? null,
                        'created_at' => $now,
                    ];
                }
                $saved[] = $sid;
            }
            foreach (array_chunk($changes, 200) as $chunk) {
                DB::table('sm_grade_changes')->insert($chunk);
            }
        });

        if ($saved) {
            $cls = DB::table('sm_classes')->where('id', $classId)->value('name');
            $this->scope->log($ctx, 'grade.save', "Nhập điểm {$subject->name} lớp {$cls} HK{$semester}: " . count($saved) . ' học sinh, ' . count($changes) . ' thay đổi');
        }

        return ['saved' => count($saved), 'changes' => count($changes), 'conflicts' => $conflicts];
    }

    public function history(array $ctx, int $classId, int $subjectId, int $semester, ?int $studentId, int $limit = 100): array
    {
        $this->scope->assertCanView($ctx, $classId);
        $q = DB::table('sm_grade_changes as g')->join('sm_students as s', 's.id', '=', 'g.student_id')
            ->where('g.school_year_id', $ctx['year']->id)->where('g.class_id', $classId)
            ->where('g.subject_id', $subjectId)->where('g.semester', $semester);
        if ($studentId) {
            $q->where('g.student_id', $studentId);
        }

        return $q->orderByDesc('g.id')->limit(min($limit, 300))->get([
            'g.id', 'g.student_id', 's.full_name', 's.code', 'g.column_name', 'g.old_value', 'g.new_value',
            'g.reason', 'g.account_name', 'g.created_at',
        ])->map(fn ($r) => (array) $r + ['column_label' => GradeRules::LABELS[$r->column_name] ?? $r->column_name])->all();
    }
}
