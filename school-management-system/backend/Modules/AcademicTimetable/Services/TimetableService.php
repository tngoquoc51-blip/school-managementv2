<?php

namespace Modules\AcademicTimetable\Services;

use DomainException;
use Illuminate\Support\Facades\DB;
use Throwable;

/**
 * Quản lý thời khóa biểu của Giáo vụ (sm_timetable).
 *  - weekday: thứ hai = 2 … thứ bảy = 7 (khớp toàn hệ thống); period = id của sm_periods (tiết 1..5).
 *  - Mỗi ô (lớp, thứ, tiết) trỏ tới sm_class_subjects (môn + giáo viên của lớp đó).
 *  - Quy tắc cứng: một giáo viên không được dạy hai lớp cùng thứ và tiết. Vi phạm sẽ bị từ chối.
 *  - Quy tắc mềm (chỉ cảnh báo): vượt định mức tiết/tuần của môn, quá số tiết cùng môn trong ngày.
 */
class TimetableService
{
    public const WEEKDAYS = [2 => 'Thứ hai', 3 => 'Thứ ba', 4 => 'Thứ tư', 5 => 'Thứ năm', 6 => 'Thứ sáu', 7 => 'Thứ bảy'];

    /* ===================================================================
     *  CÀI ĐẶT, NHẬT KÝ, THÔNG BÁO
     * =================================================================== */

    public function settings(): array
    {
        $rows = [];
        try {
            $rows = DB::table('sm_tt_settings')->pluck('svalue', 'skey')->all();
        } catch (Throwable $e) {
            // chưa import SQL: dùng mặc định
        }
        return [
            'locked' => ($rows['locked'] ?? '0') === '1',
            'max_teacher_periods' => max(1, (int) ($rows['max_teacher_periods'] ?? 24)),
            'max_same_day' => max(1, (int) ($rows['max_same_day'] ?? 2)),
            'lock_note' => (string) ($rows['lock_note'] ?? ''),
        ];
    }

    public function saveSettings(array $actor, array $d): array
    {
        $old = $this->settings();
        $map = ['max_teacher_periods' => (string) (int) ($d['max_teacher_periods'] ?? $old['max_teacher_periods']), 'max_same_day' => (string) (int) ($d['max_same_day'] ?? $old['max_same_day']),
            'locked' => array_key_exists('locked', $d) ? ($d['locked'] ? '1' : '0') : ($old['locked'] ? '1' : '0'), 'lock_note' => (string) ($d['lock_note'] ?? $old['lock_note'])];
        foreach ($map as $k => $v) {
            DB::table('sm_tt_settings')->updateOrInsert(['skey' => $k], ['svalue' => mb_substr($v, 0, 255), 'updated_at' => DB::raw('NOW()')]);
        }
        $new = $this->settings();
        if ($new['locked'] !== $old['locked']) {
            $this->audit($actor, $new['locked'] ? 'lock' : 'unlock', [], $new['locked'] ? 'Khóa thời khóa biểu' : 'Mở khóa thời khóa biểu', $new['lock_note'] ?: null);
        }
        return $new;
    }

    private function mustBeEditable(): void
    {
        $s = $this->settings();
        if ($s['locked']) {
            throw new DomainException('Thời khóa biểu đang bị khóa' . ($s['lock_note'] ? ': ' . $s['lock_note'] : '') . '. Hãy mở khóa trong tab Cài đặt trước khi chỉnh sửa.');
        }
    }

    private function audit(array $actor, string $action, array $f, ?string $newLabel = null, ?string $note = null): void
    {
        try {
            DB::table('sm_tt_audit')->insert([
                'staff_id' => $actor['id'] ?? null, 'staff_name' => $actor['name'], 'action' => $action, 'class_id' => $f['class_id'] ?? null, 'class_name' => $f['class_name'] ?? null,
                'weekday' => $f['weekday'] ?? null, 'period' => $f['period'] ?? null, 'old_label' => $f['old_label'] ?? null, 'new_label' => $newLabel ?? ($f['new_label'] ?? null),
                'teacher_id' => $f['teacher_id'] ?? null, 'old_teacher_id' => $f['old_teacher_id'] ?? null, 'notified' => in_array($action, ['set', 'clear', 'move', 'swap', 'autofill'], true) ? 0 : 1,
                'note' => $note ? mb_substr($note, 0, 255) : null, 'created_at' => DB::raw('NOW()'),
            ]);
        } catch (Throwable $e) {
            // chưa import SQL: bỏ qua nhật ký, không làm hỏng thao tác chính
        }
    }

    private function notifyTeacher(int $teacherId, string $title, string $body): void
    {
        try {
            DB::table('sm_nt_items')->insert([
                'kind' => 'event', 'priority' => 'normal', 'title' => mb_substr($title, 0, 200), 'body' => $body, 'link' => '/teacher/timetable', 'audience' => 'teacher', 'teacher_id' => $teacherId,
                'sender_name' => 'Giáo vụ', 'sender_role' => 'system', 'pinned' => 0, 'status' => 'active', 'expires_at' => null, 'created_at' => gmdate('Y-m-d H:i:s'), 'updated_at' => gmdate('Y-m-d H:i:s'),
            ]);
        } catch (Throwable $e) {
            // chưa cài Trung tâm thông báo giáo viên
        }
    }

    /** Gửi một thông báo tổng hợp cho từng giáo viên bị ảnh hưởng bởi các thay đổi chưa công bố. */
    public function publish(array $actor): array
    {
        $rows = DB::table('sm_tt_audit')->where('notified', 0)->whereIn('action', ['set', 'clear', 'move', 'swap', 'autofill'])->orderBy('id')->get();
        $by = [];
        foreach ($rows as $r) {
            foreach (array_unique(array_filter([(int) $r->teacher_id, (int) $r->old_teacher_id])) as $tid) {
                $by[$tid][] = self::WEEKDAYS[(int) $r->weekday] . ' tiết ' . $r->period . ' lớp ' . $r->class_name . ': ' . ($r->new_label ?: 'bỏ tiết') ;
            }
        }
        foreach ($by as $tid => $lines) {
            $lines = array_values(array_unique($lines));
            $this->notifyTeacher($tid, 'Thời khóa biểu của bạn có thay đổi', 'Giáo vụ vừa cập nhật ' . count($lines) . ' tiết của bạn: ' . implode('; ', array_slice($lines, 0, 6)) . (count($lines) > 6 ? '; …' : '') . '. Mở Thời khóa biểu để xem chi tiết.');
        }
        if ($rows->isNotEmpty()) {
            DB::table('sm_tt_audit')->whereIn('id', $rows->pluck('id')->all())->update(['notified' => 1]);
        }
        $this->audit($actor, 'publish', [], 'Công bố thay đổi cho ' . count($by) . ' giáo viên');
        return ['teachers' => count($by), 'changes' => $rows->count()];
    }

    public function auditList(int $page, int $per): array
    {
        try {
            $q = DB::table('sm_tt_audit');
            $total = (clone $q)->count();
            $rows = $q->orderByDesc('id')->forPage(max(1, $page), $per)->get()->map(fn ($r) => (array) $r)->all();
            return ['rows' => $rows, 'total' => (int) $total, 'pending_publish' => (int) DB::table('sm_tt_audit')->where('notified', 0)->whereIn('action', ['set', 'clear', 'move', 'swap', 'autofill'])->count()];
        } catch (Throwable $e) {
            return ['rows' => [], 'total' => 0, 'pending_publish' => 0];
        }
    }

    /* ===================================================================
     *  DỮ LIỆU NỀN
     * =================================================================== */

    private function year(): object
    {
        $y = DB::table('sm_school_years')->where('is_current', 1)->first() ?: DB::table('sm_school_years')->orderByDesc('id')->first();
        if (!$y) {
            throw new DomainException('Chưa có năm học hiện tại.');
        }
        return $y;
    }

    private function periods(): array
    {
        return DB::table('sm_periods')->orderBy('id')->get()->map(fn ($p) => ['period' => (int) $p->id, 'start' => substr((string) $p->start_time, 0, 5), 'end' => substr((string) $p->end_time, 0, 5)])->all();
    }

    private function periodIds(): array
    {
        return array_column($this->periods(), 'period');
    }

    /** Tất cả ô của năm học, kèm môn và giáo viên. */
    private function cellsOfYear(int $yearId, ?int $classId = null, ?int $teacherId = null): array
    {
        $q = DB::table('sm_timetable as tt')->join('sm_class_subjects as cs', 'cs.id', '=', 'tt.class_subject_id')->join('sm_subjects as s', 's.id', '=', 'cs.subject_id')
            ->join('sm_teachers as t', 't.id', '=', 'cs.teacher_id')->join('sm_classes as c', 'c.id', '=', 'tt.class_id')->where('c.school_year_id', $yearId);
        if ($classId) {
            $q->where('tt.class_id', $classId);
        }
        if ($teacherId) {
            $q->where('cs.teacher_id', $teacherId);
        }
        return $q->orderBy('tt.weekday')->orderBy('tt.period')->get([
            'tt.id', 'tt.class_id', 'tt.weekday', 'tt.period', 'tt.class_subject_id as cs_id', 'c.name as class_name', 'c.grade', 's.id as subject_id', 's.name as subject', 's.color', 't.id as teacher_id', 't.full_name as teacher',
        ])->map(function ($r) {
            $a = (array) $r;
            foreach (['id', 'class_id', 'weekday', 'period', 'cs_id', 'grade', 'subject_id', 'teacher_id'] as $k) {
                $a[$k] = (int) $a[$k];
            }
            return $a;
        })->all();
    }

    /** Bản đồ "giáo viên|thứ|tiết" => danh sách lớp đang giữ giáo viên đó. */
    private function busyMap(array $cells): array
    {
        $m = [];
        foreach ($cells as $c) {
            $m[$c['teacher_id'] . '|' . $c['weekday'] . '|' . $c['period']][] = $c['class_name'];
        }
        return $m;
    }

    private function requiredBySubject(int $classId): array
    {
        return DB::table('sm_class_subjects as cs')->join('sm_subjects as s', 's.id', '=', 'cs.subject_id')->join('sm_teachers as t', 't.id', '=', 'cs.teacher_id')->where('cs.class_id', $classId)
            ->orderBy('s.sort_order')->orderBy('s.name')->get(['cs.id as cs_id', 's.id as subject_id', 's.name as subject', 's.color', 's.periods_per_week as required', 't.id as teacher_id', 't.full_name as teacher'])
            ->map(fn ($r) => ['cs_id' => (int) $r->cs_id, 'subject_id' => (int) $r->subject_id, 'subject' => $r->subject, 'color' => $r->color, 'required' => (int) $r->required, 'teacher_id' => (int) $r->teacher_id, 'teacher' => $r->teacher])->all();
    }

    public function meta(): array
    {
        $y = $this->year();
        $periods = $this->periods();
        $cells = $this->cellsOfYear((int) $y->id);
        $placed = [];
        $load = [];
        foreach ($cells as $c) {
            $placed[$c['class_id']] = ($placed[$c['class_id']] ?? 0) + 1;
            $load[$c['teacher_id']] = ($load[$c['teacher_id']] ?? 0) + 1;
        }
        $req = DB::table('sm_class_subjects as cs')->join('sm_subjects as s', 's.id', '=', 'cs.subject_id')->join('sm_classes as c', 'c.id', '=', 'cs.class_id')->where('c.school_year_id', $y->id)
            ->groupBy('cs.class_id')->selectRaw('cs.class_id, SUM(s.periods_per_week) AS need')->pluck('need', 'class_id')->all();
        $classes = DB::table('sm_classes as c')->leftJoin('sm_teachers as t', 't.id', '=', 'c.homeroom_teacher_id')->where('c.school_year_id', $y->id)->orderBy('c.grade')->orderBy('c.name')
            ->get(['c.id', 'c.name', 'c.grade', 'c.room', 'c.capacity', 't.full_name as homeroom'])
            ->map(fn ($c) => ['id' => (int) $c->id, 'name' => $c->name, 'grade' => (int) $c->grade, 'room' => $c->room, 'capacity' => (int) $c->capacity, 'homeroom' => $c->homeroom,
                'placed' => (int) ($placed[$c->id] ?? 0), 'required' => (int) ($req[$c->id] ?? 0), 'slots' => count($periods) * count(self::WEEKDAYS)])->all();
        $teachers = DB::table('sm_teachers as t')->leftJoin('sm_subjects as s', 's.id', '=', 't.main_subject_id')->orderBy('t.full_name')->get(['t.id', 't.code', 't.full_name', 's.name as subject', 's.color'])
            ->map(fn ($t) => ['id' => (int) $t->id, 'code' => $t->code, 'name' => $t->full_name, 'subject' => $t->subject, 'color' => $t->color, 'load' => (int) ($load[$t->id] ?? 0)])->all();
        $subjects = DB::table('sm_subjects')->orderBy('sort_order')->orderBy('name')->get(['id', 'name', 'color', 'periods_per_week'])->map(fn ($s) => ['id' => (int) $s->id, 'name' => $s->name, 'color' => $s->color, 'per_week' => (int) $s->periods_per_week])->all();
        $pending = 0;
        try {
            $pending = (int) DB::table('sm_tt_requests')->where('status', 'pending')->count();
        } catch (Throwable $e) {
            // bảng yêu cầu chưa có
        }
        $a = $this->auditList(1, 1);
        return [
            'year' => ['id' => (int) $y->id, 'label' => $y->label], 'classes' => $classes, 'teachers' => $teachers, 'subjects' => $subjects, 'periods' => $periods,
            'weekdays' => array_map(fn ($k, $v) => ['weekday' => $k, 'label' => $v], array_keys(self::WEEKDAYS), self::WEEKDAYS), 'settings' => $this->settings(),
            'totals' => ['cells' => count($cells), 'capacity' => count($classes) * count($periods) * count(self::WEEKDAYS), 'classes' => count($classes), 'teachers_active' => count($load)],
            'pending_requests' => $pending, 'pending_publish' => $a['pending_publish'],
        ];
    }

    /* ===================================================================
     *  XEM
     * =================================================================== */

    public function view(string $mode, int $id): array
    {
        $y = $this->year();
        $all = $this->cellsOfYear((int) $y->id);
        $busy = $this->busyMap($all);
        $own = array_values(array_filter($all, fn ($c) => $mode === 'teacher' ? $c['teacher_id'] === $id : $c['class_id'] === $id));
        $cells = array_map(function ($c) use ($busy) {
            $others = array_values(array_diff($busy[$c['teacher_id'] . '|' . $c['weekday'] . '|' . $c['period']] ?? [], []));
            $c['conflict'] = count($others) > 1;
            $c['conflict_with'] = $c['conflict'] ? implode(', ', $others) : null;
            return $c;
        }, $own);

        if ($mode === 'teacher') {
            $t = DB::table('sm_teachers as t')->leftJoin('sm_subjects as s', 's.id', '=', 't.main_subject_id')->where('t.id', $id)->first(['t.id', 't.full_name', 's.name as subject']);
            if (!$t) {
                throw new DomainException('Không tìm thấy giáo viên.');
            }
            $perDay = [];
            $classes = [];
            foreach ($cells as $c) {
                $perDay[$c['weekday']] = ($perDay[$c['weekday']] ?? 0) + 1;
                $classes[$c['class_name']] = ($classes[$c['class_name']] ?? 0) + 1;
            }
            ksort($classes);
            return ['mode' => 'teacher', 'id' => $id, 'title' => $t->full_name, 'subtitle' => $t->subject, 'cells' => $cells, 'summary' => ['total' => count($cells), 'per_day' => $perDay, 'classes' => $classes, 'limit' => $this->settings()['max_teacher_periods']]];
        }

        $cl = DB::table('sm_classes as c')->leftJoin('sm_teachers as t', 't.id', '=', 'c.homeroom_teacher_id')->where('c.id', $id)->where('c.school_year_id', $y->id)->first(['c.id', 'c.name', 'c.grade', 'c.room', 't.full_name as homeroom']);
        if (!$cl) {
            throw new DomainException('Không tìm thấy lớp trong năm học hiện tại.');
        }
        $req = $this->requiredBySubject($id);
        $placed = [];
        foreach ($cells as $c) {
            $placed[$c['cs_id']] = ($placed[$c['cs_id']] ?? 0) + 1;
        }
        $subjects = array_map(fn ($r) => $r + ['placed' => (int) ($placed[$r['cs_id']] ?? 0)], $req);
        return ['mode' => 'class', 'id' => $id, 'title' => 'Lớp ' . $cl->name, 'subtitle' => $cl->homeroom ? 'GVCN: ' . $cl->homeroom : null, 'cells' => $cells,
            'summary' => ['placed' => count($cells), 'required' => array_sum(array_column($req, 'required')), 'slots' => count($this->periods()) * count(self::WEEKDAYS), 'subjects' => $subjects, 'room' => $cl->room]];
    }

    /** Toàn trường theo một ngày: mỗi lớp một hàng, mỗi tiết một cột. */
    public function school(int $weekday): array
    {
        $y = $this->year();
        $all = $this->cellsOfYear((int) $y->id);
        $busy = $this->busyMap($all);
        $by = [];
        foreach ($all as $c) {
            if ($c['weekday'] !== $weekday) {
                continue;
            }
            $c['conflict'] = count($busy[$c['teacher_id'] . '|' . $c['weekday'] . '|' . $c['period']] ?? []) > 1;
            $by[$c['class_id']][$c['period']] = $c;
        }
        $classes = DB::table('sm_classes')->where('school_year_id', $y->id)->orderBy('grade')->orderBy('name')->get(['id', 'name', 'grade']);
        $rows = [];
        foreach ($classes as $c) {
            $rows[] = ['class_id' => (int) $c->id, 'class' => $c->name, 'grade' => (int) $c->grade, 'cells' => array_values($by[$c->id] ?? [])];
        }
        return ['weekday' => $weekday, 'label' => self::WEEKDAYS[$weekday] ?? '', 'rows' => $rows, 'periods' => $this->periods()];
    }

    public function all(): array
    {
        $y = $this->year();
        return ['year' => $y->label, 'weekdays' => self::WEEKDAYS, 'periods' => $this->periods(), 'cells' => $this->cellsOfYear((int) $y->id)];
    }

    /* ===================================================================
     *  Ô CHỌN MÔN (kiểm tra xung đột theo thời gian thực)
     * =================================================================== */

    public function options(int $classId, int $weekday, int $period): array
    {
        $y = $this->year();
        $all = $this->cellsOfYear((int) $y->id);
        $busy = [];
        foreach ($all as $c) {
            if ($c['class_id'] !== $classId) {
                $busy[$c['teacher_id'] . '|' . $c['weekday'] . '|' . $c['period']][] = $c['class_name'];
            }
        }
        $current = null;
        $placed = [];
        $sameDay = [];
        foreach ($all as $c) {
            if ($c['class_id'] !== $classId) {
                continue;
            }
            $placed[$c['cs_id']] = ($placed[$c['cs_id']] ?? 0) + 1;
            if ($c['weekday'] === $weekday && !($c['period'] === $period)) {
                $sameDay[$c['cs_id']] = ($sameDay[$c['cs_id']] ?? 0) + 1;
            }
            if ($c['weekday'] === $weekday && $c['period'] === $period) {
                $current = $c['cs_id'];
            }
        }
        $max = $this->settings()['max_same_day'];
        $opts = array_map(function ($r) use ($busy, $placed, $sameDay, $weekday, $period, $current, $max) {
            $b = $busy[$r['teacher_id'] . '|' . $weekday . '|' . $period] ?? [];
            $p = (int) ($placed[$r['cs_id']] ?? 0);
            return $r + ['placed' => $p, 'remaining' => max(0, $r['required'] - $p), 'busy_with' => $b ? implode(', ', $b) : null, 'available' => !$b, 'same_day' => (int) ($sameDay[$r['cs_id']] ?? 0),
                'warn_same_day' => (int) ($sameDay[$r['cs_id']] ?? 0) >= $max, 'is_current' => $current === $r['cs_id']];
        }, $this->requiredBySubject($classId));
        usort($opts, fn ($a, $b) => [$b['available'], $b['remaining'], $a['subject']] <=> [$a['available'], $a['remaining'], $b['subject']]);
        return ['current_cs_id' => $current, 'options' => $opts];
    }

    /* ===================================================================
     *  CHỈNH SỬA
     * =================================================================== */

    private function checkSlot(int $weekday, int $period): void
    {
        if (!isset(self::WEEKDAYS[$weekday]) || !in_array($period, $this->periodIds(), true)) {
            throw new DomainException('Thứ hoặc tiết không hợp lệ.');
        }
    }

    private function classRow(int $classId): object
    {
        $c = DB::table('sm_classes')->where('id', $classId)->where('school_year_id', $this->year()->id)->first();
        if (!$c) {
            throw new DomainException('Lớp không thuộc năm học hiện tại.');
        }
        return $c;
    }

    private function csRow(int $csId, int $classId): object
    {
        $r = DB::table('sm_class_subjects as cs')->join('sm_subjects as s', 's.id', '=', 'cs.subject_id')->join('sm_teachers as t', 't.id', '=', 'cs.teacher_id')->where('cs.id', $csId)->where('cs.class_id', $classId)
            ->first(['cs.id', 'cs.teacher_id', 's.name as subject', 's.periods_per_week as required', 't.full_name as teacher']);
        if (!$r) {
            throw new DomainException('Môn học này không được phân công cho lớp đã chọn.');
        }
        return $r;
    }

    /** Giáo viên có đang dạy lớp khác vào thứ/tiết này không? Trả về tên lớp xung đột hoặc null. */
    private function teacherBusy(int $teacherId, int $weekday, int $period, int $exceptClassId): ?string
    {
        $r = DB::table('sm_timetable as tt')->join('sm_class_subjects as cs', 'cs.id', '=', 'tt.class_subject_id')->join('sm_classes as c', 'c.id', '=', 'tt.class_id')
            ->where('cs.teacher_id', $teacherId)->where('tt.weekday', $weekday)->where('tt.period', $period)->where('tt.class_id', '!=', $exceptClassId)->where('c.school_year_id', $this->year()->id)->value('c.name');
        return $r ?: null;
    }

    private function label(?object $cs): ?string
    {
        return $cs ? $cs->subject . ' – ' . $cs->teacher : null;
    }

    /** Đặt hoặc xóa một ô. $csId = null nghĩa là xóa. Trả về danh sách cảnh báo mềm. */
    public function setCell(array $actor, int $classId, int $weekday, int $period, ?int $csId): array
    {
        $this->mustBeEditable();
        $this->checkSlot($weekday, $period);
        $class = $this->classRow($classId);
        $warnings = [];
        $result = DB::transaction(function () use ($actor, $class, $classId, $weekday, $period, $csId, &$warnings) {
            $old = DB::table('sm_timetable')->where('class_id', $classId)->where('weekday', $weekday)->where('period', $period)->first();
            $oldCs = $old ? $this->csRow((int) $old->class_subject_id, $classId) : null;
            if ($csId === null) {
                if (!$old) {
                    return false;
                }
                DB::table('sm_timetable')->where('id', $old->id)->delete();
                $this->audit($actor, 'clear', ['class_id' => $classId, 'class_name' => $class->name, 'weekday' => $weekday, 'period' => $period, 'old_label' => $this->label($oldCs), 'old_teacher_id' => $oldCs->teacher_id], 'Bỏ tiết');
                return true;
            }
            $cs = $this->csRow($csId, $classId);
            if ($old && (int) $old->class_subject_id === $csId) {
                return false;
            }
            if ($b = $this->teacherBusy((int) $cs->teacher_id, $weekday, $period, $classId)) {
                throw new DomainException($cs->teacher . ' đang dạy lớp ' . $b . ' vào ' . self::WEEKDAYS[$weekday] . ' tiết ' . $period . ', không thể xếp trùng.');
            }
            $placed = (int) DB::table('sm_timetable')->where('class_id', $classId)->where('class_subject_id', $csId)->count();
            if ($placed >= (int) $cs->required) {
                $warnings[] = $cs->subject . ' đã đủ ' . $cs->required . '/' . $cs->required . ' tiết/tuần, tiết này sẽ vượt định mức.';
            }
            $sameDay = (int) DB::table('sm_timetable')->where('class_id', $classId)->where('weekday', $weekday)->where('class_subject_id', $csId)->count();
            if ($sameDay >= $this->settings()['max_same_day']) {
                $warnings[] = $cs->subject . ' đã có ' . $sameDay . ' tiết trong ' . self::WEEKDAYS[$weekday] . ' của lớp này.';
            }
            if ($old) {
                DB::table('sm_timetable')->where('id', $old->id)->update(['class_subject_id' => $csId]);
            } else {
                DB::table('sm_timetable')->insert(['class_id' => $classId, 'weekday' => $weekday, 'period' => $period, 'class_subject_id' => $csId]);
            }
            $this->audit($actor, 'set', ['class_id' => $classId, 'class_name' => $class->name, 'weekday' => $weekday, 'period' => $period, 'old_label' => $this->label($oldCs), 'teacher_id' => $cs->teacher_id,
                'old_teacher_id' => $oldCs && (int) $oldCs->teacher_id !== (int) $cs->teacher_id ? $oldCs->teacher_id : null], $this->label($cs));
            return true;
        });
        return ['changed' => (bool) $result, 'warnings' => $warnings];
    }

    /** Chuyển hoặc hoán đổi hai ô trong cùng một lớp. */
    public function moveCell(array $actor, int $classId, int $fw, int $fp, int $tw, int $tp, bool $swap): array
    {
        $this->mustBeEditable();
        $this->checkSlot($fw, $fp);
        $this->checkSlot($tw, $tp);
        if ($fw === $tw && $fp === $tp) {
            return ['changed' => false, 'warnings' => []];
        }
        $class = $this->classRow($classId);
        DB::transaction(function () use ($actor, $class, $classId, $fw, $fp, $tw, $tp, $swap) {
            $a = DB::table('sm_timetable')->where('class_id', $classId)->where('weekday', $fw)->where('period', $fp)->first();
            $b = DB::table('sm_timetable')->where('class_id', $classId)->where('weekday', $tw)->where('period', $tp)->first();
            if (!$a) {
                throw new DomainException('Ô nguồn đang trống nên không có gì để chuyển.');
            }
            if ($b && !$swap) {
                throw new DomainException('Ô đích đã có môn. Hãy chọn hoán đổi nếu muốn đổi chỗ hai tiết.');
            }
            $csA = $this->csRow((int) $a->class_subject_id, $classId);
            if ($x = $this->teacherBusy((int) $csA->teacher_id, $tw, $tp, $classId)) {
                throw new DomainException($csA->teacher . ' đang dạy lớp ' . $x . ' vào ' . self::WEEKDAYS[$tw] . ' tiết ' . $tp . '.');
            }
            $csB = $b ? $this->csRow((int) $b->class_subject_id, $classId) : null;
            if ($csB && ($x = $this->teacherBusy((int) $csB->teacher_id, $fw, $fp, $classId))) {
                throw new DomainException($csB->teacher . ' đang dạy lớp ' . $x . ' vào ' . self::WEEKDAYS[$fw] . ' tiết ' . $fp . ', không hoán đổi được.');
            }
            DB::table('sm_timetable')->whereIn('id', array_filter([$a->id, $b->id ?? null]))->delete();
            DB::table('sm_timetable')->insert(['class_id' => $classId, 'weekday' => $tw, 'period' => $tp, 'class_subject_id' => $a->class_subject_id]);
            if ($b) {
                DB::table('sm_timetable')->insert(['class_id' => $classId, 'weekday' => $fw, 'period' => $fp, 'class_subject_id' => $b->class_subject_id]);
            }
            $this->audit($actor, $b ? 'swap' : 'move', ['class_id' => $classId, 'class_name' => $class->name, 'weekday' => $tw, 'period' => $tp, 'old_label' => self::WEEKDAYS[$fw] . ' tiết ' . $fp,
                'teacher_id' => $csA->teacher_id, 'old_teacher_id' => $csB ? $csB->teacher_id : null], $this->label($csA) . ' → ' . self::WEEKDAYS[$tw] . ' tiết ' . $tp);
            if ($csB) {
                $this->audit($actor, 'swap', ['class_id' => $classId, 'class_name' => $class->name, 'weekday' => $fw, 'period' => $fp, 'old_label' => self::WEEKDAYS[$tw] . ' tiết ' . $tp, 'teacher_id' => $csB->teacher_id], $this->label($csB) . ' → ' . self::WEEKDAYS[$fw] . ' tiết ' . $fp);
            }
        });
        return ['changed' => true, 'warnings' => []];
    }

    /* ===================================================================
     *  GIÁO VIÊN RẢNH
     * =================================================================== */

    public function freeTeachers(int $weekday, int $period, ?int $subjectId): array
    {
        $this->checkSlot($weekday, $period);
        $y = $this->year();
        $all = $this->cellsOfYear((int) $y->id);
        $busyIds = [];
        $load = [];
        foreach ($all as $c) {
            $load[$c['teacher_id']] = ($load[$c['teacher_id']] ?? 0) + 1;
            if ($c['weekday'] === $weekday && $c['period'] === $period) {
                $busyIds[$c['teacher_id']] = $c['class_name'];
            }
        }
        $q = DB::table('sm_teachers as t')->leftJoin('sm_subjects as s', 's.id', '=', 't.main_subject_id');
        if ($subjectId) {
            $q->where('t.main_subject_id', $subjectId);
        }
        $rows = $q->orderBy('t.full_name')->get(['t.id', 't.code', 't.full_name', 's.name as subject', 's.color'])->map(fn ($t) => [
            'id' => (int) $t->id, 'code' => $t->code, 'name' => $t->full_name, 'subject' => $t->subject, 'color' => $t->color, 'load' => (int) ($load[$t->id] ?? 0),
            'free' => !isset($busyIds[$t->id]), 'busy_with' => $busyIds[$t->id] ?? null,
        ])->all();
        usort($rows, fn ($a, $b) => [!$a['free'], $a['load']] <=> [!$b['free'], $b['load']]);
        return ['weekday' => $weekday, 'period' => $period, 'rows' => $rows, 'free_count' => count(array_filter($rows, fn ($r) => $r['free']))];
    }

    /* ===================================================================
     *  KIỂM TRA CHẤT LƯỢNG
     * =================================================================== */

    public function check(): array
    {
        $y = $this->year();
        $set = $this->settings();
        $cells = $this->cellsOfYear((int) $y->id);
        $periods = $this->periodIds();
        $issues = [];
        $add = function (string $sev, string $type, string $msg, array $ref = []) use (&$issues) {
            $issues[] = ['severity' => $sev, 'type' => $type, 'message' => $msg] + $ref;
        };

        // 1) Giáo viên dạy trùng giờ (lỗi cứng)
        $slot = [];
        foreach ($cells as $c) {
            $slot[$c['teacher_id'] . '|' . $c['weekday'] . '|' . $c['period']][] = $c;
        }
        foreach ($slot as $list) {
            if (count($list) > 1) {
                $f = $list[0];
                $add('error', 'clash', $f['teacher'] . ' dạy trùng ' . self::WEEKDAYS[$f['weekday']] . ' tiết ' . $f['period'] . ' ở các lớp ' . implode(', ', array_column($list, 'class_name')) . '.', ['class_id' => $f['class_id'], 'weekday' => $f['weekday'], 'period' => $f['period'], 'teacher_id' => $f['teacher_id']]);
            }
        }

        // 2) Thiếu / thừa tiết so với định mức và ô trống
        $classes = DB::table('sm_classes')->where('school_year_id', $y->id)->orderBy('grade')->orderBy('name')->get(['id', 'name']);
        $capacity = count($periods) * count(self::WEEKDAYS);
        $byClass = [];
        foreach ($cells as $c) {
            $byClass[$c['class_id']][] = $c;
        }
        foreach ($classes as $cl) {
            $mine = $byClass[$cl->id] ?? [];
            $placed = [];
            $grid = [];
            $perDaySub = [];
            foreach ($mine as $c) {
                $placed[$c['cs_id']] = ($placed[$c['cs_id']] ?? 0) + 1;
                $grid[$c['weekday']][$c['period']] = true;
                $perDaySub[$c['weekday'] . '|' . $c['cs_id']] = ($perDaySub[$c['weekday'] . '|' . $c['cs_id']] ?? 0) + 1;
            }
            foreach ($this->requiredBySubject((int) $cl->id) as $r) {
                $p = (int) ($placed[$r['cs_id']] ?? 0);
                if ($p < $r['required']) {
                    $add('warn', 'short', 'Lớp ' . $cl->name . ': ' . $r['subject'] . ' mới xếp ' . $p . '/' . $r['required'] . ' tiết.', ['class_id' => (int) $cl->id]);
                } elseif ($p > $r['required']) {
                    $add('warn', 'over', 'Lớp ' . $cl->name . ': ' . $r['subject'] . ' đang xếp ' . $p . ' tiết, vượt định mức ' . $r['required'] . '.', ['class_id' => (int) $cl->id]);
                }
            }
            $empty = $capacity - count($mine);
            if ($empty > 0) {
                $add('info', 'empty', 'Lớp ' . $cl->name . ' còn ' . $empty . ' ô trống trong tuần.', ['class_id' => (int) $cl->id]);
            }
            foreach ($perDaySub as $k => $n) {
                if ($n > $set['max_same_day']) {
                    [$wd, $csId] = explode('|', $k);
                    $name = collect($mine)->firstWhere('cs_id', (int) $csId)['subject'] ?? 'Môn';
                    $add('warn', 'same_day', 'Lớp ' . $cl->name . ': ' . $name . ' có ' . $n . ' tiết trong ' . self::WEEKDAYS[(int) $wd] . '.', ['class_id' => (int) $cl->id, 'weekday' => (int) $wd]);
                }
            }
            foreach ($grid as $wd => $ps) {
                $ids = array_keys($ps);
                sort($ids);
                if (count($ids) >= 2 && ($ids[count($ids) - 1] - $ids[0] + 1) > count($ids)) {
                    $add('info', 'gap', 'Lớp ' . $cl->name . ' có tiết trống giữa buổi ' . self::WEEKDAYS[(int) $wd] . '.', ['class_id' => (int) $cl->id, 'weekday' => (int) $wd]);
                }
            }
        }

        // 3) Giáo viên quá tải
        $load = [];
        foreach ($cells as $c) {
            $load[$c['teacher_id']]['n'] = ($load[$c['teacher_id']]['n'] ?? 0) + 1;
            $load[$c['teacher_id']]['name'] = $c['teacher'];
        }
        foreach ($load as $tid => $l) {
            if ($l['n'] > $set['max_teacher_periods']) {
                $add('warn', 'overload', $l['name'] . ' dạy ' . $l['n'] . ' tiết/tuần, vượt giới hạn ' . $set['max_teacher_periods'] . '.', ['teacher_id' => (int) $tid]);
            }
        }

        $count = fn ($s) => count(array_filter($issues, fn ($i) => $i['severity'] === $s));
        usort($issues, fn ($a, $b) => ['error' => 0, 'warn' => 1, 'info' => 2][$a['severity']] <=> ['error' => 0, 'warn' => 1, 'info' => 2][$b['severity']]);
        $score = max(0, 100 - $count('error') * 8 - $count('warn') * 2 - (int) floor($count('info') / 3));
        return ['issues' => $issues, 'counts' => ['error' => $count('error'), 'warn' => $count('warn'), 'info' => $count('info')], 'score' => $score, 'checked_at' => date('Y-m-d H:i:s')];
    }

    /* ===================================================================
     *  XẾP TỰ ĐỘNG CHO MỘT LỚP
     * =================================================================== */

    /**
     * Điền các ô trống của một lớp theo thuật toán tham lam: ưu tiên môn còn thiếu nhiều tiết nhất,
     * tránh giáo viên trùng giờ, dàn đều các ngày, không vượt số tiết cùng môn trong ngày.
     */
    public function autofill(array $actor, int $classId, bool $apply): array
    {
        $class = $this->classRow($classId);
        if ($apply) {
            $this->mustBeEditable();
        }
        $y = $this->year();
        $all = $this->cellsOfYear((int) $y->id);
        $busy = [];
        $mine = [];
        foreach ($all as $c) {
            if ($c['class_id'] === $classId) {
                $mine[$c['weekday'] . '|' . $c['period']] = $c;
            } else {
                $busy[$c['teacher_id'] . '|' . $c['weekday'] . '|' . $c['period']] = true;
            }
        }
        $req = $this->requiredBySubject($classId);
        $placed = [];
        $perDay = [];
        foreach ($mine as $c) {
            $placed[$c['cs_id']] = ($placed[$c['cs_id']] ?? 0) + 1;
            $perDay[$c['cs_id']][$c['weekday']] = ($perDay[$c['cs_id']][$c['weekday']] ?? 0) + 1;
        }
        $free = [];
        foreach (array_keys(self::WEEKDAYS) as $wd) {
            foreach ($this->periodIds() as $p) {
                if (!isset($mine[$wd . '|' . $p])) {
                    $free[] = [$wd, $p];
                }
            }
        }
        $max = $this->settings()['max_same_day'];
        $plan = [];
        $guard = 0;
        while ($free && $guard++ < 200) {
            usort($req, fn ($a, $b) => (($b['required'] - ($placed[$b['cs_id']] ?? 0)) <=> ($a['required'] - ($placed[$a['cs_id']] ?? 0))));
            $progress = false;
            foreach ($req as $r) {
                $need = $r['required'] - ($placed[$r['cs_id']] ?? 0);
                if ($need <= 0) {
                    continue;
                }
                $best = null;
                $bestScore = PHP_INT_MAX;
                foreach ($free as $i => [$wd, $p]) {
                    if (isset($busy[$r['teacher_id'] . '|' . $wd . '|' . $p]) || ($perDay[$r['cs_id']][$wd] ?? 0) >= $max) {
                        continue;
                    }
                    $score = (($perDay[$r['cs_id']][$wd] ?? 0) * 100) + $wd * 3 + $p;
                    if ($score < $bestScore) {
                        $bestScore = $score;
                        $best = $i;
                    }
                }
                if ($best === null) {
                    continue;
                }
                [$wd, $p] = $free[$best];
                array_splice($free, $best, 1);
                $placed[$r['cs_id']] = ($placed[$r['cs_id']] ?? 0) + 1;
                $perDay[$r['cs_id']][$wd] = ($perDay[$r['cs_id']][$wd] ?? 0) + 1;
                $busy[$r['teacher_id'] . '|' . $wd . '|' . $p] = true;
                $plan[] = ['weekday' => $wd, 'period' => $p, 'cs_id' => $r['cs_id'], 'subject' => $r['subject'], 'teacher' => $r['teacher'], 'teacher_id' => $r['teacher_id'], 'color' => $r['color']];
                $progress = true;
            }
            if (!$progress) {
                break;
            }
        }
        $left = [];
        foreach ($req as $r) {
            $n = $r['required'] - ($placed[$r['cs_id']] ?? 0);
            if ($n > 0) {
                $left[] = ['subject' => $r['subject'], 'teacher' => $r['teacher'], 'missing' => $n];
            }
        }
        usort($plan, fn ($a, $b) => [$a['weekday'], $a['period']] <=> [$b['weekday'], $b['period']]);
        if ($apply && $plan) {
            DB::transaction(function () use ($plan, $classId, $class, $actor) {
                foreach ($plan as $p) {
                    DB::table('sm_timetable')->insert(['class_id' => $classId, 'weekday' => $p['weekday'], 'period' => $p['period'], 'class_subject_id' => $p['cs_id']]);
                    $this->audit($actor, 'autofill', ['class_id' => $classId, 'class_name' => $class->name, 'weekday' => $p['weekday'], 'period' => $p['period'], 'teacher_id' => $p['teacher_id']], $p['subject'] . ' – ' . $p['teacher']);
                }
            });
        }
        return ['applied' => $apply && count($plan) > 0, 'plan' => $plan, 'unplaced' => $left, 'free_left' => count($free)];
    }

    /* ===================================================================
     *  YÊU CẦU CỦA GIÁO VIÊN (sm_tt_requests)
     * =================================================================== */

    public function requests(string $status): array
    {
        try {
            $q = DB::table('sm_tt_requests as r')->join('sm_teachers as t', 't.id', '=', 'r.teacher_id')->leftJoin('sm_classes as c', 'c.id', '=', 'r.class_id')
                ->leftJoin('sm_class_subjects as cs', 'cs.id', '=', 'r.class_subject_id')->leftJoin('sm_subjects as s', 's.id', '=', 'cs.subject_id');
            if (in_array($status, ['pending', 'approved', 'rejected', 'cancelled'], true)) {
                $q->where('r.status', $status);
            }
            $rows = $q->orderByRaw("FIELD(r.status,'pending','approved','rejected','cancelled')")->orderByDesc('r.id')->limit(150)
                ->get(['r.id', 'r.kind', 'r.att_date', 'r.period', 'r.to_date', 'r.to_period', 'r.to_room', 'r.reason', 'r.status', 'r.review_note', 'r.reviewed_at', 'r.created_at', 't.full_name as teacher', 'c.name as class_name', 's.name as subject'])
                ->map(fn ($r) => (array) $r)->all();
            $counts = DB::table('sm_tt_requests')->selectRaw('status, COUNT(*) AS n')->groupBy('status')->pluck('n', 'status')->all();
            return ['rows' => $rows, 'counts' => array_map('intval', $counts)];
        } catch (Throwable $e) {
            return ['rows' => [], 'counts' => []];
        }
    }

    public function reviewRequest(array $actor, int $id, string $decision, ?string $note): bool
    {
        $r = DB::table('sm_tt_requests as r')->leftJoin('sm_classes as c', 'c.id', '=', 'r.class_id')->where('r.id', $id)->where('r.status', 'pending')->first(['r.*', 'c.name as class_name']);
        if (!$r) {
            return false;
        }
        $approve = $decision === 'approve';
        if (!$approve && trim((string) $note) === '') {
            throw new DomainException('Hãy nhập lý do từ chối để giáo viên biết.');
        }
        DB::table('sm_tt_requests')->where('id', $id)->update(['status' => $approve ? 'approved' : 'rejected', 'reviewed_by' => $actor['id'] ?? null, 'reviewed_at' => gmdate('Y-m-d H:i:s'), 'review_note' => $note ? mb_substr(trim($note), 0, 500) : null, 'updated_at' => gmdate('Y-m-d H:i:s')]);
        $kinds = ['swap' => 'đổi tiết', 'makeup' => 'dạy bù', 'absent' => 'báo nghỉ', 'room' => 'đổi phòng'];
        $this->audit($actor, 'review', ['class_id' => $r->class_id, 'class_name' => $r->class_name], ($approve ? 'Duyệt ' : 'Từ chối ') . ($kinds[$r->kind] ?? $r->kind), $note);
        $this->notifyTeacher((int) $r->teacher_id, $approve ? 'Yêu cầu thời khóa biểu đã được duyệt' : 'Yêu cầu thời khóa biểu bị từ chối', 'Giáo vụ ' . ($approve ? 'đã duyệt' : 'đã từ chối') . ' yêu cầu ' . ($kinds[$r->kind] ?? $r->kind) . ' lớp ' . $r->class_name . ' (tiết ' . $r->period . ').' . ($note ? ' Ghi chú: ' . mb_substr($note, 0, 200) : ''));
        return true;
    }
}
