<?php

namespace App\Http\Controllers\Api\Academic;

use App\Http\Controllers\Controller;
use Carbon\Carbon;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;

/**
 * Giáo vụ – HỒ SƠ HỌC SINH (trung tâm quản lý).  Đường dẫn: /api/gv/student-hub/...
 *
 *  GET  stats                 Thống kê: tổng HS, theo khối/giới tính, tài khoản, cảnh báo, danh sách lớp + sĩ số
 *  GET  list                  Danh sách nâng cao (lọc, sắp xếp, phân trang) kèm điểm TB, vắng không phép, trạng thái tài khoản
 *  GET  export                Toàn bộ kết quả theo bộ lọc (tối đa 3000 dòng) để xuất CSV
 *  GET  {code}/overview       Xem nhanh 1 học sinh: lớp, học lực, hạnh kiểm, chuyên cần, lịch sử lớp, nhật ký thay đổi, tài khoản
 *  POST create                Thêm học sinh mới (tạo hồ sơ + ghi danh lớp + tài khoản mặc định)
 *  POST {code}/lock           Khóa / mở khóa tài khoản học sinh
 *  POST {code}/transfer       Chuyển lớp trong năm học hiện tại
 *  POST bulk                  Thao tác hàng loạt: reset_password | lock | unlock  (tối đa 200 học sinh)
 *
 * Sửa thông tin hồ sơ dùng API có sẵn: PUT /api/gv/students/{code}  ·  Đặt lại mật khẩu 1 HS: POST /api/gv/students/{code}/reset-password
 * Bảng dùng: sm_students, sm_enrollments, sm_classes, sm_teachers, sm_accounts, sm_grades, sm_subjects, sm_conduct,
 *            sm_att_lessons, sm_profile_requests, sm_semesters, sm_school_years, sm_api_tokens.
 */
class StudentHubController extends Controller
{
    private const ROLES = ['academic', 'principal', 'vice_principal', 'super_admin'];
    private const DEFAULT_PASSWORD = '123456';
    private const TZ = 'Asia/Ho_Chi_Minh';

    /* ---------------- tiện ích ---------------- */
    private function staff(Request $r): array { return (array) $r->attributes->get('sm_staff', []); }
    private function guard(Request $r): array
    {
        $s = $this->staff($r);
        abort_unless(in_array($s['role'] ?? '', self::ROLES, true), 403, 'Chỉ Giáo vụ / Ban giám hiệu được dùng chức năng này.');
        return $s;
    }
    private function now(): Carbon { return Carbon::now(self::TZ); }
    private function stamp(): string { return $this->now()->format('Y-m-d H:i:s'); }
    private function dmy(?string $d): ?string { return $d ? Carbon::parse($d)->format('d/m/Y') : null; }
    private function f1($v): ?float { return $v === null ? null : round((float) $v, 1); }
    private function ok($data = null, string $msg = 'OK') { return response()->json(['message' => $msg, 'data' => (is_array($data) ? $data : []) + ['message' => $msg]]); }
    private function fail(string $msg, int $code = 422, array $errors = []) { return response()->json(['message' => $msg] + ($errors ? ['errors' => $errors] : []), $code); }

    private function year(): array
    {
        $y = DB::selectOne('SELECT id, label, start_date FROM sm_school_years WHERE is_current = 1 ORDER BY id LIMIT 1')
            ?: DB::selectOne('SELECT id, label, start_date FROM sm_school_years ORDER BY start_date DESC LIMIT 1');
        return ['id' => (int) ($y->id ?? 0), 'label' => $y->label ?? '', 'start' => $y->start_date ?? null];
    }
    private function sem(int $year): int
    {
        try {
            $c = (int) DB::table('sm_semesters')->where('school_year_id', $year)->where('is_current', 1)->value('code');
            if ($c) return $c;
        } catch (\Throwable $e) {}
        return (int) (DB::table('sm_grades')->where('school_year_id', $year)->max('semester') ?: 1);
    }
    private function like(string $q): string { return '%' . str_replace(['\\', '%', '_'], ['\\\\', '\\%', '\\_'], trim($q)) . '%'; }

    /** Lấy học sinh + lớp năm hiện tại theo mã */
    private function find(string $code, int $year)
    {
        return DB::selectOne("SELECT s.id, s.code, s.full_name, s.gender, s.birth_date, s.status, e.id enr_id, c.id class_id, c.name class_name, c.grade, c.capacity
            FROM sm_students s LEFT JOIN sm_enrollments e ON e.student_id = s.id AND e.school_year_id = ? LEFT JOIN sm_classes c ON c.id = e.class_id
            WHERE s.code = ?", [$year, strtoupper(trim($code))]);
    }

    /* ---------------- FROM + lọc dùng chung cho list/export ---------------- */
    private function query(Request $r, array $y, int $sem): array
    {
        $since = $this->now()->subDays(29)->toDateString();
        $from = "FROM sm_students s
            JOIN sm_enrollments e ON e.student_id = s.id AND e.school_year_id = ?
            JOIN sm_classes c ON c.id = e.class_id
            LEFT JOIN sm_teachers t ON t.id = c.homeroom_teacher_id
            LEFT JOIN sm_accounts a ON a.student_id = s.id
            LEFT JOIN (SELECT student_id, AVG(tbm) gpa FROM sm_grades WHERE school_year_id = ? AND semester = ? AND tbm IS NOT NULL GROUP BY student_id) g ON g.student_id = s.id
            LEFT JOIN (SELECT student_id, SUM(status = 'unexcused') un, SUM(status = 'late') late FROM sm_att_lessons WHERE school_year_id = ? AND att_date >= ? GROUP BY student_id) ab ON ab.student_id = s.id";
        $p = [$y['id'], $y['id'], $sem, $y['id'], $since];
        $w = ['1 = 1'];
        if (($q = trim((string) $r->query('q', ''))) !== '') { $w[] = "(s.full_name LIKE ? ESCAPE '\\\\' OR s.code LIKE ? ESCAPE '\\\\')"; $l = $this->like($q); array_push($p, $l, $l); }
        if ($r->filled('grade')) { $w[] = 'c.grade = ?'; $p[] = (int) $r->query('grade'); }
        if ($r->filled('class_id')) { $w[] = 'c.id = ?'; $p[] = (int) $r->query('class_id'); }
        if (in_array($r->query('gender'), ['Nam', 'Nữ'], true)) { $w[] = 's.gender = ?'; $p[] = $r->query('gender'); }
        switch ($r->query('account')) {
            case 'default': $w[] = "a.id IS NOT NULL AND a.must_change_password = 1 AND a.status = 'active'"; break;
            case 'changed': $w[] = 'a.id IS NOT NULL AND a.must_change_password = 0'; break;
            case 'locked':  $w[] = "a.id IS NOT NULL AND a.status <> 'active'"; break;
            case 'none':    $w[] = 'a.id IS NULL'; break;
        }
        switch ($r->query('flag')) {
            case 'low_gpa': $w[] = 'g.gpa IS NOT NULL AND g.gpa < 5'; break;
            case 'absent':  $w[] = 'COALESCE(ab.un, 0) >= 3'; break;
        }
        $order = [
            'name' => 's.full_name', 'gpa_desc' => 'g.gpa IS NULL, g.gpa DESC', 'gpa_asc' => 'g.gpa IS NULL, g.gpa ASC',
            'absent_desc' => 'COALESCE(ab.un, 0) DESC, s.code', 'dob' => 's.birth_date', 'code' => 'c.grade, c.name, s.code',
        ][$r->query('sort', 'code')] ?? 'c.grade, c.name, s.code';
        return [$from, implode(' AND ', $w), $p, $order];
    }

    private function mapRow($x): array
    {
        return [
            'code' => $x->code, 'full_name' => $x->full_name, 'gender' => $x->gender, 'birth_date' => $this->dmy($x->birth_date),
            'class_id' => (int) $x->class_id, 'class_name' => $x->class_name, 'grade' => (int) $x->grade, 'homeroom' => $x->homeroom,
            'gpa' => $this->f1($x->gpa), 'unexcused' => (int) $x->un, 'late' => (int) $x->late,
            'has_account' => $x->acc_id !== null, 'account_status' => $x->acc_status, 'default_password' => (int) $x->must_change === 1,
            'last_login_at' => $x->last_login_at,
        ];
    }
    private const COLS = 's.code, s.full_name, s.gender, s.birth_date, c.id class_id, c.name class_name, c.grade, t.full_name homeroom,
        g.gpa, COALESCE(ab.un, 0) un, COALESCE(ab.late, 0) late, a.id acc_id, a.status acc_status, a.must_change_password must_change, a.last_login_at';

    /* =========================================================  GET stats */
    public function stats(Request $r)
    {
        $this->guard($r);
        $y = $this->year(); $sem = $this->sem($y['id']); $since = $this->now()->subDays(29)->toDateString();

        $total = 0; $grade = [10 => 0, 11 => 0, 12 => 0]; $gender = ['Nam' => 0, 'Nữ' => 0];
        foreach (DB::select('SELECT c.grade, s.gender, COUNT(*) n FROM sm_enrollments e JOIN sm_students s ON s.id = e.student_id JOIN sm_classes c ON c.id = e.class_id
            WHERE e.school_year_id = ? GROUP BY c.grade, s.gender', [$y['id']]) as $x) {
            $total += (int) $x->n; $grade[(int) $x->grade] = ($grade[(int) $x->grade] ?? 0) + (int) $x->n; $gender[$x->gender] = ($gender[$x->gender] ?? 0) + (int) $x->n;
        }
        $acc = DB::selectOne("SELECT COUNT(a.id) n, COALESCE(SUM(a.must_change_password = 1 AND a.status = 'active'), 0) def, COALESCE(SUM(a.status <> 'active'), 0) locked
            FROM sm_enrollments e JOIN sm_accounts a ON a.student_id = e.student_id WHERE e.school_year_id = ?", [$y['id']]);
        $low = (int) DB::selectOne('SELECT COUNT(*) n FROM (SELECT g.student_id FROM sm_grades g JOIN sm_enrollments e ON e.student_id = g.student_id AND e.school_year_id = g.school_year_id
            WHERE g.school_year_id = ? AND g.semester = ? AND g.tbm IS NOT NULL GROUP BY g.student_id HAVING AVG(g.tbm) < 5) x', [$y['id'], $sem])->n;
        $absent = (int) DB::selectOne("SELECT COUNT(*) n FROM (SELECT student_id FROM sm_att_lessons WHERE school_year_id = ? AND att_date >= ? AND status = 'unexcused'
            GROUP BY student_id HAVING COUNT(*) >= 3) x", [$y['id'], $since])->n;
        $pending = (int) DB::selectOne("SELECT COUNT(*) n FROM sm_profile_requests WHERE status = 'pending'")->n;
        $classes = DB::select('SELECT c.id, c.name, c.grade, c.capacity, t.full_name homeroom, (SELECT COUNT(*) FROM sm_enrollments e WHERE e.class_id = c.id AND e.school_year_id = c.school_year_id) n
            FROM sm_classes c LEFT JOIN sm_teachers t ON t.id = c.homeroom_teacher_id WHERE c.school_year_id = ? ORDER BY c.grade, c.name', [$y['id']]);

        return $this->ok([
            'school_year' => $y['label'], 'semester' => $sem,
            'total' => $total, 'by_grade' => $grade, 'by_gender' => $gender,
            'accounts' => ['total' => (int) $acc->n, 'default_password' => (int) $acc->def, 'locked' => (int) $acc->locked, 'none' => max(0, $total - (int) $acc->n)],
            'alerts' => ['low_gpa' => $low, 'absent' => $absent, 'pending_requests' => $pending],
            'classes' => array_map(fn ($c) => ['id' => (int) $c->id, 'name' => $c->name, 'grade' => (int) $c->grade, 'capacity' => (int) $c->capacity, 'count' => (int) $c->n, 'homeroom' => $c->homeroom], $classes),
        ]);
    }

    /* =========================================================  GET list */
    public function list(Request $r)
    {
        $this->guard($r);
        $y = $this->year(); $sem = $this->sem($y['id']);
        [$from, $where, $p, $order] = $this->query($r, $y, $sem);
        $total = (int) DB::selectOne("SELECT COUNT(*) n $from WHERE $where", $p)->n;
        $per = max(10, min(100, (int) $r->query('per_page', 20)));
        $pages = max(1, (int) ceil($total / $per));
        $page = max(1, min($pages, (int) $r->query('page', 1)));
        $rows = DB::select('SELECT ' . self::COLS . " $from WHERE $where ORDER BY $order LIMIT $per OFFSET " . (($page - 1) * $per), $p);
        return $this->ok(['items' => array_map(fn ($x) => $this->mapRow($x), $rows), 'total' => $total, 'page' => $page, 'pages' => $pages, 'per_page' => $per, 'semester' => $sem]);
    }

    /* =========================================================  GET export */
    public function export(Request $r)
    {
        $this->guard($r);
        $y = $this->year(); $sem = $this->sem($y['id']);
        [$from, $where, $p, $order] = $this->query($r, $y, $sem);
        $rows = DB::select('SELECT ' . self::COLS . ", s.admission_year $from WHERE $where ORDER BY $order LIMIT 3000", $p);
        return $this->ok(['school_year' => $y['label'], 'semester' => $sem, 'items' => array_map(fn ($x) => $this->mapRow($x) + ['admission_year' => (int) $x->admission_year], $rows)]);
    }

    /* =========================================================  GET {code}/overview */
    public function overview(Request $r, string $code)
    {
        $this->guard($r);
        $y = $this->year(); $sem = $this->sem($y['id']);
        $s = $this->find($code, $y['id']);
        abort_unless($s, 404, 'Không tìm thấy học sinh.');
        $sid = (int) $s->id;

        $acc = DB::selectOne('SELECT username, email, status, must_change_password, failed_attempts, locked_until, last_login_at, password_changed_at FROM sm_accounts WHERE student_id = ?', [$sid]);
        $home = $s->class_id ? DB::selectOne('SELECT t.full_name, t.phone, t.email FROM sm_classes c LEFT JOIN sm_teachers t ON t.id = c.homeroom_teacher_id WHERE c.id = ?', [$s->class_id]) : null;

        $grades = DB::select('SELECT sub.name subject, g.semester, g.tx1, g.tx2, g.tx3, g.tx4, g.gk, g.ck, g.tbm FROM sm_grades g JOIN sm_subjects sub ON sub.id = g.subject_id
            WHERE g.student_id = ? AND g.school_year_id = ? ORDER BY g.semester, sub.name', [$sid, $y['id']]);
        $bySem = [];
        foreach ($grades as $g) {
            $k = (int) $g->semester;
            $bySem[$k]['rows'][] = ['subject' => $g->subject, 'tx' => array_values(array_filter([$g->tx1, $g->tx2, $g->tx3, $g->tx4], fn ($v) => $v !== null)), 'gk' => $this->f1($g->gk), 'ck' => $this->f1($g->ck), 'tbm' => $this->f1($g->tbm)];
            if ($g->tbm !== null) { $bySem[$k]['sum'] = ($bySem[$k]['sum'] ?? 0) + $g->tbm; $bySem[$k]['n'] = ($bySem[$k]['n'] ?? 0) + 1; }
        }
        $semesters = [];
        foreach ($bySem as $k => $v) $semesters[] = ['semester' => $k, 'gpa' => !empty($v['n']) ? round($v['sum'] / $v['n'], 2) : null, 'subjects' => $v['rows']];

        $conduct = DB::selectOne('SELECT hk1, hk2, year_result FROM sm_conduct WHERE student_id = ? AND school_year_id = ?', [$sid, $y['id']]);

        $att = ['present' => 0, 'late' => 0, 'excused' => 0, 'unexcused' => 0];
        foreach (DB::select('SELECT status, COUNT(*) n FROM sm_att_lessons WHERE student_id = ? AND school_year_id = ? GROUP BY status', [$sid, $y['id']]) as $x) if (isset($att[$x->status])) $att[$x->status] = (int) $x->n;
        $att30 = ['unexcused' => 0, 'late' => 0];
        foreach (DB::select("SELECT status, COUNT(*) n FROM sm_att_lessons WHERE student_id = ? AND att_date >= ? AND status IN ('unexcused','late') GROUP BY status", [$sid, $this->now()->subDays(29)->toDateString()]) as $x) $att30[$x->status] = (int) $x->n;
        $recent = DB::select("SELECT l.att_date, l.period, l.status, sub.name subject FROM sm_att_lessons l JOIN sm_class_subjects cs ON cs.id = l.class_subject_id JOIN sm_subjects sub ON sub.id = cs.subject_id
            WHERE l.student_id = ? AND l.status <> 'present' ORDER BY l.att_date DESC, l.period DESC LIMIT 10", [$sid]);

        $history = DB::select('SELECT y.label, c.name FROM sm_enrollments e JOIN sm_school_years y ON y.id = e.school_year_id JOIN sm_classes c ON c.id = e.class_id WHERE e.student_id = ? ORDER BY y.start_date DESC', [$sid]);
        $log = DB::select('SELECT field_key, old_value, new_value, reason, status, created_at, reviewed_by FROM sm_profile_requests WHERE student_id = ? ORDER BY id DESC LIMIT 12', [$sid]);

        $all = array_filter(array_map(fn ($g) => $g->tbm, array_filter($grades, fn ($g) => (int) $g->semester === $sem)));
        return $this->ok([
            'student' => ['code' => $s->code, 'full_name' => $s->full_name, 'gender' => $s->gender, 'birth_date' => $this->dmy($s->birth_date), 'status' => $s->status,
                'class_id' => $s->class_id ? (int) $s->class_id : null, 'class_name' => $s->class_name, 'grade' => $s->grade ? (int) $s->grade : null, 'homeroom' => $home],
            'account' => $acc ? ['username' => $acc->username, 'email' => $acc->email, 'status' => $acc->status, 'default_password' => (int) $acc->must_change_password === 1,
                'failed_attempts' => (int) $acc->failed_attempts, 'locked_until' => $acc->locked_until, 'last_login_at' => $acc->last_login_at, 'password_changed_at' => $acc->password_changed_at] : null,
            'semester' => $sem, 'gpa' => $all ? round(array_sum($all) / count($all), 2) : null,
            'semesters' => $semesters, 'conduct' => $conduct ? ['hk1' => $conduct->hk1, 'hk2' => $conduct->hk2, 'year' => $conduct->year_result] : null,
            'attendance' => ['year' => $att, 'last30' => $att30, 'recent' => $recent],
            'class_history' => $history, 'log' => $log,
        ]);
    }

    /* =========================================================  POST create */
    public function create(Request $r)
    {
        $st = $this->guard($r);
        $d = $r->validate([
            'full_name' => 'required|string|min:4|max:80', 'gender' => 'required|in:Nam,Nữ', 'birth_date' => 'required|date_format:Y-m-d|before:today',
            'class_id' => 'required|integer', 'phone' => 'nullable|regex:/^0\d{9}$/',
        ], ['full_name.required' => 'Vui lòng nhập họ tên.', 'birth_date.date_format' => 'Ngày sinh không hợp lệ.', 'phone.regex' => 'Số điện thoại gồm 10 chữ số, bắt đầu bằng 0.']);
        $name = trim(preg_replace('/\s+/u', ' ', $d['full_name']));
        if (count(explode(' ', $name)) < 2 || !preg_match('/^[\p{L}][\p{L}\s\'.\-]*$/u', $name)) return $this->fail('Họ và tên phải gồm ít nhất 2 từ, chỉ có chữ cái.', 422, ['full_name' => 'Họ tên không hợp lệ.']);

        $y = $this->year();
        $c = DB::selectOne('SELECT id, name, capacity, grade FROM sm_classes WHERE id = ? AND school_year_id = ?', [(int) $d['class_id'], $y['id']]);
        if (!$c) return $this->fail('Lớp không thuộc năm học hiện tại.', 422, ['class_id' => 'Lớp không hợp lệ.']);
        $n = (int) DB::selectOne('SELECT COUNT(*) n FROM sm_enrollments WHERE class_id = ? AND school_year_id = ?', [$c->id, $y['id']])->n;
        if ($n >= (int) $c->capacity) return $this->fail("Lớp {$c->name} đã đủ sĩ số ({$c->capacity}).", 422, ['class_id' => 'Lớp đã đủ sĩ số.']);

        $adm = (int) Carbon::parse($y['start'] ?: $this->now())->format('Y');
        $out = DB::transaction(function () use ($name, $d, $c, $y, $adm) {
            $pref = 'HS' . substr((string) $adm, 2, 2);
            $max = (int) DB::selectOne('SELECT COALESCE(MAX(CAST(SUBSTRING(code, 5) AS UNSIGNED)), 0) m FROM sm_students WHERE code LIKE ? FOR UPDATE', [$pref . '%'])->m;
            $code = $pref . str_pad((string) ($max + 1), 4, '0', STR_PAD_LEFT);
            $now = $this->stamp();
            $sid = DB::table('sm_students')->insertGetId(['code' => $code, 'full_name' => $name, 'gender' => $d['gender'], 'birth_date' => $d['birth_date'], 'admission_year' => $adm,
                'created_at' => $now, 'status' => 'active', 'class_id' => $c->id]);
            DB::table('sm_enrollments')->insert(['student_id' => $sid, 'school_year_id' => $y['id'], 'class_id' => $c->id]);
            DB::table('sm_accounts')->insert(['student_id' => $sid, 'username' => strtolower($code), 'email' => strtolower($code) . '@thpt.edu.vn',
                'password_hash' => password_hash(self::DEFAULT_PASSWORD, PASSWORD_BCRYPT), 'must_change_password' => 1, 'status' => 'active', 'failed_attempts' => 0]);
            if (!empty($d['phone'])) DB::table('sm_profile_requests')->insert(['student_id' => $sid, 'field_key' => 'phone', 'old_value' => null, 'new_value' => '(đã nhập khi tạo hồ sơ)', 'reason' => 'Tạo mới học sinh', 'status' => 'approved', 'created_at' => $now, 'reviewed_at' => $now]);
            return ['code' => $code, 'username' => strtolower($code)];
        });
        return $this->ok($out + ['class_name' => $c->name, 'default_password' => self::DEFAULT_PASSWORD], "Đã thêm học sinh {$out['code']} vào lớp {$c->name}.");
    }

    /* =========================================================  POST {code}/lock */
    public function lock(Request $r, string $code)
    {
        $st = $this->guard($r);
        $locked = (bool) $r->input('locked', true);
        $s = DB::selectOne('SELECT a.id, s.id sid FROM sm_students s JOIN sm_accounts a ON a.student_id = s.id WHERE s.code = ?', [strtoupper(trim($code))]);
        if (!$s) return $this->fail('Học sinh chưa có tài khoản.', 404);
        $this->setLock([(int) $s->id], $locked);
        $this->log((int) $s->sid, 'account', $locked ? 'Đang hoạt động' : 'Bị khóa', $locked ? 'Bị khóa' : 'Đang hoạt động', $locked ? 'Khóa tài khoản' : 'Mở khóa tài khoản', $st);
        return $this->ok(['locked' => $locked], $locked ? 'Đã khóa tài khoản học sinh.' : 'Đã mở khóa tài khoản học sinh.');
    }

    private function setLock(array $accIds, bool $locked): void
    {
        if (!$accIds) return;
        $in = implode(',', array_fill(0, count($accIds), '?'));
        DB::update("UPDATE sm_accounts SET status = ?, failed_attempts = 0, locked_until = NULL WHERE id IN ($in)", array_merge([$locked ? 'locked' : 'active'], $accIds));
        if ($locked) DB::delete("DELETE FROM sm_api_tokens WHERE account_id IN ($in)", $accIds);   // đăng xuất khỏi mọi thiết bị
    }

    private function log(int $sid, string $field, ?string $old, string $new, string $reason, array $staff): void
    {
        try {
            $now = $this->stamp();
            DB::table('sm_profile_requests')->insert(['student_id' => $sid, 'field_key' => $field, 'old_value' => $old, 'new_value' => mb_substr($new, 0, 255), 'reason' => $reason,
                'status' => 'approved', 'review_note' => 'Giáo vụ thao tác', 'created_at' => $now, 'reviewed_at' => $now, 'reviewed_by' => $staff['name'] ?? null]);
        } catch (\Throwable $e) { /* nhật ký không được làm hỏng thao tác chính */ }
    }

    /* =========================================================  POST {code}/transfer */
    public function transfer(Request $r, string $code)
    {
        $st = $this->guard($r);
        $to = (int) $r->input('class_id');
        $y = $this->year();
        $s = $this->find($code, $y['id']);
        if (!$s || !$s->enr_id) return $this->fail('Học sinh chưa được ghi danh lớp nào trong năm học hiện tại.', 404);
        $c = DB::selectOne('SELECT id, name, capacity FROM sm_classes WHERE id = ? AND school_year_id = ?', [$to, $y['id']]);
        if (!$c) return $this->fail('Lớp đích không hợp lệ.', 422, ['class_id' => 'Hãy chọn lớp trong năm học hiện tại.']);
        if ((int) $c->id === (int) $s->class_id) return $this->fail('Học sinh đã ở lớp này.', 422);
        $n = (int) DB::selectOne('SELECT COUNT(*) n FROM sm_enrollments WHERE class_id = ? AND school_year_id = ?', [$c->id, $y['id']])->n;
        if ($n >= (int) $c->capacity) return $this->fail("Lớp {$c->name} đã đủ sĩ số ({$c->capacity}).", 422, ['class_id' => 'Lớp đã đủ sĩ số.']);
        DB::transaction(function () use ($s, $c, $y) {
            DB::update('UPDATE sm_enrollments SET class_id = ? WHERE id = ?', [$c->id, $s->enr_id]);
            DB::update('UPDATE sm_students SET class_id = ? WHERE id = ?', [$c->id, $s->id]);
            DB::update('UPDATE sm_grades SET class_id = ? WHERE student_id = ? AND school_year_id = ?', [$c->id, $s->id, $y['id']]);
        });
        $this->log((int) $s->id, 'class', $s->class_name, $c->name, 'Chuyển lớp', $st);
        return $this->ok(['class_id' => (int) $c->id, 'class_name' => $c->name], "Đã chuyển {$s->full_name} từ lớp {$s->class_name} sang lớp {$c->name}.");
    }

    /* =========================================================  POST bulk */
    public function bulk(Request $r)
    {
        $st = $this->guard($r);
        $d = $r->validate(['action' => 'required|in:reset_password,lock,unlock', 'codes' => 'required|array|min:1|max:200', 'codes.*' => 'string|max:12']);
        $codes = array_values(array_unique(array_map(fn ($c) => strtoupper(trim($c)), $d['codes'])));
        $in = implode(',', array_fill(0, count($codes), '?'));
        $rows = DB::select("SELECT s.id sid, s.code, a.id acc FROM sm_students s JOIN sm_accounts a ON a.student_id = s.id WHERE s.code IN ($in)", $codes);
        if (!$rows) return $this->fail('Không có học sinh nào có tài khoản trong danh sách đã chọn.', 404);
        $ids = array_map(fn ($x) => (int) $x->acc, $rows);
        DB::transaction(function () use ($d, $ids, $rows, $st) {
            if ($d['action'] === 'reset_password') {
                $in = implode(',', array_fill(0, count($ids), '?'));
                DB::update("UPDATE sm_accounts SET password_hash = ?, must_change_password = 1, failed_attempts = 0, locked_until = NULL WHERE id IN ($in)", array_merge([password_hash(self::DEFAULT_PASSWORD, PASSWORD_BCRYPT)], $ids));
                DB::delete("DELETE FROM sm_api_tokens WHERE account_id IN ($in)", $ids);
            } else {
                $this->setLock($ids, $d['action'] === 'lock');
            }
            $label = ['reset_password' => 'Đặt lại mật khẩu hàng loạt', 'lock' => 'Khóa tài khoản hàng loạt', 'unlock' => 'Mở khóa tài khoản hàng loạt'][$d['action']];
            foreach ($rows as $x) $this->log((int) $x->sid, 'account', null, $label, $label, $st);
        });
        $skipped = count($codes) - count($rows);
        $msg = ['reset_password' => 'Đã đặt lại mật khẩu về mặc định', 'lock' => 'Đã khóa tài khoản', 'unlock' => 'Đã mở khóa tài khoản'][$d['action']] . " cho " . count($rows) . ' học sinh.' . ($skipped ? " Bỏ qua {$skipped} học sinh chưa có tài khoản." : '');
        return $this->ok(['done' => count($rows), 'skipped' => $skipped], $msg);
    }
}
