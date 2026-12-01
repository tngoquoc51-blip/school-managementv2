<?php

namespace Modules\ExamSched\Support;

use Illuminate\Support\Facades\DB;

/**
 * Nghiệp vụ Lịch thi (Giáo vụ). Chỉ dùng SQL thật trên: sm_school_years, sm_subjects, sm_classes, sm_students, sm_enrollments,
 * sm_teachers, sm_class_subjects (đọc) và sm_exam_periods, sm_exam_schedules, sm_ex_rooms, sm_ex_candidates, sm_ex_supervisors, sm_ex_log (ghi).
 */
class ExamRepo
{
    public const STATUS = ['draft' => 'Bản nháp', 'published' => 'Đã công bố', 'closed' => 'Đã kết thúc'];
    public const FORMATS = ['Tự luận', 'Trắc nghiệm', 'TN + TL', 'Thực hành', 'Vấn đáp'];
    public const GRADES = [10, 11, 12];
    public const PER_ROOM = 2; // số giám thị mỗi phòng
    public const WEEKDAYS = ['Chủ nhật', 'Thứ Hai', 'Thứ Ba', 'Thứ Tư', 'Thứ Năm', 'Thứ Sáu', 'Thứ Bảy'];

    public static function now(): string { return date('Y-m-d H:i:s'); }
    public static function today(): string { return date('Y-m-d'); }
    public static function validDate(?string $d): bool { return is_string($d) && (bool) preg_match('/^\d{4}-\d{2}-\d{2}$/', $d) && checkdate((int) substr($d, 5, 2), (int) substr($d, 8, 2), (int) substr($d, 0, 4)); }
    public static function weekday(string $d): string { return self::WEEKDAYS[(int) date('w', strtotime($d))]; }

    /** '7:30' | '07:30' | '07:30:00' → '07:30:00' */
    public static function normTime($t): string
    {
        if (! is_string($t) || ! preg_match('/^([01]?\d|2[0-3]):([0-5]\d)(:[0-5]\d)?$/', trim($t), $m)) throw new \RuntimeException('Giờ bắt đầu không hợp lệ (định dạng HH:MM)');
        return sprintf('%02d:%s:00', (int) $m[1], $m[2]);
    }

    public static function endTime(string $start, int $minutes): string { return date('H:i:s', strtotime("1970-01-01 $start") + $minutes * 60); }

    // ---------------------------------------------------------------- tiện ích SQL
    public function rows(string $sql, array $b = []): array { return array_map(fn ($r) => (array) $r, DB::select($sql, $b)); }

    public function one(string $sql, array $b = []): ?array { $r = DB::select($sql, $b); return $r ? (array) $r[0] : null; }

    public function val(string $sql, array $b = [], $d = 0)
    {
        $r = $this->one($sql, $b);
        if (! $r) return $d;
        $v = array_values($r)[0];
        return $v ?? $d;
    }

    private function ids(string $sql, array $b = []): array { return array_map(fn ($r) => (int) array_values($r)[0], $this->rows($sql, $b)); }

    private function in(array $v): string { return $v ? implode(',', array_fill(0, count($v), '?')) : 'NULL'; }

    public function log(string $actor, string $action, string $summary, ?int $periodId = null): void
    {
        try { DB::insert('INSERT INTO sm_ex_log (period_id, actor, action, summary, created_at) VALUES (?,?,?,?,?)', [$periodId, mb_substr($actor, 0, 80), $action, mb_substr($summary, 0, 300), self::now()]); } catch (\Throwable $e) { /* chưa chạy SQL nhật ký */ }
    }

    public function logs(?int $periodId, int $limit = 80): array
    {
        $w = $periodId ? 'WHERE l.period_id = ?' : '';
        return $this->rows("SELECT l.id, l.period_id, p.name AS period_name, l.actor, l.action, l.summary, l.created_at FROM sm_ex_log l LEFT JOIN sm_exam_periods p ON p.id = l.period_id $w ORDER BY l.id DESC LIMIT " . max(1, min(300, $limit)), $periodId ? [$periodId] : []);
    }

    // ---------------------------------------------------------------- danh mục
    public function years(): array
    {
        return $this->rows('SELECT id, label, start_date, end_date, is_current, status FROM sm_school_years ORDER BY start_date DESC');
    }

    public function yearId($req = null): int
    {
        $req = (int) $req;
        if ($req && $this->val('SELECT COUNT(*) FROM sm_school_years WHERE id = ?', [$req])) return $req;
        return (int) ($this->val('SELECT id FROM sm_school_years WHERE is_current = 1 ORDER BY start_date DESC LIMIT 1', [], 0) ?: $this->val('SELECT id FROM sm_school_years ORDER BY start_date DESC LIMIT 1', [], 0));
    }

    public function subjects(): array
    {
        return $this->rows('SELECT id, code, name, kind, periods_per_week FROM sm_subjects ORDER BY sort_order, id');
    }

    public function schoolName(): string
    {
        try { $v = $this->val("SELECT setting_value FROM sm_system_settings WHERE setting_key IN ('school_name','school_title') AND setting_value <> '' ORDER BY id LIMIT 1", [], ''); } catch (\Throwable $e) { $v = ''; }
        return $v !== '' ? mb_strtoupper((string) $v) : 'TRƯỜNG THPT NGÔ SỸ LIÊN';
    }

    public function lookups(): array
    {
        return [
            'years' => $this->years(), 'subjects' => $this->subjects(), 'formats' => self::FORMATS, 'grades' => self::GRADES,
            'status' => self::STATUS, 'today' => self::today(), 'per_room' => self::PER_ROOM, 'school_name' => $this->schoolName(),
        ];
    }

    // ---------------------------------------------------------------- kỳ thi
    public function periodRow(int $id): ?array
    {
        return $this->one('SELECT p.*, y.label AS year_label FROM sm_exam_periods p JOIN sm_school_years y ON y.id = p.school_year_id WHERE p.id = ?', [$id]);
    }

    private function needPeriod(int $id): array
    {
        $p = $this->periodRow($id);
        if (! $p) throw new \RuntimeException('Không tìm thấy kỳ thi');
        return $p;
    }

    private function needOpen(array $p): void
    {
        if (($p['status'] ?? '') === 'closed') throw new \RuntimeException('Kỳ thi đã kết thúc nên không chỉnh sửa được. Hãy mở lại kỳ thi (chuyển về "Đã công bố") nếu cần sửa.');
    }

    /** Thống kê gộp cho nhiều kỳ thi: số buổi, ngày đầu/cuối, thí sinh, phòng, giám thị. */
    public function periodStats(array $ids): array
    {
        $out = [];
        foreach ($ids as $i) $out[$i] = ['sessions' => 0, 'first' => null, 'last' => null, 'grades' => [], 'candidates' => 0, 'allocated' => 0, 'rooms' => 0, 'sup_need' => 0, 'sup_done' => 0, 'done' => 0, 'upcoming' => 0];
        if (! $ids) return $out;
        $in = $this->in($ids); $today = self::today();
        foreach ($this->rows("SELECT exam_period_id AS pid, COUNT(*) c, MIN(exam_date) f, MAX(exam_date) l, GROUP_CONCAT(DISTINCT grade ORDER BY grade) g, SUM(exam_date < ?) dn, SUM(exam_date >= ?) up FROM sm_exam_schedules WHERE exam_period_id IN ($in) GROUP BY exam_period_id", array_merge([$today, $today], $ids)) as $r) {
            $o = &$out[(int) $r['pid']]; $o['sessions'] = (int) $r['c']; $o['first'] = $r['f']; $o['last'] = $r['l']; $o['grades'] = array_map('intval', explode(',', (string) $r['g'])); $o['done'] = (int) $r['dn']; $o['upcoming'] = (int) $r['up']; unset($o);
        }
        foreach ($this->rows("SELECT period_id AS pid, COUNT(*) c, SUM(room_id IS NOT NULL) a, COUNT(DISTINCT room_id) r FROM sm_ex_candidates WHERE period_id IN ($in) GROUP BY period_id", $ids) as $r) {
            $o = &$out[(int) $r['pid']]; $o['candidates'] = (int) $r['c']; $o['allocated'] = (int) $r['a']; $o['rooms'] = (int) $r['r']; unset($o);
        }
        // nhu cầu giám thị = Σ (số phòng của khối) × PER_ROOM cho từng buổi thi
        foreach ($this->rows("SELECT s.exam_period_id AS pid, SUM(COALESCE(rg.n, 0)) AS rooms FROM sm_exam_schedules s LEFT JOIN (SELECT period_id, grade, COUNT(DISTINCT room_id) n FROM sm_ex_candidates WHERE room_id IS NOT NULL GROUP BY period_id, grade) rg ON rg.period_id = s.exam_period_id AND rg.grade = s.grade WHERE s.exam_period_id IN ($in) GROUP BY s.exam_period_id", $ids) as $r) $out[(int) $r['pid']]['sup_need'] = (int) $r['rooms'] * self::PER_ROOM;
        foreach ($this->rows("SELECT s.exam_period_id AS pid, COUNT(*) c FROM sm_ex_supervisors x JOIN sm_exam_schedules s ON s.id = x.schedule_id WHERE s.exam_period_id IN ($in) GROUP BY s.exam_period_id", $ids) as $r) $out[(int) $r['pid']]['sup_done'] = (int) $r['c'];
        return $out;
    }

    public function periods(int $year): array
    {
        $rows = $this->rows('SELECT p.id, p.school_year_id, p.grade, p.code, p.name, p.semester, p.start_date, p.end_date, p.status, p.published_at, p.note, p.created_by FROM sm_exam_periods p WHERE p.school_year_id = ? ORDER BY p.start_date DESC, p.id DESC', [$year]);
        $st = $this->periodStats(array_map(fn ($r) => (int) $r['id'], $rows));
        foreach ($rows as &$r) { $r = $this->shape($r, $st[(int) $r['id']]); }
        return $rows;
    }

    private function shape(array $r, array $s): array
    {
        $r['id'] = (int) $r['id']; $r['school_year_id'] = (int) $r['school_year_id']; $r['semester'] = (int) $r['semester']; $r['grade'] = (int) $r['grade'];
        $r['status'] = $r['status'] ?: 'published'; $r['status_label'] = self::STATUS[$r['status']] ?? $r['status'];
        $r['stats'] = $s; $r['days'] = (int) ((strtotime($r['end_date']) - strtotime($r['start_date'])) / 86400) + 1;
        $today = self::today();
        $r['phase'] = $r['status'] === 'draft' ? 'draft' : ($r['end_date'] < $today ? 'over' : ($r['start_date'] > $today ? 'soon' : 'live'));
        return $r;
    }

    public function period(int $id): array
    {
        $p = $this->needPeriod($id);
        $st = $this->periodStats([$id]);
        return $this->shape($p, $st[$id]) + ['year_label' => $p['year_label']];
    }

    public function savePeriod(?int $id, array $d, string $actor): int
    {
        $year = (int) ($d['school_year_id'] ?? 0);
        if (! $this->val('SELECT COUNT(*) FROM sm_school_years WHERE id = ?', [$year])) throw new \RuntimeException('Chưa chọn năm học hợp lệ');
        $name = trim((string) ($d['name'] ?? '')); $code = strtoupper(trim((string) ($d['code'] ?? '')));
        if (mb_strlen($name) < 3 || mb_strlen($name) > 60) throw new \RuntimeException('Tên kỳ thi cần từ 3 đến 60 ký tự');
        if (! preg_match('/^[A-Z0-9]{2,6}$/', $code)) throw new \RuntimeException('Mã kỳ thi gồm 2–6 chữ hoặc số, ví dụ GK1, CK2');
        $sem = (int) ($d['semester'] ?? 0);
        if (! in_array($sem, [1, 2], true)) throw new \RuntimeException('Học kỳ chỉ có thể là 1 hoặc 2');
        $a = (string) ($d['start_date'] ?? ''); $b = (string) ($d['end_date'] ?? '');
        if (! self::validDate($a) || ! self::validDate($b)) throw new \RuntimeException('Ngày bắt đầu / kết thúc không hợp lệ');
        if ($b < $a) throw new \RuntimeException('Ngày kết thúc phải sau hoặc bằng ngày bắt đầu');
        if ((strtotime($b) - strtotime($a)) / 86400 > 45) throw new \RuntimeException('Một kỳ thi không nên kéo dài quá 45 ngày');
        $note = mb_substr(trim((string) ($d['note'] ?? '')), 0, 255);
        $grade = (int) ($d['grade'] ?? 10); if (! in_array($grade, self::GRADES, true)) $grade = 10;

        if ($id) {
            $old = $this->needPeriod($id); $this->needOpen($old);
            $out = (int) $this->val('SELECT COUNT(*) FROM sm_exam_schedules WHERE exam_period_id = ? AND (exam_date < ? OR exam_date > ?)', [$id, $a, $b]);
            if ($out) throw new \RuntimeException("Có $out buổi thi nằm ngoài khoảng ngày mới. Hãy sửa lịch thi trước hoặc dùng \"Dời lịch\".");
            DB::update('UPDATE sm_exam_periods SET school_year_id=?, grade=?, code=?, name=?, semester=?, start_date=?, end_date=?, note=? WHERE id=?', [$year, $grade, $code, $name, $sem, $a, $b, $note ?: null, $id]);
            $this->log($actor, 'period.update', "Sửa kỳ thi \"$name\"", $id);
            return $id;
        }
        DB::insert('INSERT INTO sm_exam_periods (school_year_id, grade, code, name, semester, start_date, end_date, status, note, created_by) VALUES (?,?,?,?,?,?,?,?,?,?)', [$year, $grade, $code, $name, $sem, $a, $b, 'draft', $note ?: null, mb_substr($actor, 0, 80)]);
        $nid = (int) DB::getPdo()->lastInsertId();
        $this->log($actor, 'period.create', "Tạo kỳ thi \"$name\" ($a → $b)", $nid);
        return $nid;
    }

    public function deletePeriod(int $id, string $actor): void
    {
        $p = $this->needPeriod($id);
        if ($p['status'] !== 'draft') throw new \RuntimeException('Chỉ xóa được kỳ thi đang ở trạng thái "Bản nháp". Hãy chuyển kỳ thi về nháp trước.');
        DB::transaction(function () use ($id) {
            DB::delete('DELETE FROM sm_exam_schedules WHERE exam_period_id = ?', [$id]); // giám thị xóa theo (khóa ngoại CASCADE)
            DB::delete('DELETE FROM sm_ex_candidates WHERE period_id = ?', [$id]);
            DB::delete('DELETE FROM sm_exam_periods WHERE id = ?', [$id]);
        });
        $this->log($actor, 'period.delete', "Xóa kỳ thi \"{$p['name']}\"", null);
    }

    public function clonePeriod(int $id, array $d, string $actor): int
    {
        $src = $this->needPeriod($id);
        $start = (string) ($d['start_date'] ?? '');
        if (! self::validDate($start)) throw new \RuntimeException('Ngày bắt đầu của kỳ mới không hợp lệ');
        $shift = (int) round((strtotime($start) - strtotime($src['start_date'])) / 86400);
        $newYear = (int) ($d['school_year_id'] ?? $src['school_year_id']);
        $payload = ['school_year_id' => $newYear, 'grade' => $src['grade'], 'code' => $d['code'] ?? $src['code'], 'name' => $d['name'] ?? ($src['name'] . ' (bản sao)'), 'semester' => $d['semester'] ?? $src['semester'],
            'start_date' => $start, 'end_date' => date('Y-m-d', strtotime($src['end_date'] . " $shift days")), 'note' => $src['note']];
        $nid = $this->savePeriod(null, $payload, $actor);
        DB::insert('INSERT INTO sm_exam_schedules (exam_period_id, grade, subject_id, exam_date, start_time, duration_minutes, exam_format, note) SELECT ?, grade, subject_id, DATE_ADD(exam_date, INTERVAL ? DAY), start_time, duration_minutes, exam_format, note FROM sm_exam_schedules WHERE exam_period_id = ?', [$nid, $shift, $id]);
        $this->log($actor, 'period.clone', "Nhân bản kỳ thi \"{$src['name']}\" → kỳ mới (dời $shift ngày)", $nid);
        return $nid;
    }

    /** draft ⇄ published ⇄ closed. Công bố kỳ thi sẽ gửi thông báo hệ thống (nếu notify = true). */
    public function setStatus(int $id, string $to, bool $notify, array $actor): array
    {
        $p = $this->needPeriod($id);
        if (! isset(self::STATUS[$to])) throw new \RuntimeException('Trạng thái không hợp lệ');
        if ($p['status'] === $to) throw new \RuntimeException('Kỳ thi đang ở trạng thái "' . self::STATUS[$to] . '" rồi');
        $name = $actor['full_name'] ?? 'Giáo vụ';
        $sent = 0;
        if ($to === 'published') {
            $n = (int) $this->val('SELECT COUNT(*) FROM sm_exam_schedules WHERE exam_period_id = ?', [$id]);
            if ($n === 0) throw new \RuntimeException('Kỳ thi chưa có buổi thi nào, chưa thể công bố. Hãy thêm lịch thi trước.');
            $bad = $this->conflicts($id);
            foreach ($bad as $c) if ($c['level'] === 'error') throw new \RuntimeException('Còn lỗi cần xử lý trước khi công bố: ' . $c['text']);
            DB::update("UPDATE sm_exam_periods SET status='published', published_at=? WHERE id=?", [self::now(), $id]);
            if ($notify) $sent = $this->notifyPeriod($id, $actor, null);
        } else {
            DB::update('UPDATE sm_exam_periods SET status=? WHERE id=?', [$to, $id]);
        }
        $this->log($name, 'period.status', "Đổi trạng thái \"{$p['name']}\": " . self::STATUS[$p['status']] . ' → ' . self::STATUS[$to], $id);
        return ['status' => $to, 'notified' => $sent];
    }

    /** Gửi thông báo hệ thống (bảng sm_notifications – hiện ở chuông thông báo của Giáo vụ). */
    public function notifyPeriod(int $id, array $actor, ?string $custom): int
    {
        $p = $this->needPeriod($id); $st = $this->periodStats([$id])[$id];
        $grades = $st['grades'] ? 'khối ' . implode(', ', $st['grades']) : 'các khối';
        $title = 'Lịch thi: ' . $p['name'];
        $body = $custom !== null && trim($custom) !== '' ? trim($custom) : sprintf('%s diễn ra từ %s đến %s, gồm %d buổi thi cho %s (năm học %s). Xem chi tiết tại Giáo vụ → Đào tạo → Lịch thi.', $p['name'], date('d/m/Y', strtotime($p['start_date'])), date('d/m/Y', strtotime($p['end_date'])), $st['sessions'], $grades, $p['year_label']);
        try {
            DB::insert("INSERT INTO sm_notifications (title, body, type, priority, audience, sender_id, sender_name, created_at) VALUES (?,?,?,?,?,?,?,?)", [mb_substr($title, 0, 250), $body, 'exam', 'high', 'staff', $actor['id'] ?? null, mb_substr((string) ($actor['full_name'] ?? 'Giáo vụ'), 0, 110), self::now()]);
        } catch (\Throwable $e) { throw new \RuntimeException('Không gửi được thông báo (bảng sm_notifications): ' . $e->getMessage()); }
        $this->log((string) ($actor['full_name'] ?? 'Giáo vụ'), 'period.notify', "Gửi thông báo lịch thi \"{$p['name']}\"", $id);
        return 1;
    }

    // ---------------------------------------------------------------- lịch thi (buổi thi)
    private function scheduleSelect(): string
    {
        return 'SELECT s.id, s.exam_period_id AS period_id, s.grade, s.subject_id, sb.name AS subject, sb.code AS subject_code, s.exam_date AS date, s.start_time, s.duration_minutes AS duration, s.exam_format AS format, s.note FROM sm_exam_schedules s JOIN sm_subjects sb ON sb.id = s.subject_id';
    }

    private function sched(array $r, array $roomsByGrade = [], array $supCount = [], array $candByGrade = []): array
    {
        $start = substr((string) $r['start_time'], 0, 5); $dur = (int) $r['duration'];
        $end = substr(self::endTime($r['start_time'], $dur), 0, 5);
        $now = date('Y-m-d H:i');
        $a = $r['date'] . ' ' . $start; $b = $r['date'] . ' ' . $end;
        $status = $now >= $b ? 'done' : ($now >= $a ? 'live' : ($r['date'] === self::today() ? 'today' : 'upcoming'));
        $rooms = $roomsByGrade[(int) $r['grade']] ?? 0;
        return [
            'id' => (int) $r['id'], 'period_id' => (int) $r['period_id'], 'grade' => (int) $r['grade'], 'subject_id' => (int) $r['subject_id'], 'subject' => $r['subject'], 'subject_code' => $r['subject_code'],
            'date' => $r['date'], 'weekday' => self::weekday($r['date']), 'start' => $start, 'end' => $end, 'duration' => $dur, 'format' => $r['format'], 'note' => $r['note'], 'status' => $status,
            'rooms' => $rooms, 'candidates' => $candByGrade[(int) $r['grade']] ?? 0, 'sup_need' => $rooms * self::PER_ROOM, 'sup_done' => $supCount[(int) $r['id']] ?? 0,
        ];
    }

    private function gradeMaps(int $periodId): array
    {
        $rooms = []; $cand = [];
        foreach ($this->rows('SELECT grade, COUNT(DISTINCT room_id) r, COUNT(*) c FROM sm_ex_candidates WHERE period_id = ? GROUP BY grade', [$periodId]) as $r) { $rooms[(int) $r['grade']] = (int) $r['r']; $cand[(int) $r['grade']] = (int) $r['c']; }
        $sup = [];
        foreach ($this->rows('SELECT x.schedule_id, COUNT(*) c FROM sm_ex_supervisors x JOIN sm_exam_schedules s ON s.id = x.schedule_id WHERE s.exam_period_id = ? GROUP BY x.schedule_id', [$periodId]) as $r) $sup[(int) $r['schedule_id']] = (int) $r['c'];
        return [$rooms, $sup, $cand];
    }

    public function schedules(int $periodId, ?int $grade = null): array
    {
        $this->needPeriod($periodId);
        [$rooms, $sup, $cand] = $this->gradeMaps($periodId);
        $w = 'WHERE s.exam_period_id = ?'; $b = [$periodId];
        if ($grade) { $w .= ' AND s.grade = ?'; $b[] = $grade; }
        $rows = $this->rows($this->scheduleSelect() . " $w ORDER BY s.exam_date, s.start_time, s.grade, sb.sort_order", $b);
        return array_map(fn ($r) => $this->sched($r, $rooms, $sup, $cand), $rows);
    }

    private function overlap(string $s1, int $d1, string $s2, int $d2): bool
    {
        $a = strtotime("1970-01-01 $s1"); $b = $a + $d1 * 60; $c = strtotime("1970-01-01 $s2"); $d = $c + $d2 * 60;
        return $a < $d && $c < $b;
    }

    public function saveSchedule(int $periodId, ?int $id, array $d, string $actor): int
    {
        $p = $this->needPeriod($periodId); $this->needOpen($p);
        $grade = (int) ($d['grade'] ?? 0); if (! in_array($grade, self::GRADES, true)) throw new \RuntimeException('Khối phải là 10, 11 hoặc 12');
        $sid = (int) ($d['subject_id'] ?? 0);
        $sub = $this->one('SELECT id, name FROM sm_subjects WHERE id = ?', [$sid]); if (! $sub) throw new \RuntimeException('Môn thi không hợp lệ');
        $date = (string) ($d['date'] ?? ''); if (! self::validDate($date)) throw new \RuntimeException('Ngày thi không hợp lệ');
        if ($date < $p['start_date'] || $date > $p['end_date']) throw new \RuntimeException('Ngày thi phải nằm trong kỳ thi (' . date('d/m/Y', strtotime($p['start_date'])) . ' – ' . date('d/m/Y', strtotime($p['end_date'])) . ')');
        $start = self::normTime($d['start'] ?? ''); if ($start < '06:00:00' || $start > '17:30:00') throw new \RuntimeException('Giờ bắt đầu cần nằm trong khoảng 06:00 – 17:30');
        $dur = (int) ($d['duration'] ?? 0); if ($dur < 15 || $dur > 240) throw new \RuntimeException('Thời lượng từ 15 đến 240 phút');
        $fmt = (string) ($d['format'] ?? ''); if (! in_array($fmt, self::FORMATS, true)) throw new \RuntimeException('Hình thức thi không hợp lệ');
        $note = mb_substr(trim((string) ($d['note'] ?? '')), 0, 255);

        if ($this->val('SELECT COUNT(*) FROM sm_exam_schedules WHERE exam_period_id=? AND grade=? AND subject_id=? AND id<>?', [$periodId, $grade, $sid, (int) $id])) throw new \RuntimeException("Khối $grade đã có môn {$sub['name']} trong kỳ thi này (mỗi môn chỉ thi một buổi)");
        foreach ($this->rows('SELECT s.id, s.start_time, s.duration_minutes, sb.name FROM sm_exam_schedules s JOIN sm_subjects sb ON sb.id = s.subject_id WHERE s.exam_period_id=? AND s.grade=? AND s.exam_date=? AND s.id<>?', [$periodId, $grade, $date, (int) $id]) as $o) {
            if ($this->overlap($start, $dur, $o['start_time'], (int) $o['duration_minutes'])) throw new \RuntimeException("Trùng giờ với môn {$o['name']} của khối $grade (" . substr($o['start_time'], 0, 5) . ' – ' . substr(self::endTime($o['start_time'], (int) $o['duration_minutes']), 0, 5) . ')');
        }
        if ($id) {
            $cur = $this->one('SELECT id FROM sm_exam_schedules WHERE id=? AND exam_period_id=?', [$id, $periodId]); if (! $cur) throw new \RuntimeException('Không tìm thấy buổi thi');
            DB::update('UPDATE sm_exam_schedules SET grade=?, subject_id=?, exam_date=?, start_time=?, duration_minutes=?, exam_format=?, note=? WHERE id=?', [$grade, $sid, $date, $start, $dur, $fmt, $note ?: null, $id]);
            $this->log($actor, 'schedule.update', "Sửa buổi thi {$sub['name']} khối $grade → $date " . substr($start, 0, 5), $periodId);
            return $id;
        }
        DB::insert('INSERT INTO sm_exam_schedules (exam_period_id, grade, subject_id, exam_date, start_time, duration_minutes, exam_format, note) VALUES (?,?,?,?,?,?,?,?)', [$periodId, $grade, $sid, $date, $start, $dur, $fmt, $note ?: null]);
        $nid = (int) DB::getPdo()->lastInsertId();
        $this->log($actor, 'schedule.create', "Thêm buổi thi {$sub['name']} khối $grade ngày $date " . substr($start, 0, 5), $periodId);
        return $nid;
    }

    public function deleteSchedule(int $periodId, int $id, string $actor): void
    {
        $p = $this->needPeriod($periodId); $this->needOpen($p);
        $r = $this->one('SELECT s.id, s.grade, s.exam_date, sb.name FROM sm_exam_schedules s JOIN sm_subjects sb ON sb.id=s.subject_id WHERE s.id=? AND s.exam_period_id=?', [$id, $periodId]);
        if (! $r) throw new \RuntimeException('Không tìm thấy buổi thi');
        DB::delete('DELETE FROM sm_exam_schedules WHERE id=?', [$id]);
        $this->log($actor, 'schedule.delete', "Xóa buổi thi {$r['name']} khối {$r['grade']} ngày {$r['exam_date']}", $periodId);
    }

    /** Dời toàn bộ kỳ thi (ngày bắt đầu, kết thúc và mọi buổi thi) đi N ngày. */
    public function shiftPeriod(int $periodId, int $days, string $actor): void
    {
        $p = $this->needPeriod($periodId); $this->needOpen($p);
        if ($days === 0 || abs($days) > 90) throw new \RuntimeException('Số ngày dời phải khác 0 và không quá 90 ngày');
        DB::transaction(function () use ($periodId, $days) {
            DB::update('UPDATE sm_exam_schedules SET exam_date = DATE_ADD(exam_date, INTERVAL ? DAY) WHERE exam_period_id = ?', [$days, $periodId]);
            DB::update('UPDATE sm_exam_periods SET start_date = DATE_ADD(start_date, INTERVAL ? DAY), end_date = DATE_ADD(end_date, INTERVAL ? DAY) WHERE id = ?', [$days, $days, $periodId]);
        });
        $this->log($actor, 'period.shift', "Dời kỳ thi \"{$p['name']}\" " . ($days > 0 ? '+' : '') . "$days ngày", $periodId);
    }

    /** Tự xếp lịch: mỗi buổi (ca) thi một môn cho mọi khối được chọn; bỏ qua Chủ nhật. */
    public function autoSchedule(int $periodId, array $d, string $actor): array
    {
        $p = $this->needPeriod($periodId); $this->needOpen($p);
        $grades = array_values(array_intersect(self::GRADES, array_map('intval', (array) ($d['grades'] ?? self::GRADES))));
        if (! $grades) throw new \RuntimeException('Hãy chọn ít nhất một khối');
        $subIds = array_values(array_unique(array_map('intval', (array) ($d['subject_ids'] ?? []))));
        if (! $subIds) throw new \RuntimeException('Hãy chọn ít nhất một môn thi');
        $subs = $this->rows('SELECT id, code, name FROM sm_subjects WHERE id IN (' . $this->in($subIds) . ')', $subIds);
        if (count($subs) !== count($subIds)) throw new \RuntimeException('Có môn thi không tồn tại');
        $by = []; foreach ($subs as $s) $by[(int) $s['id']] = $s;
        $slots = array_values(array_filter(array_map('trim', (array) ($d['slots'] ?? ['07:30', '09:45']))));
        if (! $slots || count($slots) > 4) throw new \RuntimeException('Mỗi ngày có từ 1 đến 4 ca thi');
        $slots = array_map(fn ($t) => self::normTime($t), $slots); sort($slots);
        $replace = ! empty($d['replace']);
        $first = (string) ($d['start_date'] ?? $p['start_date']); if (! self::validDate($first)) throw new \RuntimeException('Ngày bắt đầu không hợp lệ');
        if ($first < $p['start_date'] || $first > $p['end_date']) throw new \RuntimeException('Ngày bắt đầu phải nằm trong kỳ thi');

        $plan = []; $cursor = $first; $si = 0;
        foreach ($subIds as $sid) {
            while (date('w', strtotime($cursor)) === '0') $cursor = date('Y-m-d', strtotime("$cursor +1 day"));
            if ($cursor > $p['end_date']) throw new \RuntimeException('Không đủ ngày: ' . count($subIds) . ' môn × ' . count($slots) . ' ca/ngày cần nhiều ngày hơn khoảng ' . date('d/m', strtotime($p['start_date'])) . ' – ' . date('d/m/Y', strtotime($p['end_date'])) . '. Hãy kéo dài kỳ thi, thêm ca thi hoặc bớt môn.');
            $code = $by[$sid]['code'];
            $long = in_array($code, ['TOAN', 'VAN'], true); $mid = $code === 'ANH';
            $plan[] = ['subject_id' => $sid, 'date' => $cursor, 'start' => $slots[$si], 'duration' => $long ? 90 : ($mid ? 60 : 45), 'format' => $long ? 'Tự luận' : 'Trắc nghiệm'];
            if (++$si >= count($slots)) { $si = 0; $cursor = date('Y-m-d', strtotime("$cursor +1 day")); }
        }
        if ($si === 0) { /* ngày cuối đã đủ ca */ }
        $made = 0; $skipped = 0;
        DB::transaction(function () use ($periodId, $grades, $plan, $replace, &$made, &$skipped) {
            if ($replace) DB::delete('DELETE FROM sm_exam_schedules WHERE exam_period_id = ? AND grade IN (' . $this->in($grades) . ')', array_merge([$periodId], $grades));
            foreach ($grades as $g) foreach ($plan as $x) {
                if ($this->val('SELECT COUNT(*) FROM sm_exam_schedules WHERE exam_period_id=? AND grade=? AND subject_id=?', [$periodId, $g, $x['subject_id']])) { $skipped++; continue; }
                DB::insert('INSERT INTO sm_exam_schedules (exam_period_id, grade, subject_id, exam_date, start_time, duration_minutes, exam_format) VALUES (?,?,?,?,?,?,?)', [$periodId, $g, $x['subject_id'], $x['date'], $x['start'], $x['duration'], $x['format']]);
                $made++;
            }
        });
        $this->log($actor, 'schedule.auto', "Tự xếp lịch: tạo $made buổi thi (bỏ qua $skipped buổi đã có), khối " . implode(',', $grades), $periodId);
        return ['created' => $made, 'skipped' => $skipped, 'days' => count(array_unique(array_column($plan, 'date')))];
    }

    // ---------------------------------------------------------------- phòng thi
    public function rooms(?int $periodId = null): array
    {
        $rows = $this->rows('SELECT id, code, name, building, capacity, active FROM sm_ex_rooms ORDER BY code');
        $use = [];
        if ($periodId) foreach ($this->rows('SELECT room_id, grade, COUNT(*) c FROM sm_ex_candidates WHERE period_id = ? AND room_id IS NOT NULL GROUP BY room_id, grade', [$periodId]) as $r) $use[(int) $r['room_id']] = ['grade' => (int) $r['grade'], 'count' => (int) $r['c']];
        foreach ($rows as &$r) { $r['id'] = (int) $r['id']; $r['capacity'] = (int) $r['capacity']; $r['active'] = (bool) $r['active']; $r['use'] = $use[$r['id']] ?? null; }
        return $rows;
    }

    public function saveRoom(?int $id, array $d, string $actor): int
    {
        $code = strtoupper(preg_replace('/\s+/', '', (string) ($d['code'] ?? '')));
        if (! preg_match('/^[A-Z0-9._-]{2,20}$/', $code)) throw new \RuntimeException('Mã phòng gồm 2–20 ký tự chữ/số, ví dụ P101');
        $name = trim((string) ($d['name'] ?? '')); if (mb_strlen($name) < 2 || mb_strlen($name) > 80) throw new \RuntimeException('Tên phòng cần từ 2 đến 80 ký tự');
        $cap = (int) ($d['capacity'] ?? 0); if ($cap < 10 || $cap > 100) throw new \RuntimeException('Sức chứa từ 10 đến 100 chỗ');
        $bld = mb_substr(trim((string) ($d['building'] ?? '')), 0, 60); $active = array_key_exists('active', $d) ? (int) (bool) $d['active'] : 1;
        if ($this->val('SELECT COUNT(*) FROM sm_ex_rooms WHERE code=? AND id<>?', [$code, (int) $id])) throw new \RuntimeException("Mã phòng $code đã tồn tại");
        if ($id) {
            if (! $this->val('SELECT COUNT(*) FROM sm_ex_rooms WHERE id=?', [$id])) throw new \RuntimeException('Không tìm thấy phòng');
            $over = (int) $this->val('SELECT COALESCE(MAX(c),0) FROM (SELECT COUNT(*) c FROM sm_ex_candidates WHERE room_id=? GROUP BY period_id) t', [$id]);
            if ($cap < $over) throw new \RuntimeException("Phòng đang xếp $over thí sinh, không thể giảm sức chứa xuống $cap");
            DB::update('UPDATE sm_ex_rooms SET code=?, name=?, building=?, capacity=?, active=? WHERE id=?', [$code, $name, $bld ?: null, $cap, $active, $id]);
            $this->log($actor, 'room.update', "Sửa phòng thi $code ($cap chỗ)");
            return $id;
        }
        DB::insert('INSERT INTO sm_ex_rooms (code, name, building, capacity, active, created_at) VALUES (?,?,?,?,?,?)', [$code, $name, $bld ?: null, $cap, $active, self::now()]);
        $nid = (int) DB::getPdo()->lastInsertId();
        $this->log($actor, 'room.create', "Thêm phòng thi $code ($cap chỗ)");
        return $nid;
    }

    public function deleteRoom(int $id, string $actor): void
    {
        $r = $this->one('SELECT code FROM sm_ex_rooms WHERE id=?', [$id]); if (! $r) throw new \RuntimeException('Không tìm thấy phòng');
        $used = (int) $this->val('SELECT COUNT(*) FROM sm_ex_candidates WHERE room_id=?', [$id]) + (int) $this->val('SELECT COUNT(*) FROM sm_ex_supervisors WHERE room_id=?', [$id]);
        if ($used) throw new \RuntimeException("Phòng {$r['code']} đang được dùng trong các kỳ thi ($used bản ghi). Hãy chuyển phòng sang trạng thái \"Ngưng dùng\" thay vì xóa.");
        DB::delete('DELETE FROM sm_ex_rooms WHERE id=?', [$id]);
        $this->log($actor, 'room.delete', "Xóa phòng thi {$r['code']}");
    }

    // ---------------------------------------------------------------- thí sinh, số báo danh, xếp phòng
    private function gradesOf(int $periodId, array $p): array
    {
        $g = $this->ids('SELECT DISTINCT grade FROM sm_exam_schedules WHERE exam_period_id = ? ORDER BY grade', [$periodId]);
        return $g ?: [(int) $p['grade']];
    }

    /**
     * Lập danh sách thí sinh từ học sinh thật của năm học (sm_enrollments), cấp SBD và chia phòng.
     * order = alpha (xếp A–Z toàn khối, trộn lớp – chống gian lận) | class (theo lớp).
     */
    public function allocate(int $periodId, array $d, string $actor): array
    {
        $p = $this->needPeriod($periodId); $this->needOpen($p);
        $grades = array_values(array_intersect($this->gradesOf($periodId, $p), array_map('intval', (array) ($d['grades'] ?? self::GRADES))));
        if (! $grades) throw new \RuntimeException('Kỳ thi chưa có buổi thi của khối nào để xếp phòng');
        $per = (int) ($d['per_room'] ?? 40); if ($per < 10 || $per > 100) throw new \RuntimeException('Số thí sinh mỗi phòng từ 10 đến 100');
        $order = ($d['order'] ?? 'alpha') === 'class' ? 'class' : 'alpha';
        $rooms = $this->rows('SELECT id, code, capacity FROM sm_ex_rooms WHERE active = 1 ORDER BY code');
        if (! $rooms) throw new \RuntimeException('Chưa có phòng thi nào. Hãy thêm phòng ở tab "Phòng thi".');
        $summary = [];
        DB::transaction(function () use ($periodId, $p, $grades, $per, $order, $rooms, &$summary) {
            // giải phóng phòng và SBD của các khối được xếp lại
            $this->wipe($periodId, $grades);
            $usedByOther = array_map('intval', array_column($this->rows('SELECT DISTINCT room_id FROM sm_ex_candidates WHERE period_id=? AND room_id IS NOT NULL', [$periodId]), 'room_id'));
            $taken = array_flip($usedByOther);
            foreach ($grades as $g) {
                $sort = $order === 'class' ? 'c.name, ' : '';
                $stu = $this->rows("SELECT e.student_id, e.class_id FROM sm_enrollments e JOIN sm_classes c ON c.id = e.class_id JOIN sm_students s ON s.id = e.student_id WHERE e.school_year_id = ? AND c.grade = ? ORDER BY {$sort}SUBSTRING_INDEX(s.full_name, ' ', -1) COLLATE utf8mb4_unicode_ci, s.full_name COLLATE utf8mb4_unicode_ci, s.id", [$p['school_year_id'], $g]);
                $n = count($stu);
                if ($n === 0) { $summary[] = ['grade' => $g, 'students' => 0, 'rooms' => 0, 'sbd_from' => null, 'sbd_to' => null, 'warning' => "Khối $g chưa có học sinh trong năm học này"]; continue; }
                if ($n > 999) throw new \RuntimeException("Khối $g có $n học sinh, vượt giới hạn 999 số báo danh");
                $free = []; foreach ($rooms as $r) if (! isset($taken[(int) $r['id']])) $free[] = $r;
                $need = (int) ceil($n / $per);
                if (count($free) < $need) throw new \RuntimeException("Khối $g có $n học sinh, cần $need phòng (mỗi phòng tối đa $per) nhưng chỉ còn " . count($free) . ' phòng trống. Hãy thêm phòng hoặc tăng số thí sinh mỗi phòng.');
                $use = array_slice($free, 0, $need); $base = intdiv($n, $need); $extra = $n % $need; $pos = 0; $rows = [];
                foreach ($use as $ri => $room) {
                    $size = $base + ($ri < $extra ? 1 : 0);
                    if ($size > (int) $room['capacity']) throw new \RuntimeException("Phòng {$room['code']} chỉ có {$room['capacity']} chỗ nhưng được chia $size thí sinh. Giảm số thí sinh mỗi phòng.");
                    $taken[(int) $room['id']] = true;
                    for ($k = 1; $k <= $size; $k++, $pos++) $rows[] = [$periodId, $stu[$pos]['student_id'], $stu[$pos]['class_id'], $g, sprintf('%d%03d', $g, $pos + 1), $room['id'], $k];
                }
                foreach (array_chunk($rows, 100) as $chunk) {
                    $ph = implode(',', array_fill(0, count($chunk), '(?,?,?,?,?,?,?)'));
                    DB::insert("INSERT INTO sm_ex_candidates (period_id, student_id, class_id, grade, sbd, room_id, seat_no) VALUES $ph", array_merge(...$chunk));
                }
                $summary[] = ['grade' => $g, 'students' => $n, 'rooms' => $need, 'sbd_from' => sprintf('%d001', $g), 'sbd_to' => sprintf('%d%03d', $g, $n), 'warning' => null];
            }
        });
        $this->log($actor, 'room.allocate', 'Xếp phòng thi: ' . implode('; ', array_map(fn ($s) => "khối {$s['grade']}: {$s['students']} HS / {$s['rooms']} phòng", $summary)), $periodId);
        return $summary;
    }

    /** Xóa danh sách thí sinh (và phân công giám thị của các khối đó). */
    private function wipe(int $periodId, array $grades): void
    {
        $in = $this->in($grades);
        DB::delete("DELETE x FROM sm_ex_supervisors x JOIN sm_exam_schedules s ON s.id = x.schedule_id WHERE s.exam_period_id = ? AND s.grade IN ($in)", array_merge([$periodId], $grades));
        DB::delete("DELETE FROM sm_ex_candidates WHERE period_id = ? AND grade IN ($in)", array_merge([$periodId], $grades));
    }

    public function clearAllocation(int $periodId, array $grades, string $actor): void
    {
        $p = $this->needPeriod($periodId); $this->needOpen($p);
        $grades = array_values(array_intersect(self::GRADES, array_map('intval', $grades))) ?: self::GRADES;
        DB::transaction(fn () => $this->wipe($periodId, $grades));
        $this->log($actor, 'room.clear', 'Xóa danh sách thí sinh & phân công giám thị khối ' . implode(',', $grades), $periodId);
    }

    public function candidates(int $periodId, array $f, int $page, int $per): array
    {
        $this->needPeriod($periodId);
        $w = 'WHERE c.period_id = ?'; $b = [$periodId];
        if (! empty($f['grade'])) { $w .= ' AND c.grade = ?'; $b[] = (int) $f['grade']; }
        if (! empty($f['class_id'])) { $w .= ' AND c.class_id = ?'; $b[] = (int) $f['class_id']; }
        if (! empty($f['room_id'])) { $w .= ' AND c.room_id = ?'; $b[] = (int) $f['room_id']; }
        if (! empty($f['q'])) { $q = '%' . str_replace(['%', '_'], ['\\%', '\\_'], trim((string) $f['q'])) . '%'; $w .= ' AND (s.full_name LIKE ? OR s.code LIKE ? OR c.sbd LIKE ?)'; array_push($b, $q, $q, $q); }
        $from = "FROM sm_ex_candidates c JOIN sm_students s ON s.id = c.student_id JOIN sm_classes k ON k.id = c.class_id LEFT JOIN sm_ex_rooms r ON r.id = c.room_id $w";
        $total = (int) $this->val("SELECT COUNT(*) $from", $b);
        $page = max(1, $page); $per = max(5, min(200, $per));
        $items = $this->rows("SELECT c.id, c.student_id, s.code AS student_code, s.full_name, s.gender, s.birth_date, c.class_id, k.name AS class_name, c.grade, c.sbd, c.room_id, r.code AS room_code, r.name AS room_name, c.seat_no $from ORDER BY c.grade, c.sbd LIMIT $per OFFSET " . (($page - 1) * $per), $b);
        foreach ($items as &$i) { foreach (['id', 'student_id', 'class_id', 'grade'] as $k) $i[$k] = (int) $i[$k]; $i['room_id'] = $i['room_id'] === null ? null : (int) $i['room_id']; $i['seat_no'] = $i['seat_no'] === null ? null : (int) $i['seat_no']; }
        return ['items' => $items, 'total' => $total, 'page' => $page, 'per_page' => $per];
    }

    public function classesOf(int $periodId): array
    {
        return $this->rows('SELECT DISTINCT k.id, k.name, k.grade FROM sm_ex_candidates c JOIN sm_classes k ON k.id = c.class_id WHERE c.period_id = ? ORDER BY k.grade, k.name', [$periodId]);
    }

    /** Chuyển một thí sinh sang phòng khác (cùng khối, còn chỗ). */
    public function moveCandidate(int $periodId, int $candId, int $roomId, string $actor): void
    {
        $p = $this->needPeriod($periodId); $this->needOpen($p);
        $c = $this->one('SELECT c.*, s.full_name FROM sm_ex_candidates c JOIN sm_students s ON s.id=c.student_id WHERE c.id=? AND c.period_id=?', [$candId, $periodId]); if (! $c) throw new \RuntimeException('Không tìm thấy thí sinh');
        $r = $this->one('SELECT id, code, capacity, active FROM sm_ex_rooms WHERE id=?', [$roomId]); if (! $r) throw new \RuntimeException('Không tìm thấy phòng');
        if ((int) $c['room_id'] === $roomId) throw new \RuntimeException('Thí sinh đang ở phòng này rồi');
        $other = (int) $this->val('SELECT COUNT(*) FROM sm_ex_candidates WHERE period_id=? AND room_id=? AND grade<>?', [$periodId, $roomId, $c['grade']]);
        if ($other) throw new \RuntimeException("Phòng {$r['code']} đang dành cho khối khác trong kỳ thi này");
        $cnt = (int) $this->val('SELECT COUNT(*) FROM sm_ex_candidates WHERE period_id=? AND room_id=?', [$periodId, $roomId]);
        if ($cnt >= (int) $r['capacity']) throw new \RuntimeException("Phòng {$r['code']} đã đủ {$r['capacity']} chỗ");
        $used = $this->ids('SELECT seat_no FROM sm_ex_candidates WHERE period_id=? AND room_id=? AND seat_no IS NOT NULL', [$periodId, $roomId]); $seat = 1; while (in_array($seat, $used, true)) $seat++;
        DB::update('UPDATE sm_ex_candidates SET room_id=?, seat_no=? WHERE id=?', [$roomId, $seat, $candId]);
        // phòng mới của khối chưa có giám thị ở các buổi → để Giáo vụ phân công lại; phòng cũ nếu trống hẳn thì dọn giám thị
        if (! (int) $this->val('SELECT COUNT(*) FROM sm_ex_candidates WHERE period_id=? AND room_id=?', [$periodId, (int) $c['room_id']])) DB::delete('DELETE x FROM sm_ex_supervisors x JOIN sm_exam_schedules s ON s.id=x.schedule_id WHERE s.exam_period_id=? AND x.room_id=?', [$periodId, (int) $c['room_id']]);
        $this->log($actor, 'room.move', "Chuyển {$c['full_name']} (SBD {$c['sbd']}) sang phòng {$r['code']} ghế $seat", $periodId);
    }

    /** Tổng hợp theo phòng: khối, sĩ số, dải SBD, lớp và độ phủ giám thị. */
    public function roomBoard(int $periodId): array
    {
        $this->needPeriod($periodId);
        $rows = $this->rows('SELECT r.id, r.code, r.name, r.building, r.capacity, c.grade, COUNT(*) AS n, MIN(c.sbd) AS sbd_from, MAX(c.sbd) AS sbd_to FROM sm_ex_candidates c JOIN sm_ex_rooms r ON r.id = c.room_id WHERE c.period_id = ? GROUP BY r.id, r.code, r.name, r.building, r.capacity, c.grade ORDER BY c.grade, r.code', [$periodId]);
        $cls = [];
        foreach ($this->rows('SELECT c.room_id, k.name, COUNT(*) n FROM sm_ex_candidates c JOIN sm_classes k ON k.id = c.class_id WHERE c.period_id = ? AND c.room_id IS NOT NULL GROUP BY c.room_id, k.name ORDER BY k.name', [$periodId]) as $r) $cls[(int) $r['room_id']][] = ['name' => $r['name'], 'n' => (int) $r['n']];
        $sess = [];
        foreach ($this->rows('SELECT grade, COUNT(*) n FROM sm_exam_schedules WHERE exam_period_id = ? GROUP BY grade', [$periodId]) as $r) $sess[(int) $r['grade']] = (int) $r['n'];
        $sup = [];
        foreach ($this->rows('SELECT x.room_id, COUNT(*) n FROM sm_ex_supervisors x JOIN sm_exam_schedules s ON s.id = x.schedule_id WHERE s.exam_period_id = ? GROUP BY x.room_id', [$periodId]) as $r) $sup[(int) $r['room_id']] = (int) $r['n'];
        $out = [];
        foreach ($rows as $r) {
            $id = (int) $r['id']; $g = (int) $r['grade'];
            $out[] = ['id' => $id, 'code' => $r['code'], 'name' => $r['name'], 'building' => $r['building'], 'capacity' => (int) $r['capacity'], 'grade' => $g, 'count' => (int) $r['n'], 'sbd_from' => $r['sbd_from'], 'sbd_to' => $r['sbd_to'], 'classes' => $cls[$id] ?? [], 'sup_done' => $sup[$id] ?? 0, 'sup_need' => ($sess[$g] ?? 0) * self::PER_ROOM];
        }
        return $out;
    }

    // ---------------------------------------------------------------- giám thị
    public function supervisionOverview(int $periodId): array
    {
        $this->needPeriod($periodId);
        return $this->schedules($periodId);
    }

    /** Bảng phân công của một buổi thi: từng phòng + giám thị. */
    public function supervisionGrid(int $periodId, int $scheduleId): array
    {
        $this->needPeriod($periodId);
        $s = $this->one($this->scheduleSelect() . ' WHERE s.id = ? AND s.exam_period_id = ?', [$scheduleId, $periodId]); if (! $s) throw new \RuntimeException('Không tìm thấy buổi thi');
        [$rm, $sup, $cand] = $this->gradeMaps($periodId);
        $sched = $this->sched($s, $rm, $sup, $cand);
        $rooms = $this->rows('SELECT r.id, r.code, r.name, COUNT(*) n FROM sm_ex_candidates c JOIN sm_ex_rooms r ON r.id = c.room_id WHERE c.period_id = ? AND c.grade = ? GROUP BY r.id, r.code, r.name ORDER BY r.code', [$periodId, $s['grade']]);
        $map = [];
        foreach ($this->rows('SELECT x.id, x.room_id, x.teacher_id, x.duty, t.full_name, t.code, sb.name AS main_subject FROM sm_ex_supervisors x JOIN sm_teachers t ON t.id = x.teacher_id JOIN sm_subjects sb ON sb.id = t.main_subject_id WHERE x.schedule_id = ? ORDER BY x.duty, x.id', [$scheduleId]) as $r)
            $map[(int) $r['room_id']][] = ['id' => (int) $r['id'], 'teacher_id' => (int) $r['teacher_id'], 'duty' => $r['duty'], 'full_name' => $r['full_name'], 'code' => $r['code'], 'main_subject' => $r['main_subject']];
        foreach ($rooms as &$r) { $r['id'] = (int) $r['id']; $r['count'] = (int) $r['n']; unset($r['n']); $r['supervisors'] = $map[$r['id']] ?? []; }
        return ['schedule' => $sched, 'rooms' => $rooms, 'per_room' => self::PER_ROOM];
    }

    private function busy(int $teacherId, array $s, ?int $exceptSchedule = null): ?array
    {
        foreach ($this->rows('SELECT x.schedule_id, s.start_time, s.duration_minutes, s.grade, sb.name AS subject, r.code AS room FROM sm_ex_supervisors x JOIN sm_exam_schedules s ON s.id = x.schedule_id JOIN sm_subjects sb ON sb.id = s.subject_id JOIN sm_ex_rooms r ON r.id = x.room_id WHERE x.teacher_id = ? AND s.exam_date = ?', [$teacherId, $s['exam_date']]) as $o) {
            if ($exceptSchedule && (int) $o['schedule_id'] === $exceptSchedule) { if ($o['schedule_id'] == $s['id']) return $o; continue; }
            if ($this->overlap($s['start_time'], (int) $s['duration_minutes'], $o['start_time'], (int) $o['duration_minutes'])) return $o;
        }
        return null;
    }

    public function assignSupervisor(int $periodId, int $scheduleId, int $roomId, int $teacherId, string $actor): int
    {
        $p = $this->needPeriod($periodId); $this->needOpen($p);
        $s = $this->one('SELECT s.*, sb.name AS subject FROM sm_exam_schedules s JOIN sm_subjects sb ON sb.id=s.subject_id WHERE s.id=? AND s.exam_period_id=?', [$scheduleId, $periodId]); if (! $s) throw new \RuntimeException('Không tìm thấy buổi thi');
        if (! (int) $this->val('SELECT COUNT(*) FROM sm_ex_candidates WHERE period_id=? AND grade=? AND room_id=?', [$periodId, $s['grade'], $roomId])) throw new \RuntimeException('Phòng này không có thí sinh khối ' . $s['grade'] . ' trong kỳ thi');
        $t = $this->one('SELECT id, full_name FROM sm_teachers WHERE id=?', [$teacherId]); if (! $t) throw new \RuntimeException('Không tìm thấy giáo viên');
        $cnt = (int) $this->val('SELECT COUNT(*) FROM sm_ex_supervisors WHERE schedule_id=? AND room_id=?', [$scheduleId, $roomId]);
        if ($cnt >= self::PER_ROOM) throw new \RuntimeException('Phòng này đã đủ ' . self::PER_ROOM . ' giám thị');
        $b = $this->busy($teacherId, $s);
        if ($b) throw new \RuntimeException("{$t['full_name']} đang coi thi phòng {$b['room']} (môn {$b['subject']} khối {$b['grade']}) trùng giờ");
        DB::insert('INSERT INTO sm_ex_supervisors (schedule_id, room_id, teacher_id, duty, created_at) VALUES (?,?,?,?,?)', [$scheduleId, $roomId, $teacherId, $cnt === 0 ? 'chief' : 'second', self::now()]);
        $nid = (int) DB::getPdo()->lastInsertId();
        $this->log($actor, 'sup.assign', "Phân công {$t['full_name']} coi thi {$s['subject']} khối {$s['grade']} ngày {$s['exam_date']}", $periodId);
        return $nid;
    }

    public function removeSupervisor(int $periodId, int $id, string $actor): void
    {
        $p = $this->needPeriod($periodId); $this->needOpen($p);
        $r = $this->one('SELECT x.id, t.full_name, s.exam_date FROM sm_ex_supervisors x JOIN sm_exam_schedules s ON s.id=x.schedule_id JOIN sm_teachers t ON t.id=x.teacher_id WHERE x.id=? AND s.exam_period_id=?', [$id, $periodId]); if (! $r) throw new \RuntimeException('Không tìm thấy phân công');
        DB::delete('DELETE FROM sm_ex_supervisors WHERE id=?', [$id]);
        $this->log($actor, 'sup.remove', "Gỡ phân công {$r['full_name']} ngày {$r['exam_date']}", $periodId);
    }

    /**
     * Tự phân công giám thị: cân bằng số buổi, không trùng giờ (kể cả giữa các kỳ thi),
     * ưu tiên giáo viên không dạy chính môn đang thi.
     */
    public function autoSupervise(int $periodId, array $d, string $actor): array
    {
        $p = $this->needPeriod($periodId); $this->needOpen($p);
        $reset = ! empty($d['reset']); $avoid = ! array_key_exists('avoid_own', $d) || ! empty($d['avoid_own']);
        $only = array_values(array_filter(array_map('intval', (array) ($d['schedule_ids'] ?? []))));
        $sch = $this->rows('SELECT s.*, sb.name AS subject FROM sm_exam_schedules s JOIN sm_subjects sb ON sb.id = s.subject_id WHERE s.exam_period_id = ? ORDER BY s.exam_date, s.start_time, s.grade', [$periodId]);
        if ($only) $sch = array_values(array_filter($sch, fn ($s) => in_array((int) $s['id'], $only, true)));
        if (! $sch) throw new \RuntimeException('Kỳ thi chưa có buổi thi nào');
        if (! (int) $this->val('SELECT COUNT(*) FROM sm_ex_candidates WHERE period_id=? AND room_id IS NOT NULL', [$periodId])) throw new \RuntimeException('Chưa xếp phòng thi. Hãy xếp phòng ở tab "Phòng thi" trước khi phân công giám thị.');
        $teachers = $this->rows('SELECT id, full_name, main_subject_id FROM sm_teachers ORDER BY id');
        if (! $teachers) throw new \RuntimeException('Chưa có giáo viên trong hệ thống');
        $roomsBy = [];
        foreach ($this->rows('SELECT DISTINCT grade, room_id, r.code FROM sm_ex_candidates c JOIN sm_ex_rooms r ON r.id = c.room_id WHERE c.period_id = ? ORDER BY r.code', [$periodId]) as $r) $roomsBy[(int) $r['grade']][] = (int) $r['room_id'];

        $made = 0; $unfilled = 0; $own = 0; $kept = 0;
        DB::transaction(function () use ($sch, $teachers, $roomsBy, $reset, $avoid, $periodId, &$made, &$unfilled, &$own, &$kept) {
            if ($reset) DB::delete('DELETE FROM sm_ex_supervisors WHERE schedule_id IN (' . $this->in(array_column($sch, 'id')) . ')', array_column($sch, 'id'));
            // tải hiện có (toàn hệ thống) và lịch bận của từng giáo viên
            $load = []; foreach ($teachers as $t) $load[(int) $t['id']] = 0;
            $busy = [];
            foreach ($this->rows('SELECT x.teacher_id, x.schedule_id, s.exam_date, s.start_time, s.duration_minutes FROM sm_ex_supervisors x JOIN sm_exam_schedules s ON s.id = x.schedule_id') as $r) {
                $busy[(int) $r['teacher_id']][] = [$r['exam_date'], $r['start_time'], (int) $r['duration_minutes'], (int) $r['schedule_id']];
                if (isset($load[(int) $r['teacher_id']])) $load[(int) $r['teacher_id']]++;
            }
            foreach ($sch as $s) {
                $sid = (int) $s['id'];
                foreach ($roomsBy[(int) $s['grade']] ?? [] as $room) {
                    $have = (int) $this->val('SELECT COUNT(*) FROM sm_ex_supervisors WHERE schedule_id=? AND room_id=?', [$sid, $room]);
                    $kept += $have;
                    for ($slot = $have; $slot < self::PER_ROOM; $slot++) {
                        $best = null; $bs = null;
                        foreach ($teachers as $t) {
                            $tid = (int) $t['id']; $clash = false;
                            foreach ($busy[$tid] ?? [] as $b) if ($b[0] === $s['exam_date'] && ($b[3] === $sid || $this->overlap($s['start_time'], (int) $s['duration_minutes'], $b[1], $b[2]))) { $clash = true; break; }
                            if ($clash) continue;
                            $sc = $load[$tid] * 10 + ($avoid && (int) $t['main_subject_id'] === (int) $s['subject_id'] ? 1000 : 0) + $tid / 1000;
                            if ($bs === null || $sc < $bs) { $bs = $sc; $best = $t; }
                        }
                        if (! $best) { $unfilled++; continue; }
                        $tid = (int) $best['id'];
                        DB::insert('INSERT INTO sm_ex_supervisors (schedule_id, room_id, teacher_id, duty, created_at) VALUES (?,?,?,?,?)', [$sid, $room, $tid, $slot === 0 ? 'chief' : 'second', self::now()]);
                        $busy[$tid][] = [$s['exam_date'], $s['start_time'], (int) $s['duration_minutes'], $sid]; $load[$tid]++; $made++;
                        if ($avoid && (int) $best['main_subject_id'] === (int) $s['subject_id']) $own++;
                    }
                }
            }
        });
        $this->log($actor, 'sup.auto', "Tự phân công giám thị: thêm $made lượt, còn thiếu $unfilled", $periodId);
        return ['created' => $made, 'unfilled' => $unfilled, 'own_subject' => $own, 'kept' => $kept];
    }

    public function teacherLoad(int $periodId): array
    {
        $this->needPeriod($periodId);
        $rows = $this->rows('SELECT t.id, t.code, t.full_name, sb.name AS main_subject, COUNT(x.id) AS sessions, COALESCE(SUM(s.duration_minutes),0) AS minutes FROM sm_teachers t JOIN sm_subjects sb ON sb.id = t.main_subject_id LEFT JOIN (SELECT x2.* FROM sm_ex_supervisors x2 JOIN sm_exam_schedules s2 ON s2.id = x2.schedule_id WHERE s2.exam_period_id = ?) x ON x.teacher_id = t.id LEFT JOIN sm_exam_schedules s ON s.id = x.schedule_id GROUP BY t.id, t.code, t.full_name, sb.name ORDER BY sessions DESC, t.full_name', [$periodId]);
        foreach ($rows as &$r) { $r['id'] = (int) $r['id']; $r['sessions'] = (int) $r['sessions']; $r['minutes'] = (int) $r['minutes']; }
        return $rows;
    }

    public function teacherDuty(int $periodId, int $teacherId): array
    {
        $this->needPeriod($periodId);
        return array_map(function ($r) { $r['end'] = substr(self::endTime($r['start_time'], (int) $r['duration']), 0, 5); $r['start'] = substr($r['start_time'], 0, 5); $r['weekday'] = self::weekday($r['date']); unset($r['start_time']); return $r; },
            $this->rows('SELECT s.exam_date AS date, s.start_time, s.duration_minutes AS duration, s.grade, sb.name AS subject, r.code AS room, r.name AS room_name, x.duty FROM sm_ex_supervisors x JOIN sm_exam_schedules s ON s.id = x.schedule_id JOIN sm_subjects sb ON sb.id = s.subject_id JOIN sm_ex_rooms r ON r.id = x.room_id WHERE s.exam_period_id = ? AND x.teacher_id = ? ORDER BY s.exam_date, s.start_time', [$periodId, $teacherId]));
    }

    // ---------------------------------------------------------------- kiểm tra xung đột
    public function conflicts(int $periodId): array
    {
        $p = $this->needPeriod($periodId); $out = [];
        $sch = $this->rows('SELECT s.id, s.grade, s.exam_date, s.start_time, s.duration_minutes, sb.name FROM sm_exam_schedules s JOIN sm_subjects sb ON sb.id = s.subject_id WHERE s.exam_period_id = ? ORDER BY s.exam_date, s.start_time', [$periodId]);
        if (! $sch) { $out[] = ['level' => 'warn', 'code' => 'empty', 'count' => 0, 'text' => 'Kỳ thi chưa có buổi thi nào']; return $out; }
        $over = 0; $outside = 0;
        foreach ($sch as $i => $a) {
            if ($a['exam_date'] < $p['start_date'] || $a['exam_date'] > $p['end_date']) $outside++;
            for ($j = $i + 1; $j < count($sch); $j++) { $b = $sch[$j]; if ($b['exam_date'] !== $a['exam_date']) break; if ($a['grade'] === $b['grade'] && $this->overlap($a['start_time'], (int) $a['duration_minutes'], $b['start_time'], (int) $b['duration_minutes'])) $over++; }
        }
        if ($over) $out[] = ['level' => 'error', 'code' => 'grade_overlap', 'count' => $over, 'text' => "$over cặp môn của cùng một khối bị trùng giờ"];
        if ($outside) $out[] = ['level' => 'error', 'code' => 'outside', 'count' => $outside, 'text' => "$outside buổi thi nằm ngoài khoảng ngày của kỳ thi"];
        $grades = array_values(array_unique(array_map(fn ($s) => (int) $s['grade'], $sch)));
        $have = []; foreach ($this->rows('SELECT grade, COUNT(*) c, SUM(room_id IS NULL) u FROM sm_ex_candidates WHERE period_id = ? GROUP BY grade', [$periodId]) as $r) $have[(int) $r['grade']] = $r;
        $noCand = array_values(array_filter($grades, fn ($g) => empty($have[$g])));
        if ($noCand) $out[] = ['level' => 'warn', 'code' => 'no_candidates', 'count' => count($noCand), 'text' => 'Chưa lập danh sách thí sinh / xếp phòng cho khối ' . implode(', ', $noCand)];
        $capErr = (int) $this->val('SELECT COUNT(*) FROM (SELECT c.room_id FROM sm_ex_candidates c JOIN sm_ex_rooms r ON r.id = c.room_id WHERE c.period_id = ? GROUP BY c.room_id, r.capacity HAVING COUNT(*) > r.capacity) t', [$periodId]);
        if ($capErr) $out[] = ['level' => 'error', 'code' => 'capacity', 'count' => $capErr, 'text' => "$capErr phòng thi xếp quá sức chứa"];
        $mix = (int) $this->val('SELECT COUNT(*) FROM (SELECT room_id FROM sm_ex_candidates WHERE period_id = ? AND room_id IS NOT NULL GROUP BY room_id HAVING COUNT(DISTINCT grade) > 1) t', [$periodId]);
        if ($mix) $out[] = ['level' => 'error', 'code' => 'room_mix', 'count' => $mix, 'text' => "$mix phòng thi bị xếp lẫn nhiều khối"];
        $dbl = (int) $this->val('SELECT COUNT(*) FROM sm_ex_supervisors a JOIN sm_exam_schedules sa ON sa.id = a.schedule_id JOIN sm_ex_supervisors b ON b.teacher_id = a.teacher_id AND b.id > a.id JOIN sm_exam_schedules sb ON sb.id = b.schedule_id AND sb.exam_date = sa.exam_date AND sb.start_time < ADDTIME(sa.start_time, SEC_TO_TIME(sa.duration_minutes * 60)) AND sa.start_time < ADDTIME(sb.start_time, SEC_TO_TIME(sb.duration_minutes * 60)) WHERE sa.exam_period_id = ? OR sb.exam_period_id = ?', [$periodId, $periodId]);
        if ($dbl) $out[] = ['level' => 'error', 'code' => 'teacher_double', 'count' => $dbl, 'text' => "$dbl lượt giáo viên bị phân công coi 2 phòng trùng giờ"];
        $st = $this->periodStats([$periodId])[$periodId];
        if ($st['sup_need'] > $st['sup_done'] && $st['rooms'] > 0) $out[] = ['level' => 'warn', 'code' => 'sup_missing', 'count' => $st['sup_need'] - $st['sup_done'], 'text' => 'Còn thiếu ' . ($st['sup_need'] - $st['sup_done']) . ' lượt giám thị (' . $st['sup_done'] . '/' . $st['sup_need'] . ')'];
        return $out;
    }

    // ---------------------------------------------------------------- tổng quan
    public function overview(int $year): array
    {
        $periods = $this->periods($year); $today = self::today();
        $k = ['periods' => count($periods), 'draft' => 0, 'published' => 0, 'closed' => 0, 'sessions' => 0, 'upcoming' => 0, 'today' => 0, 'candidates' => 0];
        foreach ($periods as $p) { $k[$p['status']] = ($k[$p['status']] ?? 0) + 1; $k['sessions'] += $p['stats']['sessions']; $k['upcoming'] += $p['stats']['upcoming']; $k['candidates'] = max($k['candidates'], $p['stats']['candidates']); }
        $k['today'] = (int) $this->val('SELECT COUNT(*) FROM sm_exam_schedules s JOIN sm_exam_periods p ON p.id = s.exam_period_id WHERE p.school_year_id = ? AND p.status <> ? AND s.exam_date = ?', [$year, 'draft', $today]);
        $k['rooms'] = (int) $this->val('SELECT COUNT(*) FROM sm_ex_rooms WHERE active = 1');
        $k['teachers'] = (int) $this->val('SELECT COUNT(*) FROM sm_teachers');
        $k['students'] = (int) $this->val('SELECT COUNT(*) FROM sm_enrollments WHERE school_year_id = ?', [$year]);
        $next = $this->rows('SELECT s.id, s.exam_period_id AS period_id, p.name AS period_name, p.status AS period_status, s.grade, sb.name AS subject, s.exam_date AS date, s.start_time, s.duration_minutes AS duration, s.exam_format AS format FROM sm_exam_schedules s JOIN sm_exam_periods p ON p.id = s.exam_period_id JOIN sm_subjects sb ON sb.id = s.subject_id WHERE p.school_year_id = ? AND s.exam_date >= ? ORDER BY s.exam_date, s.start_time, s.grade LIMIT 12', [$year, $today]);
        foreach ($next as &$n) { $n['id'] = (int) $n['id']; $n['period_id'] = (int) $n['period_id']; $n['grade'] = (int) $n['grade']; $n['weekday'] = self::weekday($n['date']); $n['start'] = substr($n['start_time'], 0, 5); $n['end'] = substr(self::endTime($n['start_time'], (int) $n['duration']), 0, 5); unset($n['start_time']); }
        $alerts = [];
        foreach ($periods as $p) {
            if ($p['status'] === 'closed') continue;
            foreach ($this->conflicts($p['id']) as $c) $alerts[] = ['period_id' => $p['id'], 'period' => $p['name'], 'level' => $c['level'], 'text' => $c['text']];
            if ($p['status'] === 'draft') $alerts[] = ['period_id' => $p['id'], 'period' => $p['name'], 'level' => 'info', 'text' => 'Kỳ thi còn ở bản nháp, chưa công bố'];
        }
        usort($alerts, fn ($a, $b) => ['error' => 0, 'warn' => 1, 'info' => 2][$a['level']] <=> ['error' => 0, 'warn' => 1, 'info' => 2][$b['level']]);
        $byGrade = $this->rows('SELECT s.grade, COUNT(*) n FROM sm_exam_schedules s JOIN sm_exam_periods p ON p.id = s.exam_period_id WHERE p.school_year_id = ? GROUP BY s.grade ORDER BY s.grade', [$year]);
        $bySub = $this->rows('SELECT sb.name, COUNT(*) n FROM sm_exam_schedules s JOIN sm_exam_periods p ON p.id = s.exam_period_id JOIN sm_subjects sb ON sb.id = s.subject_id WHERE p.school_year_id = ? GROUP BY sb.id, sb.name ORDER BY n DESC, sb.sort_order', [$year]);
        return ['kpi' => $k, 'periods' => $periods, 'next' => $next, 'alerts' => array_slice($alerts, 0, 12), 'by_grade' => $byGrade, 'by_subject' => $bySub, 'today' => $today];
    }

    // ---------------------------------------------------------------- in ấn / xuất file
    public function printData(int $periodId, string $type, array $f): array
    {
        $p = $this->period($periodId);
        $head = ['period' => ['id' => $p['id'], 'name' => $p['name'], 'year' => $p['year_label'], 'semester' => $p['semester'], 'start_date' => $p['start_date'], 'end_date' => $p['end_date']], 'type' => $type, 'printed_at' => self::now()];
        if ($type === 'schedule') {
            $g = ! empty($f['grade']) ? (int) $f['grade'] : null;
            return $head + ['sections' => array_map(fn ($gr) => ['grade' => $gr, 'items' => array_values(array_filter($this->schedules($periodId), fn ($s) => $s['grade'] === $gr))], $g ? [$g] : $p['stats']['grades'])];
        }
        if ($type === 'rooms') {
            $w = 'c.period_id = ?'; $b = [$periodId];
            if (! empty($f['room_id'])) { $w .= ' AND c.room_id = ?'; $b[] = (int) $f['room_id']; }
            if (! empty($f['grade'])) { $w .= ' AND c.grade = ?'; $b[] = (int) $f['grade']; }
            $rows = $this->rows("SELECT c.room_id, r.code, r.name, c.grade, c.seat_no, c.sbd, s.full_name, s.birth_date, s.gender, k.name AS class_name FROM sm_ex_candidates c JOIN sm_ex_rooms r ON r.id = c.room_id JOIN sm_students s ON s.id = c.student_id JOIN sm_classes k ON k.id = c.class_id WHERE $w ORDER BY r.code, c.seat_no", $b);
            $rooms = [];
            foreach ($rows as $r) { $k = (int) $r['room_id']; $rooms[$k]['room'] = ['id' => $k, 'code' => $r['code'], 'name' => $r['name'], 'grade' => (int) $r['grade']]; $rooms[$k]['items'][] = ['seat' => (int) $r['seat_no'], 'sbd' => $r['sbd'], 'full_name' => $r['full_name'], 'birth_date' => $r['birth_date'], 'gender' => $r['gender'], 'class_name' => $r['class_name']]; }
            return $head + ['rooms' => array_values($rooms)];
        }
        if ($type === 'tickets') {
            $w = 'c.period_id = ?'; $b = [$periodId];
            foreach (['grade', 'class_id', 'room_id', 'student_id'] as $k) if (! empty($f[$k])) { $w .= " AND c.$k = ?"; $b[] = (int) $f[$k]; }
            $rows = $this->rows("SELECT c.sbd, c.grade, c.seat_no, r.code AS room_code, r.name AS room_name, s.code AS student_code, s.full_name, s.birth_date, k.name AS class_name FROM sm_ex_candidates c JOIN sm_students s ON s.id = c.student_id JOIN sm_classes k ON k.id = c.class_id LEFT JOIN sm_ex_rooms r ON r.id = c.room_id WHERE $w ORDER BY c.grade, c.sbd LIMIT 400", $b);
            $sc = []; foreach ($this->schedules($periodId) as $s) $sc[$s['grade']][] = $s;
            return $head + ['tickets' => $rows, 'schedule' => $sc];
        }
        if ($type === 'duty') {
            $load = array_values(array_filter($this->teacherLoad($periodId), fn ($t) => $t['sessions'] > 0 && (empty($f['teacher_id']) || $t['id'] === (int) $f['teacher_id'])));
            return $head + ['teachers' => array_map(fn ($t) => ['id' => $t['id'], 'code' => $t['code'], 'full_name' => $t['full_name'], 'items' => $this->teacherDuty($periodId, $t['id'])], array_slice($load, 0, 60))];
        }
        throw new \RuntimeException('Loại phiếu in không hợp lệ');
    }

    public function csv(array $head, array $rows): string
    {
        $esc = fn ($v) => '"' . str_replace('"', '""', (string) $v) . '"';
        $out = "\xEF\xBB\xBF" . implode(',', array_map($esc, $head)) . "\r\n";
        foreach ($rows as $r) $out .= implode(',', array_map($esc, $r)) . "\r\n";
        return $out;
    }

    public function export(int $periodId, string $type): array
    {
        $p = $this->period($periodId); $slug = strtolower(preg_replace('/[^A-Za-z0-9]+/', '-', $p['code'] . '-' . $type)) . '-' . date('Ymd') . '.csv';
        if ($type === 'schedule') {
            $rows = array_map(fn ($s) => [$s['grade'], $s['weekday'], date('d/m/Y', strtotime($s['date'])), $s['start'], $s['end'], $s['subject'], $s['format'], $s['duration'], $s['rooms'], $s['candidates'], $s['note']], $this->schedules($periodId));
            return [$slug, $this->csv(['Khối', 'Thứ', 'Ngày thi', 'Giờ bắt đầu', 'Giờ kết thúc', 'Môn', 'Hình thức', 'Thời lượng (phút)', 'Số phòng', 'Số thí sinh', 'Ghi chú'], $rows)];
        }
        if ($type === 'candidates') {
            $c = $this->candidates($periodId, [], 1, 200); $rows = [];
            for ($pg = 1; $pg <= (int) ceil($c['total'] / 200); $pg++) foreach ($this->candidates($periodId, [], $pg, 200)['items'] as $i) $rows[] = [$i['sbd'], $i['full_name'], $i['student_code'], date('d/m/Y', strtotime($i['birth_date'])), $i['gender'], $i['class_name'], $i['room_code'], $i['seat_no']];
            return [$slug, $this->csv(['SBD', 'Họ và tên', 'Mã học sinh', 'Ngày sinh', 'Giới tính', 'Lớp', 'Phòng thi', 'Số ghế'], $rows)];
        }
        if ($type === 'duty') {
            $rows = $this->rows('SELECT t.code, t.full_name, s.exam_date, s.start_time, s.duration_minutes, s.grade, sb.name AS subject, r.code AS room, x.duty FROM sm_ex_supervisors x JOIN sm_exam_schedules s ON s.id = x.schedule_id JOIN sm_teachers t ON t.id = x.teacher_id JOIN sm_subjects sb ON sb.id = s.subject_id JOIN sm_ex_rooms r ON r.id = x.room_id WHERE s.exam_period_id = ? ORDER BY s.exam_date, s.start_time, s.grade, r.code, x.duty', [$periodId]);
            return [$slug, $this->csv(['Mã GV', 'Giáo viên', 'Ngày', 'Giờ', 'Thời lượng', 'Khối', 'Môn', 'Phòng', 'Nhiệm vụ'], array_map(fn ($r) => [$r['code'], $r['full_name'], date('d/m/Y', strtotime($r['exam_date'])), substr($r['start_time'], 0, 5), $r['duration_minutes'], $r['grade'], $r['subject'], $r['room'], $r['duty'] === 'chief' ? 'Giám thị 1' : 'Giám thị 2'], $rows))];
        }
        if ($type === 'rooms') {
            return [$slug, $this->csv(['Phòng', 'Tên phòng', 'Khối', 'Số thí sinh', 'Sức chứa', 'SBD đầu', 'SBD cuối', 'Các lớp'], array_map(fn ($r) => [$r['code'], $r['name'], $r['grade'], $r['count'], $r['capacity'], $r['sbd_from'], $r['sbd_to'], implode('; ', array_map(fn ($c) => $c['name'] . ' (' . $c['n'] . ')', $r['classes']))], $this->roomBoard($periodId)))];
        }
        throw new \RuntimeException('Loại tệp xuất không hợp lệ');
    }
}
