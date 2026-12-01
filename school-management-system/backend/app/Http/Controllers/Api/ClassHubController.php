<?php

namespace App\Http\Controllers\Api;

use Carbon\Carbon;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;

/**
 * GIÁO VỤ – QUẢN LÝ LỚP (/academic/classes). Prefix gv/cls  →  /api/gv/cls/...
 * Dùng lại bảng có sẵn: sm_classes, sm_students, sm_enrollments, sm_teachers, sm_class_officers, sm_class_groups(+_members),
 * sm_class_subjects, sm_grades, sm_conduct, sm_ca_records, sm_disc_records. Bảng mới: cl_class_info, cl_history, cl_notes, cl_settings.
 *
 * Quy ước: một học sinh thuộc đúng MỘT lớp trong một năm học (sm_enrollments); chuyển lớp cập nhật cả sm_enrollments lẫn
 * sm_students.class_id trong một giao dịch và ghi cl_history. Chỉ sửa được dữ liệu của năm học hiện tại.
 * Học lực suy ra từ điểm trung bình môn (sm_grades.tbm): Giỏi ≥ 8,0 · Khá ≥ 6,5 · Trung bình ≥ 5,0 · Yếu < 5,0.
 */
class ClassHubController extends LessonAttendanceStaffController
{
    private const TZ = 'Asia/Ho_Chi_Minh';
    private const ADMIN = ['academic', 'principal', 'vice_principal', 'super_admin'];
    // Mã chức vụ khớp bảng gốc sm_class_officers của hệ thống trường (monitor|deputy_study|deputy_labor|deputy_culture|secretary|treasurer)
    private const ROLES = ['monitor' => 'Lớp trưởng', 'deputy_study' => 'Lớp phó học tập', 'deputy_labor' => 'Lớp phó lao động', 'deputy_culture' => 'Lớp phó văn thể',
        'secretary' => 'Bí thư chi đoàn', 'treasurer' => 'Thủ quỹ'];
    private const SHIFTS = ['morning' => 'Buổi sáng', 'afternoon' => 'Buổi chiều', 'full' => 'Cả ngày'];
    private const KINDS = ['general' => 'Chung', 'praise' => 'Khen ngợi', 'warning' => 'Nhắc nhở', 'meeting' => 'Họp lớp', 'parent' => 'Phụ huynh'];
    private const ABSENT = "('present','late')"; // trạng thái KHÔNG tính là vắng

    /* ---------- tiện ích ---------- */
    private function utc(): string { return now()->format('Y-m-d H:i:s'); }
    private function iso($s): ?string { return $s ? str_replace(' ', 'T', substr((string) $s, 0, 19)) . 'Z' : null; }
    private function sel(string $sql, array $p = []): array { try { return DB::select($sql, $p); } catch (\Throwable $e) { return []; } }
    private function one(string $sql, array $p = []) { try { return DB::selectOne($sql, $p); } catch (\Throwable $e) { return null; } }
    private function like(string $q): string { return '%' . str_replace(['\\', '%', '_'], ['\\\\', '\\%', '\\_'], trim($q)) . '%'; }
    private function ph(array $a): string { return implode(',', array_fill(0, count($a), '?')); }
    /** true = chỉ vai trò Giáo vụ/BGH mới dùng được; false = mọi tài khoản đã đăng nhập cổng nhân sự (cổng Giáo vụ đã được bảo vệ bằng StaffToken). */
    private const STRICT = false;
    private function who(Request $r): array
    {
        $st = $this->staff($r); $role = (string) ($st->role ?? '');
        $ok = in_array($role, self::ADMIN, true);
        if (!$ok) { // dò thêm các cột mô tả chức vụ (tên cột khác nhau tùy bảng nhân sự)
            foreach (['role', 'position', 'title', 'department', 'user_type', 'type', 'job_title'] as $col) {
                if (isset($st->$col) && is_string($st->$col) && preg_match('/academic|registrar|giao[_ ]?vu|giáo vụ|principal|admin|hiệu|bgh/iu', $st->$col)) { $ok = true; break; }
            }
        }
        abort_unless($ok || !self::STRICT, 403, 'Chỉ Giáo vụ / Ban giám hiệu mới dùng được chức năng Quản lý lớp. (vai trò hiện tại: ' . ($role !== '' ? $role : 'trống') . ')');
        return [$st, mb_substr((string) ($st->full_name ?? $st->name ?? $st->username ?? 'Giáo vụ'), 0, 80), $role];
    }
    private function setting(string $k, string $d): string { $x = $this->one('SELECT v FROM cl_settings WHERE k = ?', [$k]); return $x ? (string) $x->v : $d; }
    private function years(): array { return $this->sel('SELECT id, label, is_current FROM sm_school_years ORDER BY start_date DESC, id DESC'); }
    private function curYear(): int { $y = $this->one('SELECT id FROM sm_school_years WHERE is_current = 1 ORDER BY id DESC LIMIT 1') ?: $this->one('SELECT id FROM sm_school_years ORDER BY id DESC LIMIT 1'); return $y ? (int) $y->id : 0; }
    private function yearOf(Request $r): int
    {
        $y = (int) $r->input('year_id', 0); if ($y > 0 && $this->one('SELECT id FROM sm_school_years WHERE id = ?', [$y])) return $y; return $this->curYear();
    }
    private function needCurrent(int $yid): void { abort_if($yid !== $this->curYear(), 409, 'Chỉ chỉnh sửa được dữ liệu của năm học hiện tại.'); }
    private function log(string $kind, string $summary, string $actor, array $x = []): void
    {
        DB::table('cl_history')->insert(['class_id' => $x['class'] ?? null, 'student_id' => $x['student'] ?? null, 'kind' => $kind, 'from_class_id' => $x['from'] ?? null, 'to_class_id' => $x['to'] ?? null,
            'from_teacher_id' => $x['ft'] ?? null, 'to_teacher_id' => $x['tt'] ?? null, 'summary' => mb_substr($summary, 0, 300), 'reason' => isset($x['reason']) && $x['reason'] !== '' ? mb_substr((string) $x['reason'], 0, 300) : null, 'actor' => $actor, 'created_at' => $this->utc()]);
    }
    private function klass(int $id, bool $lock = false): object
    {
        $c = $this->one('SELECT * FROM sm_classes WHERE id = ?' . ($lock ? ' FOR UPDATE' : ''), [$id]); abort_if(!$c, 404, 'Không tìm thấy lớp.'); return $c;
    }
    private function hl($avg): ?string { if ($avg === null) return null; return $avg >= 8 ? 'gioi' : ($avg >= 6.5 ? 'kha' : ($avg >= 5 ? 'tb' : 'yeu')); }

    /* ---------- thống kê theo lớp (một lần truy vấn nhóm, không N+1) ---------- */
    private function stats(int $yid): array
    {
        $S = [];
        foreach ($this->sel("SELECT e.class_id, COUNT(*) n, SUM(LOWER(TRIM(s.gender)) IN ('m','male','nam','1')) male, SUM(LOWER(TRIM(s.gender)) IN ('f','female','nữ','nu','0','2')) female FROM sm_enrollments e JOIN sm_students s ON s.id = e.student_id
            WHERE e.school_year_id = ? AND s.status = 'active' GROUP BY e.class_id", [$yid]) as $r) $S[(int) $r->class_id] = ['n' => (int) $r->n, 'male' => (int) $r->male, 'female' => (int) $r->female];
        foreach ($this->sel("SELECT x.class_id, COUNT(*) n_avg, ROUND(AVG(x.a), 2) avg, SUM(x.a >= 8) gioi, SUM(x.a >= 6.5 AND x.a < 8) kha, SUM(x.a >= 5 AND x.a < 6.5) tb, SUM(x.a < 5) yeu FROM
              (SELECT e.class_id, AVG(g.tbm) a FROM sm_enrollments e JOIN sm_students s ON s.id = e.student_id AND s.status = 'active' JOIN sm_grades g ON g.student_id = e.student_id AND g.school_year_id = e.school_year_id AND g.tbm IS NOT NULL
               WHERE e.school_year_id = ? GROUP BY e.class_id, e.student_id) x GROUP BY x.class_id", [$yid]) as $r)
            $S[(int) $r->class_id] = ($S[(int) $r->class_id] ?? ['n' => 0, 'male' => 0, 'female' => 0]) + ['n_avg' => (int) $r->n_avg, 'avg' => $r->avg !== null ? (float) $r->avg : null, 'gioi' => (int) $r->gioi, 'kha' => (int) $r->kha, 'tb' => (int) $r->tb, 'yeu' => (int) $r->yeu];
        foreach ($this->sel("SELECT e.class_id, COUNT(*) total, SUM(a.status NOT IN " . self::ABSENT . ") absent FROM sm_ca_records a JOIN sm_enrollments e ON e.student_id = a.student_id AND e.school_year_id = a.school_year_id
            WHERE a.school_year_id = ? GROUP BY e.class_id", [$yid]) as $r) $S[(int) $r->class_id] = ($S[(int) $r->class_id] ?? ['n' => 0, 'male' => 0, 'female' => 0]) + ['att_total' => (int) $r->total, 'att_absent' => (int) $r->absent];
        foreach ($this->sel('SELECT class_id, COUNT(*) n FROM sm_class_officers WHERE school_year_id = ? GROUP BY class_id', [$yid]) as $r) $S[(int) $r->class_id]['officers'] = (int) $r->n;
        foreach ($this->sel('SELECT class_id, COUNT(*) n FROM sm_class_groups WHERE school_year_id = ? GROUP BY class_id', [$yid]) as $r) $S[(int) $r->class_id]['groups'] = (int) $r->n;
        foreach ($this->sel('SELECT class_id, COUNT(*) n FROM sm_disc_records WHERE school_year_id = ? GROUP BY class_id', [$yid]) as $r) $S[(int) $r->class_id]['disc'] = (int) $r->n;
        return $S;
    }
    private function shape(object $c, array $S): array
    {
        $s = $S[(int) $c->id] ?? []; $n = $s['n'] ?? 0; $na = $s['n_avg'] ?? 0; $at = $s['att_total'] ?? 0;
        $att = $at > 0 ? round(100 * (1 - ($s['att_absent'] ?? 0) / $at), 1) : null; $cap = (int) $c->capacity; $min = (int) $this->setting('min_size', '30'); $aw = (float) $this->setting('avg_warn', '6.5'); $tw = (float) $this->setting('att_warn', '95');
        $flags = [];
        if (!$c->homeroom_teacher_id) $flags[] = 'no_teacher';
        if ($n === 0) $flags[] = 'empty'; elseif ($n > $cap) $flags[] = 'over'; elseif ($n < $min) $flags[] = 'under';
        if (($s['avg'] ?? null) !== null && $s['avg'] < $aw) $flags[] = 'low_avg';
        if ($att !== null && $att < $tw) $flags[] = 'low_att';
        if ($n > 0 && empty($s['officers'])) $flags[] = 'no_officers';
        if ($n > 0 && empty($s['groups'])) $flags[] = 'no_groups';
        return ['id' => (int) $c->id, 'name' => $c->name, 'grade' => (int) $c->grade, 'room' => $c->room, 'capacity' => $cap, 'status' => $c->status, 'school_year_id' => (int) $c->school_year_id,
            'teacher_id' => $c->homeroom_teacher_id ? (int) $c->homeroom_teacher_id : null, 'teacher_name' => $c->t_name ?? null, 'teacher_code' => $c->t_code ?? null, 'teacher_phone' => $c->t_phone ?? null,
            'shift' => $c->shift ?? 'morning', 'track' => $c->track ?? null, 'n' => $n, 'male' => $s['male'] ?? 0, 'female' => $s['female'] ?? 0, 'fill' => $cap > 0 ? round(100 * $n / $cap) : 0,
            'avg' => $s['avg'] ?? null, 'n_avg' => $na, 'gioi' => $s['gioi'] ?? 0, 'kha' => $s['kha'] ?? 0, 'tb' => $s['tb'] ?? 0, 'yeu' => $s['yeu'] ?? 0,
            'good_rate' => $na > 0 ? round(100 * (($s['gioi'] ?? 0) + ($s['kha'] ?? 0)) / $na) : null, 'att_rate' => $att, 'absent' => $s['att_absent'] ?? 0, 'officers' => $s['officers'] ?? 0, 'groups' => $s['groups'] ?? 0, 'disc' => $s['disc'] ?? 0, 'flags' => $flags];
    }
    private function classRows(int $yid, array $S): array
    {
        $rows = $this->sel("SELECT c.*, t.full_name t_name, t.code t_code, t.phone t_phone, i.shift, i.track FROM sm_classes c LEFT JOIN sm_teachers t ON t.id = c.homeroom_teacher_id
            LEFT JOIN cl_class_info i ON i.class_id = c.id WHERE c.school_year_id = ? ORDER BY c.grade, c.name", [$yid]);
        return array_map(fn ($c) => $this->shape($c, $S), $rows);
    }

    /* =================== ĐỌC =================== */
    public function meta(Request $r)
    {
        [, $name, $role] = $this->who($r); $yid = $this->yearOf($r); $cur = $this->curYear();
        $teachers = $this->sel("SELECT t.id, t.code, t.full_name name, t.position, t.phone, (SELECT c.name FROM sm_classes c WHERE c.homeroom_teacher_id = t.id AND c.school_year_id = ? LIMIT 1) class_name
            FROM sm_teachers t WHERE t.status IS NULL OR t.status NOT IN ('inactive','retired','left') ORDER BY t.full_name", [$yid]);
        return response()->json(['year_id' => $yid, 'current_year_id' => $cur, 'editable' => $yid === $cur, 'years' => $this->years(),
            'classes' => $this->sel('SELECT id, name, grade, capacity, status FROM sm_classes WHERE school_year_id = ? ORDER BY grade, name', [$yid]),
            'teachers' => $teachers, 'subjects' => $this->sel("SELECT id, code, name, color, periods_per_week FROM sm_subjects WHERE status IS NULL OR status <> 'inactive' ORDER BY sort_order, name"),
            'roles' => self::ROLES, 'shifts' => self::SHIFTS, 'kinds' => self::KINDS,
            'settings' => ['default_capacity' => (int) $this->setting('default_capacity', '45'), 'min_size' => (int) $this->setting('min_size', '30'), 'att_warn' => (float) $this->setting('att_warn', '95'), 'avg_warn' => (float) $this->setting('avg_warn', '6.5')],
            'me' => ['name' => $name, 'role' => $role]]);
    }

    public function overview(Request $r)
    {
        $this->who($r); $yid = $this->yearOf($r); $S = $this->stats($yid); $rows = $this->classRows($yid, $S);
        $active = array_values(array_filter($rows, fn ($c) => $c['status'] === 'active')); $stu = array_sum(array_column($active, 'n'));
        $avgSum = 0; $avgN = 0; $at = 0; $ab = 0; $good = 0; $nAvg = 0; $male = 0; $female = 0;
        foreach ($active as $c) { if ($c['avg'] !== null) { $avgSum += $c['avg'] * $c['n_avg']; $avgN += $c['n_avg']; } $male += $c['male']; $female += $c['female']; $good += $c['gioi'] + $c['kha']; $nAvg += $c['n_avg'];
            $s = $S[$c['id']] ?? []; $at += $s['att_total'] ?? 0; $ab += $s['att_absent'] ?? 0; }
        $teachersTotal = (int) ($this->one("SELECT COUNT(*) n FROM sm_teachers WHERE status IS NULL OR status NOT IN ('inactive','retired','left')")->n ?? 0);
        $pool = (int) ($this->one("SELECT COUNT(*) n FROM sm_students s WHERE s.status = 'active' AND NOT EXISTS (SELECT 1 FROM sm_enrollments e WHERE e.student_id = s.id AND e.school_year_id = ?)", [$yid])->n ?? 0);
        $noTeacher = array_values(array_filter($active, fn ($c) => in_array('no_teacher', $c['flags'], true)));
        $withTeacher = count($active) - count($noTeacher);
        $freeTeachers = (int) ($this->one("SELECT COUNT(*) n FROM sm_teachers t WHERE (t.status IS NULL OR t.status NOT IN ('inactive','retired','left')) AND NOT EXISTS (SELECT 1 FROM sm_classes c WHERE c.homeroom_teacher_id = t.id AND c.school_year_id = ?)", [$yid])->n ?? 0);
        $byGrade = [];
        foreach ([10, 11, 12] as $g) { $gr = array_values(array_filter($active, fn ($c) => $c['grade'] === $g)); $gn = array_sum(array_column($gr, 'n'));
            $ga = 0; $gc = 0; $gt = 0; $gb = 0; foreach ($gr as $c) { if ($c['avg'] !== null) { $ga += $c['avg'] * $c['n_avg']; $gc += $c['n_avg']; } $s = $S[$c['id']] ?? []; $gt += $s['att_total'] ?? 0; $gb += $s['att_absent'] ?? 0; }
            $byGrade[] = ['grade' => $g, 'classes' => count($gr), 'students' => $gn, 'capacity' => array_sum(array_column($gr, 'capacity')), 'avg' => $gc ? round($ga / $gc, 2) : null, 'att_rate' => $gt ? round(100 * (1 - $gb / $gt), 1) : null,
                'gioi' => array_sum(array_column($gr, 'gioi')), 'kha' => array_sum(array_column($gr, 'kha')), 'tb' => array_sum(array_column($gr, 'tb')), 'yeu' => array_sum(array_column($gr, 'yeu'))]; }
        $withAvg = array_values(array_filter($active, fn ($c) => $c['avg'] !== null)); usort($withAvg, fn ($a, $b) => $b['avg'] <=> $a['avg']);
        $alerts = [];
        $add = function (string $key, string $lvl, string $title, string $text, array $go = []) use (&$alerts) { $alerts[] = ['key' => $key, 'level' => $lvl, 'title' => $title, 'text' => $text] + $go; };
        $cnt = fn (string $f) => count(array_filter($active, fn ($c) => in_array($f, $c['flags'], true)));
        if ($cnt('no_teacher')) $add('no_teacher', 'danger', 'Lớp chưa có giáo viên chủ nhiệm', $cnt('no_teacher') . ' lớp chưa phân công GVCN' . ($freeTeachers ? " – còn $freeTeachers giáo viên chưa chủ nhiệm lớp nào." : '.'), ['tab' => 'gvcn']);
        if ($cnt('over')) $add('over', 'danger', 'Lớp vượt sĩ số tối đa', $cnt('over') . ' lớp có sĩ số lớn hơn quy định.', ['tab' => 'lop', 'filter' => ['state' => 'over']]);
        if ($pool) $add('pool', 'warn', 'Học sinh chưa xếp lớp', "$pool học sinh đang học nhưng chưa thuộc lớp nào trong năm học này.", ['tab' => 'chuyenlop']);
        if ($cnt('empty')) $add('empty', 'warn', 'Lớp chưa có học sinh', $cnt('empty') . ' lớp đang trống.', ['tab' => 'lop', 'filter' => ['state' => 'empty']]);
        if ($cnt('low_avg')) $add('low_avg', 'warn', 'Lớp có điểm trung bình thấp', $cnt('low_avg') . ' lớp dưới ' . $this->setting('avg_warn', '6.5') . ' điểm.', ['tab' => 'lop', 'filter' => ['state' => 'attention']]);
        if ($cnt('low_att')) $add('low_att', 'warn', 'Lớp chuyên cần thấp', $cnt('low_att') . ' lớp có tỷ lệ đi học dưới ' . $this->setting('att_warn', '95') . '%.', ['tab' => 'lop', 'filter' => ['state' => 'attention']]);
        if ($cnt('no_officers')) $add('no_officers', 'info', 'Lớp chưa lập ban cán sự', $cnt('no_officers') . ' lớp chưa có lớp trưởng / lớp phó.', ['tab' => 'lop']);
        if ($cnt('no_groups')) $add('no_groups', 'info', 'Lớp chưa chia tổ', $cnt('no_groups') . ' lớp chưa chia tổ học tập.', ['tab' => 'lop']);
        $watch = $this->sel("SELECT s.id, s.code, s.full_name name, c.name class_name, e.class_id, ROUND(g.a, 2) avg, IFNULL(ab.absent, 0) absent FROM sm_enrollments e JOIN sm_students s ON s.id = e.student_id AND s.status = 'active'
              JOIN sm_classes c ON c.id = e.class_id LEFT JOIN (SELECT student_id, AVG(tbm) a FROM sm_grades WHERE school_year_id = ? AND tbm IS NOT NULL GROUP BY student_id) g ON g.student_id = s.id
              LEFT JOIN (SELECT student_id, SUM(status NOT IN " . self::ABSENT . ") absent FROM sm_ca_records WHERE school_year_id = ? GROUP BY student_id) ab ON ab.student_id = s.id
              WHERE e.school_year_id = ? AND ((g.a IS NOT NULL AND g.a < 5) OR IFNULL(ab.absent, 0) >= 8) ORDER BY IFNULL(g.a, 10) ASC, ab.absent DESC LIMIT 10", [$yid, $yid, $yid, $yid]);
        $hist = $this->sel('SELECT h.id, h.kind, h.summary, h.actor, h.created_at, c.name class_name FROM cl_history h LEFT JOIN sm_classes c ON c.id = h.class_id ORDER BY h.id DESC LIMIT 8');
        foreach ($hist as $h) $h->created_at = $this->iso($h->created_at);
        return response()->json(['year_id' => $yid, 'kpi' => ['classes' => count($active), 'students' => $stu, 'male' => $male, 'female' => $female, 'teachers' => $teachersTotal, 'with_teacher' => $withTeacher, 'no_teacher' => count($noTeacher), 'free_teachers' => $freeTeachers,
            'empty' => $cnt('empty'), 'over' => $cnt('over'), 'pool' => $pool, 'avg' => $avgN ? round($avgSum / $avgN, 2) : null, 'good_rate' => $nAvg ? round(100 * $good / $nAvg) : null, 'att_rate' => $at ? round(100 * (1 - $ab / $at), 1) : null,
            'avg_size' => count($active) ? round($stu / max(1, count(array_filter($active, fn ($c) => $c['n'] > 0))), 1) : 0],
            'by_grade' => $byGrade, 'top' => array_slice($withAvg, 0, 5), 'bottom' => array_slice(array_reverse($withAvg), 0, 5), 'alerts' => $alerts, 'watch' => $watch, 'history' => $hist,
            'sizes' => array_map(fn ($c) => ['id' => $c['id'], 'name' => $c['name'], 'grade' => $c['grade'], 'n' => $c['n'], 'capacity' => $c['capacity']], $active)]);
    }

    public function index(Request $r)
    {
        $this->who($r); $yid = $this->yearOf($r); $rows = $this->classRows($yid, $this->stats($yid));
        $g = (int) $r->input('grade', 0); $q = mb_strtolower(trim((string) $r->input('q', ''))); $state = (string) $r->input('state', ''); $tid = (int) $r->input('teacher_id', 0);
        $rows = array_values(array_filter($rows, function ($c) use ($g, $q, $state, $tid) {
            if ($g && $c['grade'] !== $g) return false; if ($tid && $c['teacher_id'] !== $tid) return false;
            if ($q !== '' && !str_contains(mb_strtolower($c['name'] . ' ' . ($c['teacher_name'] ?? '') . ' ' . ($c['room'] ?? '')), $q)) return false;
            if ($state === 'no_teacher' || $state === 'empty' || $state === 'over' || $state === 'under') return in_array($state, $c['flags'], true);
            if ($state === 'attention') return (bool) array_intersect($c['flags'], ['low_avg', 'low_att', 'over', 'no_teacher']);
            if ($state === 'inactive') return $c['status'] !== 'active'; return true; }));
        $sort = (string) $r->input('sort', 'name');
        if ($sort === 'size') usort($rows, fn ($a, $b) => $b['n'] <=> $a['n']); elseif ($sort === 'avg') usort($rows, fn ($a, $b) => ($b['avg'] ?? -1) <=> ($a['avg'] ?? -1)); elseif ($sort === 'att') usort($rows, fn ($a, $b) => ($b['att_rate'] ?? -1) <=> ($a['att_rate'] ?? -1));
        return response()->json(['data' => $rows, 'total' => count($rows)]);
    }

    public function show(Request $r, $id)
    {
        $this->who($r); $id = (int) $id; $c = $this->one("SELECT c.*, t.full_name t_name, t.code t_code, t.phone t_phone, i.shift, i.track FROM sm_classes c LEFT JOIN sm_teachers t ON t.id = c.homeroom_teacher_id
            LEFT JOIN cl_class_info i ON i.class_id = c.id WHERE c.id = ?", [$id]); abort_if(!$c, 404, 'Không tìm thấy lớp.');
        $yid = (int) $c->school_year_id; $S = $this->stats($yid); $info = $this->one('SELECT * FROM cl_class_info WHERE class_id = ?', [$id]);
        $teacher = $c->homeroom_teacher_id ? $this->one('SELECT id, code, full_name name, gender, phone, email, position, degree FROM sm_teachers WHERE id = ?', [(int) $c->homeroom_teacher_id]) : null;
        $students = $this->sel("SELECT s.id, s.code, s.full_name name, s.gender, s.birth_date, s.status, ROUND(g.a, 2) avg, IFNULL(ab.absent, 0) absent, IFNULL(ab.total, 0) att_total, o.role officer, gm.number group_no
              FROM sm_enrollments e JOIN sm_students s ON s.id = e.student_id
              LEFT JOIN (SELECT student_id, AVG(tbm) a FROM sm_grades WHERE school_year_id = ? AND tbm IS NOT NULL GROUP BY student_id) g ON g.student_id = s.id
              LEFT JOIN (SELECT student_id, SUM(status NOT IN " . self::ABSENT . ") absent, COUNT(*) total FROM sm_ca_records WHERE school_year_id = ? GROUP BY student_id) ab ON ab.student_id = s.id
              LEFT JOIN sm_class_officers o ON o.student_id = s.id AND o.class_id = e.class_id AND o.school_year_id = e.school_year_id
              LEFT JOIN (SELECT m.student_id, gr.number FROM sm_class_group_members m JOIN sm_class_groups gr ON gr.id = m.group_id AND gr.class_id = ? AND gr.school_year_id = ?) gm ON gm.student_id = s.id
              WHERE e.class_id = ? AND e.school_year_id = ? ORDER BY SUBSTRING_INDEX(TRIM(s.full_name), ' ', -1), s.full_name", [$yid, $yid, $id, $yid, $id, $yid]);
        foreach ($students as $s) { $s->avg = $s->avg !== null ? (float) $s->avg : null; $s->absent = (int) $s->absent; $s->hl = $this->hl($s->avg); $s->att_rate = $s->att_total > 0 ? round(100 * (1 - $s->absent / $s->att_total), 1) : null; $s->group_no = $s->group_no !== null ? (int) $s->group_no : null; }
        $officers = $this->sel('SELECT o.role, o.student_id, s.full_name name FROM sm_class_officers o JOIN sm_students s ON s.id = o.student_id WHERE o.class_id = ? AND o.school_year_id = ?', [$id, $yid]);
        $groups = $this->sel('SELECT id, number, name, color, leader_student_id FROM sm_class_groups WHERE class_id = ? AND school_year_id = ? ORDER BY number', [$id, $yid]);
        foreach ($groups as $g) { $g->id = (int) $g->id; $g->number = (int) $g->number; $g->members = array_map(fn ($m) => (int) $m->student_id, $this->sel('SELECT student_id FROM sm_class_group_members WHERE group_id = ?', [$g->id])); }
        $subjects = $this->sel("SELECT cs.id, cs.subject_id, s.name subject, s.color, s.periods_per_week periods, cs.teacher_id, t.full_name teacher, (SELECT COUNT(*) FROM sm_timetable tt WHERE tt.class_subject_id = cs.id) slots
              FROM sm_class_subjects cs JOIN sm_subjects s ON s.id = cs.subject_id LEFT JOIN sm_teachers t ON t.id = cs.teacher_id WHERE cs.class_id = ? ORDER BY s.sort_order, s.name", [$id]);
        $notes = $this->sel("SELECT n.id, n.student_id, s.full_name student_name, n.kind, n.title, n.content, n.pinned, n.created_by, n.created_at FROM cl_notes n LEFT JOIN sm_students s ON s.id = n.student_id WHERE n.class_id = ? ORDER BY n.pinned DESC, n.id DESC LIMIT 100", [$id]);
        foreach ($notes as $n) { $n->pinned = (bool) $n->pinned; $n->created_at = $this->iso($n->created_at); $n->student_id = $n->student_id ? (int) $n->student_id : null; }
        $hist = $this->sel('SELECT h.id, h.kind, h.summary, h.reason, h.actor, h.created_at FROM cl_history h WHERE h.class_id = ? OR h.from_class_id = ? ORDER BY h.id DESC LIMIT 40', [$id, $id]); foreach ($hist as $h) $h->created_at = $this->iso($h->created_at);
        $conduct = ['tot' => 0, 'kha' => 0, 'tb' => 0, 'yeu' => 0];
        foreach ($this->sel("SELECT cd.year_result res, COUNT(*) n FROM sm_conduct cd JOIN sm_enrollments e ON e.student_id = cd.student_id AND e.school_year_id = cd.school_year_id WHERE e.class_id = ? AND e.school_year_id = ? AND cd.year_result IS NOT NULL GROUP BY cd.year_result", [$id, $yid]) as $x) {
            $k = mb_strtolower((string) $x->res); $key = str_contains($k, 'tốt') ? 'tot' : (str_contains($k, 'khá') ? 'kha' : (str_contains($k, 'trung') || str_contains($k, 'đạt') ? 'tb' : 'yeu')); $conduct[$key] += (int) $x->n; }
        $att30 = $this->sel("SELECT att_date d, SUM(status NOT IN " . self::ABSENT . ") absent, COUNT(*) total FROM sm_ca_records WHERE class_id = ? AND school_year_id = ? AND att_date >= DATE_SUB(CURDATE(), INTERVAL 28 DAY) GROUP BY att_date ORDER BY att_date", [$id, $yid]);
        return response()->json(['class' => $this->shape($c, $S), 'info' => $info, 'teacher' => $teacher, 'students' => $students, 'officers' => $officers, 'groups' => $groups, 'subjects' => $subjects, 'notes' => $notes, 'history' => $hist,
            'conduct' => $conduct, 'att_trend' => array_map(fn ($a) => ['d' => $a->d, 'absent' => (int) $a->absent, 'total' => (int) $a->total], $att30), 'editable' => $yid === $this->curYear()]);
    }

    public function teachers(Request $r)
    {
        $this->who($r); $yid = $this->yearOf($r);
        $rows = $this->sel("SELECT t.id, t.code, t.full_name name, t.phone, t.email, t.position, t.degree, c.id class_id, c.name class_name, c.grade,
              (SELECT COUNT(*) FROM sm_enrollments e JOIN sm_students s ON s.id = e.student_id AND s.status = 'active' WHERE e.class_id = c.id AND e.school_year_id = ?) n,
              (SELECT COUNT(DISTINCT cs.class_id) FROM sm_class_subjects cs JOIN sm_classes cc ON cc.id = cs.class_id AND cc.school_year_id = ? WHERE cs.teacher_id = t.id) teach_classes,
              (SELECT sj.name FROM sm_subjects sj WHERE sj.id = t.main_subject_id) main_subject
              FROM sm_teachers t LEFT JOIN sm_classes c ON c.homeroom_teacher_id = t.id AND c.school_year_id = ? WHERE t.status IS NULL OR t.status NOT IN ('inactive','retired','left') ORDER BY c.grade IS NULL, c.grade, c.name, t.full_name", [$yid, $yid, $yid]);
        return response()->json(['data' => $rows, 'year_id' => $yid]);
    }

    public function pool(Request $r)
    {
        $this->who($r); $yid = $this->yearOf($r); $q = trim((string) $r->input('q', '')); $p = [$yid]; $w = '';
        if ($q !== '') { $w = ' AND (s.full_name LIKE ? OR s.code LIKE ?)'; $p[] = $this->like($q); $p[] = $this->like($q); }
        $rows = $this->sel("SELECT s.id, s.code, s.full_name name, s.gender, s.birth_date, s.admission_year FROM sm_students s WHERE s.status = 'active'
            AND NOT EXISTS (SELECT 1 FROM sm_enrollments e WHERE e.student_id = s.id AND e.school_year_id = ?)$w ORDER BY s.full_name LIMIT 300", $p);
        return response()->json(['data' => $rows, 'total' => count($rows)]);
    }

    public function students(Request $r)
    {
        $this->who($r); $yid = $this->yearOf($r); $q = trim((string) $r->input('q', '')); abort_if(mb_strlen($q) < 2, 422, 'Nhập ít nhất 2 ký tự để tìm.');
        $rows = $this->sel("SELECT s.id, s.code, s.full_name name, s.gender, s.status, c.id class_id, c.name class_name FROM sm_students s LEFT JOIN sm_enrollments e ON e.student_id = s.id AND e.school_year_id = ?
            LEFT JOIN sm_classes c ON c.id = e.class_id WHERE s.full_name LIKE ? OR s.code LIKE ? ORDER BY s.full_name LIMIT 30", [$yid, $this->like($q), $this->like($q)]);
        return response()->json(['data' => $rows]);
    }

    public function history(Request $r)
    {
        $this->who($r); $page = max(1, (int) $r->input('page', 1)); $per = min(50, max(5, (int) $r->input('per', 20))); $w = []; $p = [];
        if ((int) $r->input('class_id', 0)) { $w[] = '(h.class_id = ? OR h.from_class_id = ?)'; $p[] = (int) $r->input('class_id'); $p[] = (int) $r->input('class_id'); }
        if ($k = (string) $r->input('kind', '')) { $w[] = 'h.kind = ?'; $p[] = $k; }
        if ($q = trim((string) $r->input('q', ''))) { $w[] = '(h.summary LIKE ? OR h.actor LIKE ?)'; $p[] = $this->like($q); $p[] = $this->like($q); }
        $W = $w ? 'WHERE ' . implode(' AND ', $w) : ''; $total = (int) ($this->one("SELECT COUNT(*) n FROM cl_history h $W", $p)->n ?? 0);
        $rows = $this->sel("SELECT h.id, h.kind, h.summary, h.reason, h.actor, h.created_at, c.name class_name, s.full_name student_name FROM cl_history h LEFT JOIN sm_classes c ON c.id = h.class_id LEFT JOIN sm_students s ON s.id = h.student_id
            $W ORDER BY h.id DESC LIMIT $per OFFSET " . (($page - 1) * $per), $p); foreach ($rows as $h) $h->created_at = $this->iso($h->created_at);
        return response()->json(['data' => $rows, 'meta' => ['total' => $total, 'page' => $page, 'per' => $per, 'pages' => max(1, (int) ceil($total / $per))]]);
    }

    public function report(Request $r)
    {
        $this->who($r); $yid = $this->yearOf($r); $S = $this->stats($yid); $rows = $this->classRows($yid, $S);
        $cd = [];
        foreach ($this->sel("SELECT e.class_id, SUM(cd.year_result LIKE '%ốt%') tot, SUM(cd.year_result LIKE '%há%') kha, SUM(cd.year_result LIKE '%ung%' OR cd.year_result LIKE '%ạt%') tb, SUM(cd.year_result LIKE '%ếu%') yeu
              FROM sm_conduct cd JOIN sm_enrollments e ON e.student_id = cd.student_id AND e.school_year_id = cd.school_year_id WHERE cd.school_year_id = ? AND cd.year_result IS NOT NULL GROUP BY e.class_id", [$yid]) as $x)
            $cd[(int) $x->class_id] = ['conduct_tot' => (int) $x->tot, 'conduct_kha' => (int) $x->kha, 'conduct_tb' => (int) $x->tb, 'conduct_yeu' => (int) $x->yeu];
        $rows = array_map(fn ($c) => $c + ($cd[$c['id']] ?? ['conduct_tot' => 0, 'conduct_kha' => 0, 'conduct_tb' => 0, 'conduct_yeu' => 0]), $rows);
        $top = $this->sel("SELECT s.id, s.code, s.full_name name, c.name class_name, ROUND(g.a, 2) avg FROM (SELECT student_id, AVG(tbm) a FROM sm_grades WHERE school_year_id = ? AND tbm IS NOT NULL GROUP BY student_id) g
              JOIN sm_students s ON s.id = g.student_id AND s.status = 'active' JOIN sm_enrollments e ON e.student_id = s.id AND e.school_year_id = ? JOIN sm_classes c ON c.id = e.class_id ORDER BY g.a DESC LIMIT 10", [$yid, $yid]);
        return response()->json(['year_id' => $yid, 'classes' => $rows, 'top_students' => $top]);
    }

    /* =================== GHI =================== */
    private function info(Request $r, int $cid, string $actor): void
    {
        $shift = (string) $r->input('shift', 'morning'); abort_if(!isset(self::SHIFTS[$shift]), 422, 'Buổi học không hợp lệ.');
        $d = ['shift' => $shift, 'track' => mb_substr(trim((string) $r->input('track', '')), 0, 60) ?: null, 'motto' => mb_substr(trim((string) $r->input('motto', '')), 0, 160) ?: null, 'class_phone' => mb_substr(trim((string) $r->input('class_phone', '')), 0, 20) ?: null,
            'class_email' => mb_substr(trim((string) $r->input('class_email', '')), 0, 120) ?: null, 'group_url' => mb_substr(trim((string) $r->input('group_url', '')), 0, 255) ?: null, 'description' => mb_substr(trim((string) $r->input('description', '')), 0, 600) ?: null];
        abort_if($d['class_email'] && !filter_var($d['class_email'], FILTER_VALIDATE_EMAIL), 422, 'Email lớp không hợp lệ.');
        abort_if($d['group_url'] && !preg_match('#^https?://#i', $d['group_url']), 422, 'Liên kết nhóm lớp phải bắt đầu bằng http:// hoặc https://');
        $d['updated_by'] = $actor; $d['updated_at'] = $this->utc();
        if ($this->one('SELECT class_id FROM cl_class_info WHERE class_id = ?', [$cid])) DB::table('cl_class_info')->where('class_id', $cid)->update($d); else DB::table('cl_class_info')->insert(['class_id' => $cid] + $d);
    }
    private function classInput(Request $r, ?object $old, int $yid): array
    {
        $name = mb_strtoupper(trim((string) $r->input('name', $old->name ?? ''))); abort_if($name === '' || mb_strlen($name) > 10 || !preg_match('/^[0-9A-ZĐ][0-9A-ZĐ._-]*$/u', $name), 422, 'Tên lớp không hợp lệ (ví dụ 10A1, 11B2).');
        $grade = (int) $r->input('grade', $old->grade ?? 0); abort_if(!in_array($grade, [10, 11, 12], true), 422, 'Khối phải là 10, 11 hoặc 12.');
        abort_if(!str_starts_with($name, (string) $grade), 422, "Tên lớp phải bắt đầu bằng số khối ($grade).");
        $dup = $this->one('SELECT id FROM sm_classes WHERE school_year_id = ? AND name = ?' . ($old ? ' AND id <> ?' : ''), $old ? [$yid, $name, $old->id] : [$yid, $name]); if ($dup) abort(422, "Tên lớp $name đã tồn tại trong năm học này.");
        $cap = (int) $r->input('capacity', $old->capacity ?? $this->setting('default_capacity', '45')); abort_if($cap < 10 || $cap > 60, 422, 'Sĩ số tối đa phải từ 10 đến 60.');
        $status = (string) $r->input('status', $old->status ?? 'active'); abort_if(!in_array($status, ['active', 'inactive'], true), 422, 'Trạng thái lớp không hợp lệ.');
        $room = mb_substr(trim((string) $r->input('room', $old->room ?? '')), 0, 30) ?: null;
        return ['name' => $name, 'grade' => $grade, 'capacity' => $cap, 'status' => $status, 'room' => $room];
    }
    private function teacherFree(int $tid, int $yid, ?int $exceptClass = null): void
    {
        abort_if(!$this->one('SELECT id FROM sm_teachers WHERE id = ?', [$tid]), 422, 'Giáo viên không tồn tại.');
        $o = $this->one('SELECT id, name FROM sm_classes WHERE homeroom_teacher_id = ? AND school_year_id = ?' . ($exceptClass ? ' AND id <> ?' : ''), $exceptClass ? [$tid, $yid, $exceptClass] : [$tid, $yid]);
        abort_if($o, 409, "Giáo viên này đang chủ nhiệm lớp {$o->name}. Hãy dùng chức năng hoán đổi hoặc gỡ chủ nhiệm lớp đó trước.");
    }

    public function store(Request $r)
    {
        [, $actor] = $this->who($r); $yid = $this->curYear(); $d = $this->classInput($r, null, $yid); $tid = (int) $r->input('homeroom_teacher_id', 0);
        if ($tid) $this->teacherFree($tid, $yid);
        $id = DB::transaction(function () use ($d, $yid, $tid, $r, $actor) {
            $id = (int) DB::table('sm_classes')->insertGetId($d + ['school_year_id' => $yid, 'homeroom_teacher_id' => $tid ?: null, 'created_at' => $this->utc(), 'updated_at' => $this->utc()]);
            $this->info($r, $id, $actor); $this->log('create', "Tạo lớp {$d['name']} (khối {$d['grade']}, tối đa {$d['capacity']} học sinh)" . ($tid ? ' và phân công GVCN' : ''), $actor, ['class' => $id, 'tt' => $tid ?: null]); return $id;
        });
        return response()->json(['id' => $id], 201);
    }

    public function update(Request $r, $id)
    {
        [, $actor] = $this->who($r); $id = (int) $id; $c = $this->klass($id); $this->needCurrent((int) $c->school_year_id); $d = $this->classInput($r, $c, (int) $c->school_year_id);
        $n = (int) ($this->one("SELECT COUNT(*) n FROM sm_enrollments e JOIN sm_students s ON s.id = e.student_id AND s.status = 'active' WHERE e.class_id = ? AND e.school_year_id = ?", [$id, $c->school_year_id])->n ?? 0);
        abort_if($d['capacity'] < $n, 422, "Lớp đang có $n học sinh, không thể đặt sĩ số tối đa nhỏ hơn.");
        abort_if($d['grade'] !== (int) $c->grade && $n > 0, 422, 'Lớp đã có học sinh, không đổi khối được.');
        DB::transaction(function () use ($id, $d, $r, $actor, $c) {
            $d['updated_at'] = $this->utc(); DB::table('sm_classes')->where('id', $id)->update($d); $this->info($r, $id, $actor);
            $ch = []; foreach (['name' => 'tên', 'room' => 'phòng', 'capacity' => 'sĩ số tối đa', 'status' => 'trạng thái'] as $k => $l) if ((string) $c->$k !== (string) $d[$k]) $ch[] = "$l: " . ($c->$k ?? '—') . ' → ' . ($d[$k] ?? '—');
            $this->log('update', "Cập nhật lớp {$d['name']}" . ($ch ? ' (' . implode('; ', $ch) . ')' : ''), $actor, ['class' => $id]);
        });
        return response()->json(['ok' => true]);
    }

    public function destroy(Request $r, $id)
    {
        [, $actor] = $this->who($r); $id = (int) $id; $c = $this->klass($id); $this->needCurrent((int) $c->school_year_id);
        foreach ([['sm_enrollments', 'học sinh'], ['sm_timetable', 'thời khóa biểu'], ['sm_grades', 'điểm số'], ['sm_ca_records', 'dữ liệu chuyên cần']] as [$t, $l])
            abort_if((int) ($this->one("SELECT COUNT(*) n FROM $t WHERE class_id = ?", [$id])->n ?? 0) > 0, 409, "Lớp đã có $l nên không xóa được. Hãy chuyển học sinh đi hoặc chuyển lớp sang trạng thái ngừng hoạt động.");
        DB::transaction(function () use ($id, $c, $actor) {
            DB::statement('DELETE m FROM sm_class_group_members m JOIN sm_class_groups g ON g.id = m.group_id WHERE g.class_id = ?', [$id]);
            foreach (['sm_class_groups', 'sm_class_officers', 'sm_class_subjects', 'cl_class_info', 'cl_notes'] as $t) DB::table($t)->where('class_id', $id)->delete();
            DB::table('sm_classes')->where('id', $id)->delete(); $this->log('delete', "Xóa lớp {$c->name}", $actor, ['class' => null, 'from' => $id]);
        });
        return response()->json(['ok' => true]);
    }

    public function homeroom(Request $r, $id)
    {
        [, $actor] = $this->who($r); $id = (int) $id; $tid = (int) $r->input('teacher_id', 0); $swap = $r->boolean('swap'); $reason = trim((string) $r->input('reason', ''));
        DB::transaction(function () use ($id, $tid, $swap, $reason, $actor) {
            $c = $this->klass($id, true); $this->needCurrent((int) $c->school_year_id); $old = $c->homeroom_teacher_id ? (int) $c->homeroom_teacher_id : null;
            abort_if($old === ($tid ?: null), 409, $old === null ? 'Lớp này hiện chưa có giáo viên chủ nhiệm.' : 'Giáo viên này đã là chủ nhiệm của lớp.');
            $nm = fn ($t) => $t ? ($this->one('SELECT full_name FROM sm_teachers WHERE id = ?', [$t])->full_name ?? "#$t") : 'chưa có';
            if ($tid) {
                abort_if(!$this->one('SELECT id FROM sm_teachers WHERE id = ?', [$tid]), 422, 'Giáo viên không tồn tại.');
                $o = $this->one('SELECT * FROM sm_classes WHERE homeroom_teacher_id = ? AND school_year_id = ? AND id <> ? FOR UPDATE', [$tid, $c->school_year_id, $id]);
                if ($o) {
                    abort_if(!$swap, 409, "Giáo viên này đang chủ nhiệm lớp {$o->name}. Chọn “hoán đổi chủ nhiệm” nếu muốn đổi chỗ hai lớp.");
                    DB::table('sm_classes')->where('id', $o->id)->update(['homeroom_teacher_id' => $old, 'updated_at' => $this->utc()]);
                    $this->log('homeroom', "Hoán đổi: lớp {$o->name} chuyển sang GVCN " . $nm($old), $actor, ['class' => (int) $o->id, 'ft' => $tid, 'tt' => $old, 'reason' => $reason]);
                }
            }
            DB::table('sm_classes')->where('id', $id)->update(['homeroom_teacher_id' => $tid ?: null, 'updated_at' => $this->utc()]);
            $this->log('homeroom', $tid ? "Lớp {$c->name}: GVCN " . $nm($old) . ' → ' . $nm($tid) : "Lớp {$c->name}: gỡ GVCN " . $nm($old), $actor, ['class' => $id, 'ft' => $old, 'tt' => $tid ?: null, 'reason' => $reason]);
        });
        return response()->json(['ok' => true]);
    }

    private function mine(int $cid, int $yid, array $ids): void
    {
        $ids = array_values(array_unique(array_map('intval', $ids))); if (!$ids) return;
        $n = (int) ($this->one('SELECT COUNT(*) n FROM sm_enrollments WHERE class_id = ? AND school_year_id = ? AND student_id IN (' . $this->ph($ids) . ')', array_merge([$cid, $yid], $ids))->n ?? 0);
        abort_if($n !== count($ids), 422, 'Có học sinh không thuộc lớp này.');
    }

    public function officers(Request $r, $id)
    {
        [, $actor] = $this->who($r); $id = (int) $id; $c = $this->klass($id); $yid = (int) $c->school_year_id; $this->needCurrent($yid);
        $list = (array) $r->input('officers', []); $seenR = []; $seenS = []; $rows = [];
        foreach ($list as $o) { $role = (string) ($o['role'] ?? ''); $sid = (int) ($o['student_id'] ?? 0); if (!$sid) continue; abort_if(!isset(self::ROLES[$role]), 422, 'Chức vụ không hợp lệ.');
            abort_if(isset($seenR[$role]), 422, 'Mỗi chức vụ chỉ có một học sinh.'); abort_if(isset($seenS[$sid]), 422, 'Một học sinh chỉ giữ một chức vụ.'); $seenR[$role] = $seenS[$sid] = 1; $rows[] = [$role, $sid]; }
        $this->mine($id, $yid, array_column($rows, 1));
        DB::transaction(function () use ($id, $yid, $rows, $actor, $c) {
            DB::table('sm_class_officers')->where('class_id', $id)->where('school_year_id', $yid)->delete();
            foreach ($rows as [$role, $sid]) DB::table('sm_class_officers')->insert(['class_id' => $id, 'school_year_id' => $yid, 'role' => $role, 'student_id' => $sid]);
            $this->log('officers', "Lớp {$c->name}: cập nhật ban cán sự (" . count($rows) . ' chức vụ)', $actor, ['class' => $id]);
        });
        return response()->json(['ok' => true]);
    }

    public function groups(Request $r, $id)
    {
        [, $actor] = $this->who($r); $id = (int) $id; $c = $this->klass($id); $yid = (int) $c->school_year_id; $this->needCurrent($yid);
        $list = array_values((array) $r->input('groups', [])); abort_if(count($list) > 12, 422, 'Tối đa 12 tổ.'); $all = []; $nums = [];
        foreach ($list as $i => $g) { $num = (int) ($g['number'] ?? $i + 1); abort_if($num < 1 || $num > 12 || isset($nums[$num]), 422, 'Số tổ không hợp lệ hoặc bị trùng.'); $nums[$num] = 1;
            $mem = array_values(array_unique(array_map('intval', (array) ($g['members'] ?? [])))); foreach ($mem as $m) { abort_if(isset($all[$m]), 422, 'Một học sinh chỉ thuộc một tổ.'); $all[$m] = 1; }
            $lead = (int) ($g['leader_student_id'] ?? 0); abort_if($lead && !in_array($lead, $mem, true), 422, 'Tổ trưởng phải là thành viên của tổ.'); $list[$i] = ['number' => $num, 'name' => mb_substr(trim((string) ($g['name'] ?? '')) ?: "Tổ $num", 0, 60),
                'color' => preg_match('/^#[0-9a-fA-F]{6}$/', (string) ($g['color'] ?? '')) ? $g['color'] : '#1e88d9', 'leader' => $lead ?: null, 'members' => $mem]; }
        $this->mine($id, $yid, array_keys($all));
        DB::transaction(function () use ($id, $yid, $list, $actor, $c) {
            DB::statement('DELETE m FROM sm_class_group_members m JOIN sm_class_groups g ON g.id = m.group_id WHERE g.class_id = ? AND g.school_year_id = ?', [$id, $yid]);
            DB::table('sm_class_groups')->where('class_id', $id)->where('school_year_id', $yid)->delete();
            foreach ($list as $g) { $gid = (int) DB::table('sm_class_groups')->insertGetId(['class_id' => $id, 'school_year_id' => $yid, 'number' => $g['number'], 'name' => $g['name'], 'color' => $g['color'], 'leader_student_id' => $g['leader']]);
                foreach ($g['members'] as $m) DB::table('sm_class_group_members')->insert(['group_id' => $gid, 'student_id' => $m]); }
            $this->log('groups', "Lớp {$c->name}: chia " . count($list) . ' tổ học tập', $actor, ['class' => $id]);
        });
        return response()->json(['ok' => true]);
    }

    public function subjects(Request $r, $id)
    {
        [, $actor] = $this->who($r); $id = (int) $id; $c = $this->klass($id); $this->needCurrent((int) $c->school_year_id);
        $list = (array) $r->input('assignments', []); $want = [];
        foreach ($list as $a) { $sid = (int) ($a['subject_id'] ?? 0); $tid = (int) ($a['teacher_id'] ?? 0); if (!$sid) continue; abort_if(array_key_exists($sid, $want), 422, 'Một môn chỉ phân công một lần.'); abort_if(!$tid, 422, 'Mỗi môn học cần chọn giáo viên phụ trách.');
            abort_if(!$this->one('SELECT id FROM sm_subjects WHERE id = ?', [$sid]), 422, 'Môn học không tồn tại.'); abort_if(!$this->one('SELECT id FROM sm_teachers WHERE id = ?', [$tid]), 422, 'Giáo viên không tồn tại.'); $want[$sid] = $tid; }
        DB::transaction(function () use ($id, $want, $actor, $c) {
            $have = []; foreach ($this->sel('SELECT id, subject_id, teacher_id FROM sm_class_subjects WHERE class_id = ?', [$id]) as $x) $have[(int) $x->subject_id] = $x;
            foreach ($have as $sid => $x) if (!array_key_exists($sid, $want)) {
                abort_if((int) ($this->one('SELECT COUNT(*) n FROM sm_timetable WHERE class_subject_id = ?', [$x->id])->n ?? 0) > 0, 409, 'Môn học đã được xếp thời khóa biểu nên không gỡ khỏi lớp được.');
                DB::table('sm_class_subjects')->where('id', $x->id)->delete(); }
            foreach ($want as $sid => $tid) { if (isset($have[$sid])) { if ((int) $have[$sid]->teacher_id !== (int) $tid) DB::table('sm_class_subjects')->where('id', $have[$sid]->id)->update(['teacher_id' => $tid]); }
                else DB::table('sm_class_subjects')->insert(['class_id' => $id, 'subject_id' => $sid, 'teacher_id' => $tid]); }
            $this->log('subjects', "Lớp {$c->name}: cập nhật phân công giáo viên bộ môn (" . count($want) . ' môn)', $actor, ['class' => $id]);
        });
        return response()->json(['ok' => true]);
    }

    public function move(Request $r)
    {
        [, $actor] = $this->who($r); $yid = $this->curYear(); $ids = array_values(array_unique(array_map('intval', (array) $r->input('student_ids', [])))); $to = (int) $r->input('to_class_id', 0); $reason = trim((string) $r->input('reason', '')); $force = $r->boolean('force');
        abort_if(!$ids, 422, 'Chưa chọn học sinh.'); abort_if(count($ids) > 100, 422, 'Mỗi lần chuyển tối đa 100 học sinh.'); abort_if($reason !== '' && mb_strlen($reason) > 300, 422, 'Lý do tối đa 300 ký tự.');
        $res = DB::transaction(function () use ($ids, $to, $reason, $force, $yid, $actor) {
            $T = null; if ($to) { $T = $this->klass($to, true); abort_if((int) $T->school_year_id !== $yid, 409, 'Chỉ chuyển trong năm học hiện tại.'); abort_if($T->status !== 'active', 409, "Lớp {$T->name} đang ngừng hoạt động."); }
            $stu = $this->sel('SELECT s.id, s.full_name, s.status, e.class_id FROM sm_students s LEFT JOIN sm_enrollments e ON e.student_id = s.id AND e.school_year_id = ? WHERE s.id IN (' . $this->ph($ids) . ') FOR UPDATE', array_merge([$yid], $ids));
            abort_if(count($stu) !== count($ids), 404, 'Có học sinh không tồn tại.');
            if ($T) { $cur = (int) ($this->one("SELECT COUNT(*) n FROM sm_enrollments e JOIN sm_students s ON s.id = e.student_id AND s.status = 'active' WHERE e.class_id = ? AND e.school_year_id = ?", [$to, $yid])->n ?? 0);
                $incoming = count(array_filter($stu, fn ($s) => (int) $s->class_id !== $to)); abort_if(!$force && $cur + $incoming > (int) $T->capacity, 409, "Lớp {$T->name} có $cur/" . $T->capacity . " học sinh, thêm $incoming học sinh sẽ vượt sĩ số tối đa. Tích “vẫn chuyển” nếu muốn bỏ qua."); }
            $moved = 0; $names = [];
            foreach ($stu as $s) {
                $from = $s->class_id ? (int) $s->class_id : null; if ($from === ($to ?: null)) continue;
                if ($from) { DB::table('sm_class_officers')->where('class_id', $from)->where('school_year_id', $yid)->where('student_id', $s->id)->delete();
                    DB::statement('DELETE m FROM sm_class_group_members m JOIN sm_class_groups g ON g.id = m.group_id WHERE g.class_id = ? AND g.school_year_id = ? AND m.student_id = ?', [$from, $yid, $s->id]);
                    DB::table('sm_class_groups')->where('class_id', $from)->where('school_year_id', $yid)->where('leader_student_id', $s->id)->update(['leader_student_id' => null]); }
                if ($to) { if ($from) DB::table('sm_enrollments')->where('student_id', $s->id)->where('school_year_id', $yid)->update(['class_id' => $to]); else DB::table('sm_enrollments')->insert(['student_id' => $s->id, 'school_year_id' => $yid, 'class_id' => $to]); }
                else DB::table('sm_enrollments')->where('student_id', $s->id)->where('school_year_id', $yid)->delete();
                DB::table('sm_students')->where('id', $s->id)->update(['class_id' => $to ?: null]);
                $fn = $from ? ($this->one('SELECT name FROM sm_classes WHERE id = ?', [$from])->name ?? "#$from") : 'chưa xếp lớp';
                $this->log('transfer', "{$s->full_name}: $fn → " . ($T ? $T->name : 'chưa xếp lớp'), $actor, ['class' => $to ?: $from, 'student' => (int) $s->id, 'from' => $from, 'to' => $to ?: null, 'reason' => $reason]);
                $moved++; $names[] = $s->full_name; }
            return $moved;
        });
        return response()->json(['moved' => $res]);
    }

    public function noteSave(Request $r, $id, $nid = null)
    {
        [, $actor] = $this->who($r); $id = (int) $id; $this->klass($id); $kind = (string) $r->input('kind', 'general'); abort_if(!isset(self::KINDS[$kind]), 422, 'Loại ghi chú không hợp lệ.');
        $title = trim((string) $r->input('title', '')); abort_if($title === '' || mb_strlen($title) > 160, 422, 'Tiêu đề không được để trống và tối đa 160 ký tự.');
        $content = trim((string) $r->input('content', '')); abort_if(mb_strlen($content) > 4000, 422, 'Nội dung tối đa 4000 ký tự.'); $sid = (int) $r->input('student_id', 0); if ($sid) $this->mine($id, $this->klass($id)->school_year_id, [$sid]);
        $d = ['class_id' => $id, 'student_id' => $sid ?: null, 'kind' => $kind, 'title' => $title, 'content' => $content ?: null, 'pinned' => $r->boolean('pinned') ? 1 : 0];
        if ($nid) { abort_if(!$this->one('SELECT id FROM cl_notes WHERE id = ? AND class_id = ?', [(int) $nid, $id]), 404, 'Không tìm thấy ghi chú.'); DB::table('cl_notes')->where('id', (int) $nid)->update($d + ['updated_at' => $this->utc()]); $out = (int) $nid; }
        else { $out = (int) DB::table('cl_notes')->insertGetId($d + ['created_by' => $actor, 'created_at' => $this->utc()]); $this->log('note', "Ghi chú mới: $title", $actor, ['class' => $id, 'student' => $sid ?: null]); }
        return response()->json(['id' => $out], $nid ? 200 : 201);
    }

    public function noteDelete(Request $r, $id, $nid)
    {
        $this->who($r); abort_if(!$this->one('SELECT id FROM cl_notes WHERE id = ? AND class_id = ?', [(int) $nid, (int) $id]), 404, 'Không tìm thấy ghi chú.'); DB::table('cl_notes')->where('id', (int) $nid)->delete(); return response()->json(['ok' => true]);
    }

    public function settingsSave(Request $r)
    {
        [, , $role] = $this->who($r); abort_unless(in_array($role, ['academic', 'principal', 'vice_principal', 'super_admin'], true), 403, 'Không có quyền.');
        $in = (array) $r->input('settings', []); $rules = ['default_capacity' => [10, 60], 'min_size' => [5, 60], 'att_warn' => [50, 100], 'avg_warn' => [0, 10]];
        foreach ($rules as $k => [$lo, $hi]) { if (!array_key_exists($k, $in)) continue; $v = (float) $in[$k]; abort_if($v < $lo || $v > $hi, 422, "Giá trị “$k” phải từ $lo đến $hi.");
            if ($this->one('SELECT k FROM cl_settings WHERE k = ?', [$k])) DB::table('cl_settings')->where('k', $k)->update(['v' => (string) $v]); else DB::table('cl_settings')->insert(['k' => $k, 'v' => (string) $v]); }
        return response()->json(['ok' => true]);
    }
}
