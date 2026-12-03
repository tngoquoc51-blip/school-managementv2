<?php

namespace Modules\StudentExams\Support;

use Illuminate\Support\Facades\DB;
use RuntimeException;

/**
 * Dữ liệu lịch thi cho từng học sinh — đọc từ các bảng thật do Giáo vụ lập (sm_exam_*, sm_ex_*).
 * Mọi truy vấn đều lọc theo student_id của chính học sinh; học sinh không thể xem dữ liệu của bạn khác.
 * Học sinh chỉ thấy kỳ thi đã CÔNG BỐ (published) hoặc đã KẾT THÚC (closed), không thấy bản nháp.
 */
class StudentExamRepo
{
    private const WD = [1 => 'Thứ Hai', 2 => 'Thứ Ba', 3 => 'Thứ Tư', 4 => 'Thứ Năm', 5 => 'Thứ Sáu', 6 => 'Thứ Bảy', 7 => 'Chủ Nhật'];
    private const VISIBLE = ['published', 'closed'];
    public const MAX_TASKS = 30;

    // ---------- tiện ích ----------
    private function rows(string $sql, array $b = []): array
    {
        return array_map(fn ($o) => (array) $o, DB::select($sql, $b));
    }

    private function row(string $sql, array $b = []): ?array
    {
        $r = $this->rows($sql, $b);
        return $r[0] ?? null;
    }

    private function val(string $sql, array $b = [], $def = null)
    {
        $r = $this->row($sql, $b);
        return $r ? array_values($r)[0] : $def;
    }

    private function exec(string $sql, array $b = []): int
    {
        return DB::affectingStatement($sql, $b);
    }

    public static function now(): string
    {
        return date('Y-m-d H:i:s');
    }

    private function hhmm(?string $t): string
    {
        return $t ? substr($t, 0, 5) : '';
    }

    private function addMinutes(string $date, string $time, int $min): string
    {
        return date('Y-m-d H:i:s', strtotime($date . ' ' . $time) + $min * 60);
    }

    private function kind(string $code): string
    {
        $c = strtoupper($code);
        return str_starts_with($c, 'CK') ? 'ck' : (str_starts_with($c, 'GK') ? 'gk' : 'kt');
    }

    public function schoolName(): string
    {
        try {
            $v = $this->val("SELECT setting_value FROM sm_system_settings WHERE setting_key IN ('school_name','school_title') AND setting_value <> '' ORDER BY id LIMIT 1", [], '');
        } catch (\Throwable $e) {
            $v = '';
        }
        return $v !== '' ? mb_strtoupper((string) $v) : 'TRƯỜNG THPT NGÔ SỸ LIÊN';
    }

    // ---------- hồ sơ & năm học ----------
    /** Các năm học mà học sinh có học (kèm lớp, khối, GVCN), mới nhất trước. */
    public function enrollments(int $sid): array
    {
        return $this->rows(
            "SELECT e.school_year_id AS year_id, y.label AS year_label, y.is_current, c.id AS class_id, c.name AS class_name, c.grade,
                    t.full_name AS homeroom
               FROM sm_enrollments e
               JOIN sm_school_years y ON y.id = e.school_year_id
               JOIN sm_classes c ON c.id = e.class_id
          LEFT JOIN sm_teachers t ON t.id = c.homeroom_teacher_id
              WHERE e.student_id = ?
           ORDER BY y.start_date DESC, y.id DESC",
            [$sid]
        );
    }

    public function me(int $sid): array
    {
        $s = $this->row('SELECT id, code, full_name, gender, birth_date FROM sm_students WHERE id = ?', [$sid]);
        if (! $s) throw new RuntimeException('Không tìm thấy hồ sơ học sinh');
        $en = $this->enrollments($sid);
        return ['student' => $s, 'enrollments' => $en, 'current' => $this->pickYear($en, null), 'school_name' => $this->schoolName()];
    }

    private function pickYear(array $en, ?int $yearId): ?array
    {
        if (! $en) return null;
        if ($yearId) foreach ($en as $e) if ((int) $e['year_id'] === $yearId) return $e;
        foreach ($en as $e) if ((int) $e['is_current'] === 1) return $e;
        return $en[0];
    }

    // ---------- kỳ thi & buổi thi ----------
    /** Danh sách kỳ thi của một năm học đối với học sinh (đã gắn SBD, phòng, tiến độ). */
    public function periods(int $sid, array $enroll): array
    {
        $yid = (int) $enroll['year_id'];
        $ps = $this->rows(
            "SELECT id, code, name, semester, start_date, end_date, status, published_at, note FROM sm_exam_periods
              WHERE school_year_id = ? AND status IN ('published','closed') ORDER BY start_date DESC, id DESC",
            [$yid]
        );
        $out = [];
        foreach ($ps as $p) {
            $items = $this->items($sid, (int) $p['id'], (int) $enroll['grade']);
            $cand = $this->candidate($sid, (int) $p['id']);
            $done = count(array_filter($items, fn ($i) => $i['status'] === 'done'));
            $next = null;
            foreach ($items as $i) if (in_array($i['status'], ['ongoing', 'today', 'upcoming'], true)) { $next = $i; break; }
            $out[] = $p + [
                'kind' => $this->kind($p['code']), 'year_id' => $yid, 'year_label' => $enroll['year_label'],
                'class_name' => $enroll['class_name'], 'grade' => (int) $enroll['grade'],
                'sbd' => $cand['sbd'] ?? null, 'room' => $cand['room'] ?? null,
                'total' => count($items), 'done' => $done, 'next' => $next,
                'prepared' => count(array_filter($items, fn ($i) => $i['prepared'])),
            ];
        }
        return $out;
    }

    public function candidate(int $sid, int $pid): ?array
    {
        $c = $this->row(
            'SELECT c.sbd, c.seat_no, c.class_id, r.id AS room_id, r.code AS room_code, r.name AS room_name, r.building
               FROM sm_ex_candidates c LEFT JOIN sm_ex_rooms r ON r.id = c.room_id
              WHERE c.period_id = ? AND c.student_id = ?',
            [$pid, $sid]
        );
        if (! $c) return null;
        return ['sbd' => $c['sbd'], 'seat_no' => $c['seat_no'] ? (int) $c['seat_no'] : null,
            'room' => $c['room_id'] ? ['id' => (int) $c['room_id'], 'code' => $c['room_code'], 'name' => $c['room_name'], 'building' => $c['building']] : null];
    }

    /** Các buổi thi của khối học sinh trong kỳ, kèm trạng thái theo giờ hiện tại và ghi chú cá nhân. */
    public function items(int $sid, int $pid, int $grade): array
    {
        $rs = $this->rows(
            'SELECT s.id, s.subject_id, sub.name AS subject, s.exam_date, s.start_time, s.duration_minutes, s.exam_format, s.note,
                    f.remind, f.prepared, f.note AS my_note
               FROM sm_exam_schedules s
               JOIN sm_subjects sub ON sub.id = s.subject_id
          LEFT JOIN sm_hs_exam_prefs f ON f.schedule_id = s.id AND f.student_id = ?
              WHERE s.exam_period_id = ? AND s.grade = ?
           ORDER BY s.exam_date, s.start_time, s.id',
            [$sid, $pid, $grade]
        );
        $cand = $this->candidate($sid, $pid);
        $now = self::now();
        $today = substr($now, 0, 10);
        $out = [];
        foreach ($rs as $r) {
            $start = $r['exam_date'] . ' ' . $r['start_time'];
            $end = $this->addMinutes($r['exam_date'], $r['start_time'], (int) $r['duration_minutes']);
            $status = $now > $end ? 'done' : ($now >= $start ? 'ongoing' : ($r['exam_date'] === $today ? 'today' : 'upcoming'));
            $daysLeft = (int) round((strtotime($r['exam_date']) - strtotime($today)) / 86400);
            $out[] = [
                'id' => (int) $r['id'], 'subject' => $r['subject'], 'date' => $r['exam_date'],
                'weekday' => self::WD[(int) date('N', strtotime($r['exam_date']))],
                'start' => $this->hhmm($r['start_time']), 'end' => substr($end, 11, 5),
                'duration' => (int) $r['duration_minutes'], 'format' => $r['exam_format'], 'note' => $r['note'],
                'status' => $status, 'days_left' => $daysLeft,
                'minutes_to_start' => (int) round((strtotime($start) - strtotime($now)) / 60),
                'room' => $cand['room'] ?? null, 'sbd' => $cand['sbd'] ?? null,
                'remind' => (bool) $r['remind'], 'prepared' => (bool) $r['prepared'], 'my_note' => $r['my_note'],
            ];
        }
        return $out;
    }

    /** Màn hình tổng quan của học sinh theo năm học. */
    public function overview(int $sid, ?int $yearId): array
    {
        $en = $this->enrollments($sid);
        $cur = $this->pickYear($en, $yearId);
        $base = ['student' => $this->row('SELECT id, code, full_name FROM sm_students WHERE id = ?', [$sid]), 'now' => self::now(), 'today' => date('Y-m-d'),
            'enrollments' => $en, 'school_name' => $this->schoolName()];
        if (! $cur) {
            return $base + ['year' => null, 'periods' => [], 'items' => [], 'upcoming' => [], 'next' => null, 'today_items' => [], 'alerts' => [], 'stats' => $this->emptyStats(), 'subjects' => []];
        }
        $periods = $this->periods($sid, $cur);
        $all = [];
        foreach ($periods as $p) {
            foreach ($this->items($sid, (int) $p['id'], (int) $cur['grade']) as $i) {
                $all[] = $i + ['period_id' => (int) $p['id'], 'period_name' => $p['name'], 'period_code' => $p['code'], 'kind' => $p['kind'], 'semester' => (int) $p['semester']];
            }
        }
        usort($all, fn ($a, $b) => [$a['date'], $a['start']] <=> [$b['date'], $b['start']]);
        $up = array_values(array_filter($all, fn ($i) => in_array($i['status'], ['ongoing', 'today', 'upcoming'], true)));
        $todayItems = array_values(array_filter($all, fn ($i) => $i['date'] === date('Y-m-d')));
        $subj = [];
        foreach ($all as $i) {
            $k = $i['subject'];
            $subj[$k] = $subj[$k] ?? ['subject' => $k, 'total' => 0, 'done' => 0, 'prepared' => 0, 'next_date' => null];
            $subj[$k]['total']++;
            if ($i['status'] === 'done') $subj[$k]['done']++;
            if ($i['prepared']) $subj[$k]['prepared']++;
            if ($i['status'] !== 'done' && ! $subj[$k]['next_date']) $subj[$k]['next_date'] = $i['date'];
        }
        $prepared = count(array_filter($up, fn ($i) => $i['prepared']));
        return $base + [
            'year' => $cur, 'periods' => $periods, 'items' => $all, 'upcoming' => array_slice($up, 0, 12), 'next' => $up[0] ?? null, 'today_items' => $todayItems,
            'alerts' => $this->alerts($up, $periods),
            'stats' => ['periods' => count($periods), 'total' => count($all), 'done' => count($all) - count($up), 'upcoming' => count($up),
                'today' => count(array_filter($up, fn ($i) => $i['date'] === date('Y-m-d'))), 'prepared' => $prepared,
                'ready_pct' => $up ? (int) round($prepared * 100 / count($up)) : 100],
            'subjects' => array_values($subj),
        ];
    }

    private function emptyStats(): array
    {
        return ['periods' => 0, 'total' => 0, 'done' => 0, 'upcoming' => 0, 'today' => 0, 'prepared' => 0, 'ready_pct' => 0];
    }

    /** Cảnh báo/nhắc việc tính từ dữ liệu thật (không có dữ liệu mẫu). */
    private function alerts(array $up, array $periods): array
    {
        $al = [];
        foreach ($up as $i) {
            if ($i['status'] === 'ongoing') {
                $al[] = ['level' => 'danger', 'title' => 'Đang diễn ra: ' . $i['subject'], 'text' => 'Buổi thi ' . $i['start'] . '–' . $i['end'] . ($i['room'] ? ' tại phòng ' . $i['room']['code'] : '') . '.', 'schedule_id' => $i['id']];
            } elseif ($i['status'] === 'today') {
                $al[] = ['level' => 'danger', 'title' => 'Hôm nay thi ' . $i['subject'], 'text' => 'Có mặt trước ' . date('H:i', strtotime($i['start']) - 900) . ($i['room'] ? ', phòng ' . $i['room']['code'] : '') . ($i['sbd'] ? ', SBD ' . $i['sbd'] : '') . '.', 'schedule_id' => $i['id']];
            } elseif ($i['remind'] && $i['days_left'] <= 1) {
                $al[] = ['level' => 'warn', 'title' => 'Nhắc thi: ' . $i['subject'] . ($i['days_left'] === 1 ? ' — ngày mai' : ''), 'text' => $i['weekday'] . ' ' . date('d/m', strtotime($i['date'])) . ', ' . $i['start'] . '–' . $i['end'] . ($i['room'] ? ', phòng ' . $i['room']['code'] : '') . '.', 'schedule_id' => $i['id']];
            } elseif ($i['days_left'] <= 2 && ! $i['prepared']) {
                $al[] = ['level' => 'warn', 'title' => $i['subject'] . ' — còn ' . $i['days_left'] . ' ngày', 'text' => 'Bạn chưa đánh dấu "đã ôn xong" cho môn này.', 'schedule_id' => $i['id']];
            }
        }
        foreach ($periods as $p) {
            $hasUp = $p['next'] !== null;
            if ($p['status'] === 'published' && $hasUp) {
                if (! $p['sbd']) {
                    if ($p['next']['days_left'] <= 7) $al[] = ['level' => 'warn', 'title' => 'Chưa có SBD / phòng thi — ' . $p['name'], 'text' => 'Nhà trường chưa xếp phòng cho bạn. Liên hệ giáo vụ hoặc GVCN nếu sắp đến ngày thi.', 'schedule_id' => null];
                } else {
                    $al[] = ['level' => 'info', 'title' => $p['name'], 'text' => 'Số báo danh của bạn: ' . $p['sbd'] . ($p['room'] ? ' · phòng ' . $p['room']['code'] . ' (' . ($p['room']['building'] ?: $p['room']['name']) . ')' : ''), 'schedule_id' => null];
                }
            }
        }
        usort($al, fn ($a, $b) => ['danger' => 0, 'warn' => 1, 'info' => 2][$a['level']] <=> ['danger' => 0, 'warn' => 1, 'info' => 2][$b['level']]);
        return array_slice($al, 0, 8);
    }

    /** Chi tiết một kỳ thi: buổi thi, SBD/phòng, danh sách việc cần chuẩn bị. */
    public function period(int $sid, int $pid): array
    {
        [$p, $enroll] = $this->ownPeriod($sid, $pid);
        $items = $this->items($sid, $pid, (int) $enroll['grade']);
        return [
            'period' => $p + ['kind' => $this->kind($p['code']), 'year_label' => $enroll['year_label'], 'class_name' => $enroll['class_name'], 'grade' => (int) $enroll['grade']],
            'candidate' => $this->candidate($sid, $pid), 'items' => $items, 'tasks' => $this->tasks($sid, $pid), 'now' => self::now(),
        ];
    }

    /** Kỳ thi phải thuộc năm học mà học sinh có học và đã công bố. */
    private function ownPeriod(int $sid, int $pid): array
    {
        $p = $this->row("SELECT id, school_year_id, code, name, semester, start_date, end_date, status, note FROM sm_exam_periods WHERE id = ? AND status IN ('published','closed')", [$pid]);
        if (! $p) throw new RuntimeException('Kỳ thi không tồn tại hoặc chưa được công bố');
        foreach ($this->enrollments($sid) as $e) if ((int) $e['year_id'] === (int) $p['school_year_id']) return [$p, $e];
        throw new RuntimeException('Kỳ thi này không thuộc năm học của bạn');
    }

    /** Giấy báo dự thi (dùng để in / lưu PDF). */
    public function ticket(int $sid, int $pid): array
    {
        $d = $this->period($sid, $pid);
        if (! $d['candidate']) throw new RuntimeException('Bạn chưa được xếp số báo danh và phòng thi cho kỳ này. Vui lòng liên hệ giáo vụ.');
        $stu = $this->row('SELECT code, full_name, gender, birth_date FROM sm_students WHERE id = ?', [$sid]);
        return $d + ['student' => $stu, 'school_name' => $this->schoolName()];
    }

    // ---------- ghi chú / nhắc / đã ôn ----------
    public function savePref(int $sid, int $scheduleId, array $in): array
    {
        $s = $this->row('SELECT s.id, s.grade, s.exam_period_id, p.school_year_id, p.status FROM sm_exam_schedules s JOIN sm_exam_periods p ON p.id = s.exam_period_id WHERE s.id = ?', [$scheduleId]);
        if (! $s || ! in_array($s['status'], self::VISIBLE, true)) throw new RuntimeException('Buổi thi không tồn tại');
        $ok = false;
        foreach ($this->enrollments($sid) as $e) if ((int) $e['year_id'] === (int) $s['school_year_id'] && (int) $e['grade'] === (int) $s['grade']) $ok = true;
        if (! $ok) throw new RuntimeException('Buổi thi này không thuộc khối của bạn');

        $cur = $this->row('SELECT remind, prepared, note FROM sm_hs_exam_prefs WHERE student_id = ? AND schedule_id = ?', [$sid, $scheduleId]) ?? ['remind' => 0, 'prepared' => 0, 'note' => null];
        $remind = array_key_exists('remind', $in) ? (int) (bool) $in['remind'] : (int) $cur['remind'];
        $prepared = array_key_exists('prepared', $in) ? (int) (bool) $in['prepared'] : (int) $cur['prepared'];
        $note = array_key_exists('note', $in) ? trim((string) $in['note']) : $cur['note'];
        if ($note !== null && mb_strlen($note) > 500) throw new RuntimeException('Ghi chú tối đa 500 ký tự');
        if ($note === '') $note = null;
        $this->exec(
            'INSERT INTO sm_hs_exam_prefs (student_id, schedule_id, remind, prepared, note) VALUES (?,?,?,?,?)
             ON DUPLICATE KEY UPDATE remind = VALUES(remind), prepared = VALUES(prepared), note = VALUES(note)',
            [$sid, $scheduleId, $remind, $prepared, $note]
        );
        return ['schedule_id' => $scheduleId, 'remind' => (bool) $remind, 'prepared' => (bool) $prepared, 'note' => $note];
    }

    // ---------- việc cần chuẩn bị ----------
    public function tasks(int $sid, int $pid): array
    {
        return array_map(fn ($t) => ['id' => (int) $t['id'], 'title' => $t['title'], 'done' => (bool) $t['done']],
            $this->rows('SELECT id, title, done FROM sm_hs_exam_tasks WHERE student_id = ? AND period_id = ? ORDER BY done, id', [$sid, $pid]));
    }

    public function addTask(int $sid, int $pid, string $title): int
    {
        $this->ownPeriod($sid, $pid);
        $title = trim($title);
        if ($title === '') throw new RuntimeException('Hãy nhập nội dung việc cần chuẩn bị');
        if (mb_strlen($title) > 160) throw new RuntimeException('Nội dung tối đa 160 ký tự');
        if ((int) $this->val('SELECT COUNT(*) FROM sm_hs_exam_tasks WHERE student_id = ? AND period_id = ?', [$sid, $pid], 0) >= self::MAX_TASKS) {
            throw new RuntimeException('Mỗi kỳ thi chỉ lưu tối đa ' . self::MAX_TASKS . ' việc cần chuẩn bị');
        }
        if ($this->val('SELECT id FROM sm_hs_exam_tasks WHERE student_id = ? AND period_id = ? AND title = ?', [$sid, $pid, $title])) {
            throw new RuntimeException('Việc này đã có trong danh sách');
        }
        $this->exec('INSERT INTO sm_hs_exam_tasks (student_id, period_id, title) VALUES (?,?,?)', [$sid, $pid, $title]);
        return (int) DB::getPdo()->lastInsertId();
    }

    public function setTask(int $sid, int $tid, array $in): void
    {
        $t = $this->row('SELECT id, title, done FROM sm_hs_exam_tasks WHERE id = ? AND student_id = ?', [$tid, $sid]);
        if (! $t) throw new RuntimeException('Không tìm thấy việc cần chuẩn bị');
        $done = array_key_exists('done', $in) ? (int) (bool) $in['done'] : (int) $t['done'];
        $title = array_key_exists('title', $in) ? trim((string) $in['title']) : $t['title'];
        if ($title === '' || mb_strlen($title) > 160) throw new RuntimeException('Nội dung không hợp lệ (1–160 ký tự)');
        $this->exec('UPDATE sm_hs_exam_tasks SET done = ?, title = ? WHERE id = ? AND student_id = ?', [$done, $title, $tid, $sid]);
    }

    public function deleteTask(int $sid, int $tid): void
    {
        if (! $this->exec('DELETE FROM sm_hs_exam_tasks WHERE id = ? AND student_id = ?', [$tid, $sid])) throw new RuntimeException('Không tìm thấy việc cần chuẩn bị');
    }
}
