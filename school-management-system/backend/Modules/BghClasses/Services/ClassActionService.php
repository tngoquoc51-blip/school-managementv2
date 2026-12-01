<?php

namespace Modules\BghClasses\Services;

use DomainException;
use Illuminate\Support\Facades\DB;

/**
 * Thao tác (ghi dữ liệu) của Ban Giám hiệu trên lớp học.
 * Mọi thao tác đều ghi nhật ký (sm_bgh_class_logs) và gửi thông báo hệ thống (sm_notifications).
 * $actor = ['name' => ..., 'role' => principal|vice_principal|super_admin]
 */
class ClassActionService
{
    public const STATUSES = ['active', 'closed'];
    public const NOTE_KINDS = ['directive', 'note', 'praise'];
    public const PRIORITIES = ['normal', 'high', 'urgent'];

    public function __construct(private ClassMetricsService $metrics) {}

    private function fail(string $m): never
    {
        throw new DomainException($m);
    }

    private function name(array $a): string
    {
        return mb_substr(($a['title'] ?? '') . ' ' . ($a['name'] ?? 'Hệ thống'), 0, 80);
    }

    private function log(string $action, array $d, array $actor): void
    {
        DB::table('sm_bgh_class_logs')->insert([
            'class_id' => $d['class_id'] ?? null, 'student_id' => $d['student_id'] ?? null, 'teacher_id' => $d['teacher_id'] ?? null,
            'action' => $action, 'actor' => $this->name($actor), 'detail' => json_encode($d['detail'] ?? [], JSON_UNESCAPED_UNICODE),
            'ip' => request()->ip(), 'created_at' => now(),
        ]);
    }

    private function notify(string $title, string $body, array $actor, string $priority = 'normal'): void
    {
        try {
            DB::table('sm_notifications')->insert([
                'title' => mb_substr($title, 0, 255), 'body' => $body, 'type' => 'class', 'priority' => $priority,
                'audience' => 'staff', 'sender_name' => $this->name($actor), 'created_at' => now(),
            ]);
        } catch (\Throwable) {
            // thông báo lỗi không được làm hỏng thao tác chính
        }
    }

    private function cls(int $id): object
    {
        $c = DB::table('sm_classes')->where('id', $id)->first();
        if (!$c) $this->fail('Không tìm thấy lớp học.');
        return $c;
    }

    private function size(int $classId, int $yearId): int
    {
        return (int) DB::table('sm_enrollments as e')->join('sm_students as s', 's.id', '=', 'e.student_id')
            ->where('e.class_id', $classId)->where('e.school_year_id', $yearId)->where('s.status', 'active')->count();
    }

    private function checkHomeroom(int $yearId, ?int $teacherId, ?int $exceptClass): void
    {
        if (!$teacherId) return;
        $t = DB::table('sm_teachers')->where('id', $teacherId)->first();
        if (!$t) $this->fail('Giáo viên không tồn tại.');
        if ($t->status !== 'active') $this->fail("Giáo viên {$t->full_name} không còn đang công tác.");
        $other = DB::table('sm_classes')->where('school_year_id', $yearId)->where('homeroom_teacher_id', $teacherId)
            ->when($exceptClass, fn ($q) => $q->where('id', '<>', $exceptClass))->first(['id', 'name']);
        if ($other) $this->fail("Giáo viên {$t->full_name} đang chủ nhiệm lớp {$other->name} trong năm học này.");
    }

    // ------------------------------------------------------------------ lớp học
    public function createClass(array $d, array $actor): array
    {
        $year = (int) $d['school_year_id'];
        if (!DB::table('sm_school_years')->where('id', $year)->exists()) $this->fail('Năm học không tồn tại.');
        $name = strtoupper(trim($d['name']));
        if (DB::table('sm_classes')->where('school_year_id', $year)->where('name', $name)->exists()) $this->fail("Lớp $name đã tồn tại trong năm học này.");
        if (!in_array((int) $d['grade'], [10, 11, 12], true)) $this->fail('Khối lớp chỉ có thể là 10, 11 hoặc 12.');
        $capacity = (int) ($d['capacity'] ?? 45);
        $hr = $d['homeroom_teacher_id'] ?? null;
        $this->checkHomeroom($year, $hr, null);
        $room = isset($d['room']) && trim($d['room']) !== '' ? trim($d['room']) : null;
        if ($room) $this->checkRoom($year, $room, null);

        return DB::transaction(function () use ($year, $name, $d, $capacity, $hr, $room, $actor) {
            $id = DB::table('sm_classes')->insertGetId([
                'school_year_id' => $year, 'grade' => (int) $d['grade'], 'name' => $name, 'homeroom_teacher_id' => $hr ?: null, 'room' => $room,
                'capacity' => $capacity, 'status' => 'active', 'note' => $d['note'] ?? null, 'created_at' => now(), 'updated_at' => now(),
            ]);
            $subs = DB::table('sm_subjects')->where('status', 'active')->whereRaw('FIND_IN_SET(?, grades)', [(string) $d['grade']])->pluck('id');
            $this->log('class.create', ['class_id' => $id, 'teacher_id' => $hr, 'detail' => ['name' => $name, 'grade' => $d['grade'], 'capacity' => $capacity, 'subjects_to_assign' => $subs->count()]], $actor);
            $this->notify("Lớp mới: $name", "BGH đã tạo lớp $name (khối {$d['grade']}), sĩ số tối đa $capacity. Cần phân công giáo viên cho {$subs->count()} môn học.", $actor);
            return ['id' => $id, 'name' => $name, 'subjects_to_assign' => $subs->count()];
        });
    }

    private function checkRoom(int $yearId, string $room, ?int $except): void
    {
        $o = DB::table('sm_classes')->where('school_year_id', $yearId)->where('room', $room)->where('status', 'active')
            ->when($except, fn ($q) => $q->where('id', '<>', $except))->value('name');
        if ($o) $this->fail("Phòng $room đã được xếp cho lớp $o.");
    }

    public function updateClass(int $id, array $d, array $actor): array
    {
        $c = $this->cls($id);
        $new = [];
        if (isset($d['name'])) {
            $name = strtoupper(trim($d['name']));
            if (DB::table('sm_classes')->where('school_year_id', $c->school_year_id)->where('name', $name)->where('id', '<>', $id)->exists()) $this->fail("Lớp $name đã tồn tại trong năm học này.");
            $new['name'] = $name;
        }
        if (isset($d['grade'])) {
            if (!in_array((int) $d['grade'], [10, 11, 12], true)) $this->fail('Khối lớp chỉ có thể là 10, 11 hoặc 12.');
            if ((int) $d['grade'] !== (int) $c->grade && $this->size($id, (int) $c->school_year_id) > 0) $this->fail('Lớp đã có học sinh nên không thể đổi khối.');
            $new['grade'] = (int) $d['grade'];
        }
        if (isset($d['capacity'])) {
            $cap = (int) $d['capacity'];
            $size = $this->size($id, (int) $c->school_year_id);
            if ($cap < $size) $this->fail("Sĩ số tối đa không được nhỏ hơn số học sinh hiện có ($size).");
            $new['capacity'] = $cap;
        }
        if (array_key_exists('room', $d)) {
            $room = trim((string) $d['room']) !== '' ? trim($d['room']) : null;
            if ($room && $c->status === 'active') $this->checkRoom((int) $c->school_year_id, $room, $id);
            $new['room'] = $room;
        }
        if (array_key_exists('note', $d)) $new['note'] = $d['note'] ?: null;
        if (!$new) $this->fail('Không có thay đổi nào để lưu.');
        $new['updated_at'] = now();

        $diff = [];
        foreach ($new as $k => $v) if ($k !== 'updated_at' && (string) $v !== (string) ($c->$k ?? '')) $diff[$k] = ['from' => $c->$k ?? null, 'to' => $v];
        DB::table('sm_classes')->where('id', $id)->update($new);
        if ($diff) $this->log('class.update', ['class_id' => $id, 'detail' => $diff], $actor);
        return ['id' => $id];
    }

    public function setStatus(int $id, string $status, array $actor): array
    {
        $c = $this->cls($id);
        if (!in_array($status, self::STATUSES, true)) $this->fail('Trạng thái không hợp lệ.');
        if ($status === 'closed' && $this->size($id, (int) $c->school_year_id) > 0) $this->fail('Lớp còn học sinh. Hãy chuyển hết học sinh sang lớp khác trước khi đóng lớp.');
        DB::table('sm_classes')->where('id', $id)->update(['status' => $status, 'updated_at' => now()]);
        $this->log('class.status', ['class_id' => $id, 'detail' => ['from' => $c->status, 'to' => $status]], $actor);
        $this->notify("Lớp {$c->name}: " . ($status === 'closed' ? 'đã đóng' : 'mở lại'), "BGH đã " . ($status === 'closed' ? 'đóng' : 'mở lại') . " lớp {$c->name}.", $actor);
        return ['status' => $status];
    }

    public function deleteClass(int $id, array $actor): array
    {
        $c = $this->cls($id);
        if (!in_array($actor['role'] ?? '', ['principal', 'super_admin'], true)) $this->fail('Chỉ Hiệu trưởng hoặc Quản trị mới được xóa lớp.');
        $uses = [
            'học sinh' => DB::table('sm_enrollments')->where('class_id', $id)->count(), 'điểm' => DB::table('sm_grades')->where('class_id', $id)->count(),
            'bản ghi điểm danh' => DB::table('sm_att_records')->where('class_id', $id)->count(), 'tiết thời khóa biểu' => DB::table('sm_timetable')->where('class_id', $id)->count(),
            'hồ sơ kỷ luật' => DB::table('sm_disc_records')->where('class_id', $id)->count(),
        ];
        $used = array_filter($uses);
        if ($used) $this->fail("Lớp {$c->name} đã có dữ liệu (" . implode(', ', array_map(fn ($k, $v) => "$v $k", array_keys($used), $used)) . '). Hãy đóng lớp thay vì xóa.');
        DB::transaction(function () use ($id, $c, $actor) {
            DB::table('sm_class_subjects')->where('class_id', $id)->delete();
            DB::table('sm_classes')->where('id', $id)->delete();
            $this->log('class.delete', ['class_id' => null, 'detail' => ['name' => $c->name, 'grade' => $c->grade]], $actor);
        });
        return ['id' => $id];
    }

    // ------------------------------------------------------------------ giáo viên chủ nhiệm / bộ môn
    public function setHomeroom(int $id, ?int $teacherId, bool $swap, array $actor): array
    {
        $c = $this->cls($id);
        $year = (int) $c->school_year_id;
        $old = $c->homeroom_teacher_id ? (int) $c->homeroom_teacher_id : null;
        if ($old === $teacherId) $this->fail('Giáo viên này đã là chủ nhiệm lớp.');

        return DB::transaction(function () use ($id, $c, $year, $old, $teacherId, $swap, $actor) {
            $swapped = null;
            if ($teacherId) {
                $t = DB::table('sm_teachers')->where('id', $teacherId)->first();
                if (!$t) $this->fail('Giáo viên không tồn tại.');
                if ($t->status !== 'active') $this->fail("Giáo viên {$t->full_name} không còn đang công tác.");
                $other = DB::table('sm_classes')->where('school_year_id', $year)->where('homeroom_teacher_id', $teacherId)->where('id', '<>', $id)->first(['id', 'name']);
                if ($other) {
                    if (!$swap) $this->fail("Giáo viên {$t->full_name} đang chủ nhiệm lớp {$other->name}. Chọn “hoán đổi” để đổi chỗ chủ nhiệm hai lớp.");
                    DB::table('sm_classes')->where('id', $other->id)->update(['homeroom_teacher_id' => null]); // tránh trùng khi hoán đổi
                    $swapped = $other;
                }
            }
            DB::table('sm_classes')->where('id', $id)->update(['homeroom_teacher_id' => $teacherId, 'updated_at' => now()]);
            if ($swapped) DB::table('sm_classes')->where('id', $swapped->id)->update(['homeroom_teacher_id' => $old, 'updated_at' => now()]);

            $names = DB::table('sm_teachers')->whereIn('id', array_filter([$old, $teacherId]))->pluck('full_name', 'id');
            $this->log('homeroom.set', ['class_id' => $id, 'teacher_id' => $teacherId, 'detail' => [
                'from' => $old ? ($names[$old] ?? $old) : null, 'to' => $teacherId ? ($names[$teacherId] ?? $teacherId) : null, 'swap_with' => $swapped?->name,
            ]], $actor);
            $msg = $teacherId
                ? ($names[$teacherId] ?? 'Giáo viên') . " được phân công chủ nhiệm lớp {$c->name}" . ($swapped ? ", lớp {$swapped->name} chuyển sang " . ($old ? ($names[$old] ?? '') : 'chưa có chủ nhiệm') : '') . '.'
                : "Lớp {$c->name} hiện chưa có giáo viên chủ nhiệm.";
            $this->notify("Phân công chủ nhiệm lớp {$c->name}", $msg, $actor, $teacherId ? 'normal' : 'high');
            return ['id' => $id, 'swapped_with' => $swapped?->name];
        });
    }

    public function setSubjectTeacher(int $classId, int $subjectId, ?int $teacherId, bool $force, array $actor): array
    {
        $c = $this->cls($classId);
        $cs = DB::table('sm_class_subjects')->where('class_id', $classId)->where('subject_id', $subjectId)->first();
        $sub = DB::table('sm_subjects')->where('id', $subjectId)->first();
        if (!$sub) $this->fail('Môn học không tồn tại.');
        if ($teacherId) {
            $t = DB::table('sm_teachers')->where('id', $teacherId)->first();
            if (!$t) $this->fail('Giáo viên không tồn tại.');
            if ($t->status !== 'active') $this->fail("Giáo viên {$t->full_name} không còn đang công tác.");
            $qualified = DB::table('sm_tch_subjects')->where('teacher_id', $teacherId)->where('subject_id', $subjectId)->exists() || (int) $t->main_subject_id === $subjectId;
            if (!$qualified && !$force) $this->fail("Giáo viên {$t->full_name} chưa được khai báo dạy môn {$sub->name}. Bật “vẫn phân công” nếu BGH quyết định phân công.");
        }
        $before = $cs?->teacher_id;
        if (!$teacherId) {
            // Hệ thống bắt buộc mỗi môn của lớp phải có giáo viên: chỉ bỏ phân công được khi môn chưa có tiết nào.
            if (!$cs) $this->fail('Môn này chưa được phân công.');
            $slots = DB::table('sm_timetable')->where('class_subject_id', $cs->id)->count();
            if ($slots > 0) $this->fail("Môn {$sub->name} đang có $slots tiết trong thời khóa biểu. Hãy đổi sang giáo viên khác thay vì bỏ trống.");
            try {
                DB::table('sm_class_subjects')->where('id', $cs->id)->delete();
            } catch (\Throwable) {
                $this->fail("Môn {$sub->name} đã có dữ liệu liên quan (điểm, bài tập…) nên không thể bỏ phân công. Hãy đổi sang giáo viên khác.");
            }
        } elseif ($cs) {
            DB::table('sm_class_subjects')->where('id', $cs->id)->update(['teacher_id' => $teacherId]);
        } else {
            DB::table('sm_class_subjects')->insert(['class_id' => $classId, 'subject_id' => $subjectId, 'teacher_id' => $teacherId]);
        }
        $names = DB::table('sm_teachers')->whereIn('id', array_filter([$before, $teacherId]))->pluck('full_name', 'id');
        $this->log('subject.teacher', ['class_id' => $classId, 'teacher_id' => $teacherId, 'detail' => ['subject' => $sub->name, 'from' => $before ? ($names[$before] ?? $before) : null, 'to' => $teacherId ? ($names[$teacherId] ?? $teacherId) : null]], $actor);
        $this->notify("Phân công giảng dạy lớp {$c->name}", "Môn {$sub->name}: " . ($teacherId ? ($names[$teacherId] ?? '') : 'chưa phân công') . '.', $actor);
        return ['class_id' => $classId, 'subject_id' => $subjectId];
    }

    // ------------------------------------------------------------------ chuyển lớp
    public function transfer(array $studentIds, int $toClassId, string $reason, ?string $effective, bool $allowCross, bool $force, array $actor): array
    {
        $to = $this->cls($toClassId);
        if ($to->status !== 'active') $this->fail("Lớp {$to->name} đã đóng, không nhận thêm học sinh.");
        $year = (int) $to->school_year_id;
        $effective = $effective ?: date('Y-m-d');

        return DB::transaction(function () use ($studentIds, $to, $toClassId, $year, $reason, $effective, $allowCross, $force, $actor) {
            $enr = DB::table('sm_enrollments as e')->join('sm_students as s', 's.id', '=', 'e.student_id')->join('sm_classes as c', 'c.id', '=', 'e.class_id')
                ->whereIn('e.student_id', $studentIds)->where('e.school_year_id', $year)->lockForUpdate()
                ->get(['e.id as eid', 'e.student_id', 'e.class_id', 's.full_name', 's.status', 'c.name as from_name', 'c.grade as from_grade']);
            $moving = []; $errors = [];
            foreach ($studentIds as $sid) {
                $e = $enr->firstWhere('student_id', $sid);
                if (!$e) { $errors[] = "Học sinh #$sid chưa được xếp lớp trong năm học này."; continue; }
                if ((int) $e->class_id === $toClassId) { $errors[] = "{$e->full_name} đã học lớp {$to->name}."; continue; }
                if ($e->status !== 'active') { $errors[] = "{$e->full_name} không còn ở trạng thái đang học."; continue; }
                if ((int) $e->from_grade !== (int) $to->grade && !$allowCross) { $errors[] = "{$e->full_name}: lớp {$e->from_name} khác khối với lớp {$to->name}."; continue; }
                $moving[] = $e;
            }
            if (!$moving) $this->fail($errors ? implode(' ', array_slice($errors, 0, 3)) : 'Không có học sinh nào được chuyển.');

            $size = $this->size($toClassId, $year);
            if ($size + count($moving) > (int) $to->capacity && !$force) {
                $this->fail("Lớp {$to->name} chỉ còn " . max(0, $to->capacity - $size) . " chỗ (sĩ số tối đa {$to->capacity}), không đủ nhận " . count($moving) . ' học sinh.');
            }

            $batch = 'CL' . date('ymd') . '-' . str_pad((string) (DB::table('sm_bgh_class_transfers')->whereDate('created_at', date('Y-m-d'))->distinct()->count('batch_code') + 1), 3, '0', STR_PAD_LEFT);
            $rows = [];
            foreach ($moving as $e) {
                DB::table('sm_enrollments')->where('id', $e->eid)->update(['class_id' => $toClassId]);
                DB::table('sm_students')->where('id', $e->student_id)->where('class_id', $e->class_id)->update(['class_id' => $toClassId]);
                // rời chức vụ và tổ của lớp cũ
                DB::table('sm_class_officers')->where('class_id', $e->class_id)->where('school_year_id', $year)->where('student_id', $e->student_id)->delete();
                $groupIds = DB::table('sm_class_groups')->where('class_id', $e->class_id)->where('school_year_id', $year)->pluck('id');
                if ($groupIds->isNotEmpty()) {
                    DB::table('sm_class_group_members')->whereIn('group_id', $groupIds)->where('student_id', $e->student_id)->delete();
                    DB::table('sm_class_groups')->whereIn('id', $groupIds)->where('leader_student_id', $e->student_id)->update(['leader_student_id' => null]);
                }
                $rows[] = ['batch_code' => $batch, 'student_id' => $e->student_id, 'school_year_id' => $year, 'from_class_id' => $e->class_id, 'to_class_id' => $toClassId,
                    'reason' => mb_substr($reason, 0, 255), 'effective_date' => $effective, 'created_by' => $this->name($actor), 'created_at' => now()];
                $this->log('student.transfer', ['class_id' => $toClassId, 'student_id' => $e->student_id, 'detail' => ['from' => $e->from_name, 'to' => $to->name, 'batch' => $batch, 'reason' => $reason]], $actor);
            }
            DB::table('sm_bgh_class_transfers')->insert($rows);
            $this->notify("Chuyển lớp: {$to->name}", count($moving) . " học sinh chuyển vào lớp {$to->name} (mã $batch). Lý do: $reason", $actor);
            return ['batch' => $batch, 'moved' => count($moving), 'errors' => $errors, 'size_after' => $size + count($moving), 'capacity' => (int) $to->capacity];
        });
    }

    // ------------------------------------------------------------------ chỉ đạo / ghi chú / cờ theo dõi
    public function addNote(int $classId, array $d, array $actor): array
    {
        $c = $this->cls($classId);
        $id = DB::table('sm_bgh_class_notes')->insertGetId([
            'class_id' => $classId, 'school_year_id' => $c->school_year_id, 'kind' => $d['kind'], 'title' => trim($d['title']), 'content' => $d['content'] ?? null,
            'priority' => $d['priority'] ?? 'normal', 'status' => 'open', 'due_date' => $d['due_date'] ?? null, 'created_by' => $this->name($actor), 'created_by_role' => $actor['role'] ?? null, 'created_at' => now(),
        ]);
        $this->log('note.create', ['class_id' => $classId, 'detail' => ['kind' => $d['kind'], 'title' => $d['title'], 'priority' => $d['priority'] ?? 'normal']], $actor);
        if ($d['kind'] === 'directive') {
            $this->notify("Chỉ đạo lớp {$c->name}: " . trim($d['title']), ($d['content'] ?? '') . ($d['due_date'] ? " Hạn: {$d['due_date']}." : ''), $actor, ($d['priority'] ?? 'normal') === 'normal' ? 'normal' : 'high');
        }
        return ['id' => $id];
    }

    public function setNoteStatus(int $id, string $status, array $actor): array
    {
        $n = DB::table('sm_bgh_class_notes')->where('id', $id)->first();
        if (!$n) $this->fail('Không tìm thấy chỉ đạo/ghi chú.');
        if (!in_array($status, ['open', 'done'], true)) $this->fail('Trạng thái không hợp lệ.');
        DB::table('sm_bgh_class_notes')->where('id', $id)->update($status === 'done'
            ? ['status' => 'done', 'done_at' => now(), 'done_by' => $this->name($actor)] : ['status' => 'open', 'done_at' => null, 'done_by' => null]);
        $this->log('note.' . $status, ['class_id' => $n->class_id, 'detail' => ['title' => $n->title]], $actor);
        return ['id' => $id, 'status' => $status];
    }

    public function deleteNote(int $id, array $actor): array
    {
        $n = DB::table('sm_bgh_class_notes')->where('id', $id)->first();
        if (!$n) $this->fail('Không tìm thấy chỉ đạo/ghi chú.');
        DB::table('sm_bgh_class_notes')->where('id', $id)->delete();
        $this->log('note.delete', ['class_id' => $n->class_id, 'detail' => ['title' => $n->title]], $actor);
        return ['id' => $id];
    }

    public function setFlag(int $classId, int $level, string $reason, ?string $review, array $actor): array
    {
        $c = $this->cls($classId);
        if ($level < 1 || $level > 3) $this->fail('Mức theo dõi chỉ có thể là 1, 2 hoặc 3.');
        DB::table('sm_bgh_class_flags')->updateOrInsert(['class_id' => $classId], ['level' => $level, 'reason' => trim($reason), 'review_date' => $review ?: null, 'set_by' => $this->name($actor), 'set_at' => now()]);
        $this->log('flag.set', ['class_id' => $classId, 'detail' => ['level' => $level, 'reason' => $reason, 'review_date' => $review]], $actor);
        $this->notify("Theo dõi lớp {$c->name} (mức $level)", $reason, $actor, $level >= 3 ? 'high' : 'normal');
        return ['class_id' => $classId, 'level' => $level];
    }

    public function clearFlag(int $classId, array $actor): array
    {
        $c = $this->cls($classId);
        $n = DB::table('sm_bgh_class_flags')->where('class_id', $classId)->delete();
        if (!$n) $this->fail('Lớp này không có cờ theo dõi.');
        $this->log('flag.clear', ['class_id' => $classId], $actor);
        return ['class_id' => $classId];
    }

    // ------------------------------------------------------------------ cấu hình ngưỡng
    public function saveSettings(array $d, array $actor): array
    {
        if (!in_array($actor['role'] ?? '', ['principal', 'super_admin'], true)) $this->fail('Chỉ Hiệu trưởng hoặc Quản trị mới được đổi ngưỡng cảnh báo.');
        if (isset($d['att_bad'], $d['att_warn']) && $d['att_bad'] > $d['att_warn']) $this->fail('Ngưỡng báo động chuyên cần phải thấp hơn ngưỡng cảnh báo.');
        if (isset($d['avg_bad'], $d['avg_warn']) && $d['avg_bad'] > $d['avg_warn']) $this->fail('Ngưỡng báo động điểm phải thấp hơn ngưỡng cảnh báo.');
        foreach (['window_days', 'att_warn', 'att_bad', 'avg_warn', 'avg_bad', 'disc_warn', 'min_size', 'debt_warn_pct'] as $k) {
            if (isset($d[$k]) && $d[$k] !== '') DB::table('sm_bgh_class_settings')->updateOrInsert(['skey' => $k], ['svalue' => (string) $d[$k]]);
        }
        $this->log('settings.update', ['detail' => $d], $actor);
        return $this->metrics->settings();
    }
}
