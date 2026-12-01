<?php

namespace Modules\NoticeCenter\Services;

use Illuminate\Support\Facades\DB;
use Modules\Catalog\Exceptions\CatalogException;
use Modules\NoticeCenter\Support\NoticeMeta;

/**
 * Xác định danh sách người nhận từ "đối tượng" của thông báo.
 * Mỗi người nhận là [type => student|teacher, id, class_id]; một người chỉ xuất hiện một lần.
 */
class AudienceResolver
{
    /** @return array<string,array{type:string,id:int,class_id:?int}> */
    public function resolve(array $a, int $yearId): array
    {
        $type = $a['type'] ?? 'all';
        if (! in_array($type, NoticeMeta::AUDIENCES, true)) {
            throw new CatalogException('Đối tượng nhận không hợp lệ.', 422);
        }
        $classIds = array_map('intval', $a['class_ids'] ?? []);
        $grades = array_map('intval', $a['grades'] ?? []);
        $studentIds = array_map('intval', $a['student_ids'] ?? []);
        $teacherIds = array_map('intval', $a['teacher_ids'] ?? []);
        $withHomeroom = (bool) ($a['include_homeroom'] ?? false);

        $out = [];
        $add = function (string $t, int $id, ?int $class) use (&$out) {
            $out["$t:$id"] ??= ['type' => $t, 'id' => $id, 'class_id' => $class];
        };

        $students = fn () => DB::table('sm_enrollments as e')->join('sm_classes as c', 'c.id', '=', 'e.class_id')->where('e.school_year_id', $yearId);
        $addStudents = function ($q) use ($add, $withHomeroom) {
            foreach ($q->get(['e.student_id', 'e.class_id', 'c.homeroom_teacher_id']) as $r) {
                $add('student', (int) $r->student_id, (int) $r->class_id);
                if ($withHomeroom && $r->homeroom_teacher_id) {
                    $add('teacher', (int) $r->homeroom_teacher_id, (int) $r->class_id);
                }
            }
        };

        switch ($type) {
            case 'all':
                $addStudents($students());
                foreach (DB::table('sm_teachers')->pluck('id') as $id) $add('teacher', (int) $id, null);
                break;
            case 'all_students':
                $addStudents($students());
                break;
            case 'all_teachers':
                foreach (DB::table('sm_teachers')->pluck('id') as $id) $add('teacher', (int) $id, null);
                break;
            case 'homeroom_teachers':
                $q = DB::table('sm_classes')->where('school_year_id', $yearId)->whereNotNull('homeroom_teacher_id');
                if ($teacherIds) $q->whereIn('homeroom_teacher_id', $teacherIds);
                if ($classIds) $q->whereIn('id', $classIds);
                foreach ($q->get(['id', 'homeroom_teacher_id']) as $c) $add('teacher', (int) $c->homeroom_teacher_id, (int) $c->id);
                break;
            case 'grade':
                if (! $grades) throw new CatalogException('Hãy chọn ít nhất một khối.', 422);
                $addStudents($students()->whereIn('c.grade', $grades));
                break;
            case 'class':
                if (! $classIds) throw new CatalogException('Hãy chọn ít nhất một lớp.', 422);
                $addStudents($students()->whereIn('e.class_id', $classIds));
                break;
            case 'students':
                if (! $studentIds) throw new CatalogException('Hãy chọn ít nhất một học sinh.', 422);
                $addStudents($students()->whereIn('e.student_id', $studentIds));
                break;
            case 'at_risk':
                $levels = array_values(array_intersect($a['risk_levels'] ?? ['high', 'watch'], ['high', 'watch']));
                $sem = (int) ($a['semester'] ?? 1);
                $q = DB::table('ntc_learning_tracking as t')->join('sm_classes as c', 'c.id', '=', 't.class_id')
                    ->where('t.school_year_id', $yearId)->where('t.semester', $sem)->whereIn('t.risk_level', $levels ?: ['high']);
                if ($classIds) $q->whereIn('t.class_id', $classIds);
                foreach ($q->get(['t.student_id', 't.class_id', 'c.homeroom_teacher_id']) as $r) {
                    $add('student', (int) $r->student_id, (int) $r->class_id);
                    if ($withHomeroom && $r->homeroom_teacher_id) $add('teacher', (int) $r->homeroom_teacher_id, (int) $r->class_id);
                }
                break;
        }

        return $out;
    }

    public function preview(array $a, int $yearId): array
    {
        $list = $this->resolve($a, $yearId);
        $students = array_filter($list, fn ($r) => $r['type'] === 'student');
        $teachers = array_filter($list, fn ($r) => $r['type'] === 'teacher');

        $sampleS = $students ? DB::table('sm_students')->whereIn('id', array_slice(array_column($students, 'id'), 0, 6))->pluck('full_name')->all() : [];
        $sampleT = $teachers ? DB::table('sm_teachers')->whereIn('id', array_slice(array_column($teachers, 'id'), 0, 4))->pluck('full_name')->all() : [];
        $classes = array_unique(array_filter(array_column($list, 'class_id')));

        return [
            'total' => count($list), 'students' => count($students), 'teachers' => count($teachers), 'classes' => count($classes),
            'sample' => array_merge($sampleS, $sampleT),
        ];
    }
}
