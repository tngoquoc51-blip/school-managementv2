<?php

namespace Modules\Payroll\Support;

use Illuminate\Support\Facades\DB;

/**
 * Nghiệp vụ Lương & Phụ cấp. Chỉ dùng SQL thật trên: sm_teachers, sm_subjects, sm_classes, sm_class_subjects, sm_timetable
 * (đọc) và các bảng sm_pay_* (ghi). Mọi số tiền là số nguyên đồng.
 */
class PayRepo
{
    public const STATUS = ['draft' => 'Nháp', 'calculated' => 'Đã tính', 'approved' => 'Đã duyệt', 'paid' => 'Đã chi'];
    public const METHODS = ['bank_transfer' => 'Chuyển khoản', 'cash' => 'Tiền mặt'];
    public const KINDS = ['fixed' => 'Số tiền cố định', 'coef' => 'Hệ số × lương cơ sở', 'percent' => '% lương + chức vụ'];

    /** Giá trị mặc định (khi bảng cấu hình chưa có khóa). */
    public const DEFAULTS = [
        'school_name' => 'Trường THPT', 'base_salary' => '2530000', 'std_days' => '22', 'quota_week' => '17', 'homeroom_reduce' => '4', 'weeks_per_month' => '4', 'ot_factor' => '1',
        'seniority_start' => '5', 'seniority_pct' => '5', 'seniority_step' => '1', 'preferential_pct' => '40',
        'bhxh' => '8', 'bhyt' => '1.5', 'bhtn' => '1', 'ins_cap_coef' => '20', 'emp_bhxh' => '17.5', 'emp_bhyt' => '3', 'emp_bhtn' => '1', 'emp_union' => '2',
        'personal_deduction' => '15500000', 'dependent_deduction' => '6200000', 'tax_brackets' => '[[10000000,5],[30000000,10],[60000000,20],[100000000,30],[null,35]]',
    ];

    public static function now(): string { return date('Y-m-d H:i:s'); }
    public static function n($v): int { return (int) round((float) $v); }
    public static function validMonth(string $m): bool { return (bool) preg_match('/^\d{4}-(0[1-9]|1[0-2])$/', $m); }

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

    public function log(string $actor, string $action, string $summary): void
    {
        try { DB::insert('INSERT INTO sm_pay_log (actor, action, summary, created_at) VALUES (?,?,?,?)', [mb_substr($actor, 0, 80), $action, mb_substr($summary, 0, 300), self::now()]); } catch (\Throwable $e) { /* chưa tạo bảng nhật ký */ }
    }

    public function logs(int $limit = 80): array
    {
        return $this->rows('SELECT id, actor, action, summary, created_at FROM sm_pay_log ORDER BY id DESC LIMIT ' . max(1, min(300, $limit)));
    }

    // ---------------------------------------------------------------- cấu hình
    public function settings(): array
    {
        $out = self::DEFAULTS;
        try { foreach ($this->rows('SELECT k, v FROM sm_pay_settings') as $r) $out[$r['k']] = $r['v']; } catch (\Throwable $e) {}
        return $out;
    }

    /** Cấu hình dạng số + biểu thuế đã giải mã. */
    public function cfg(): array
    {
        $s = $this->settings(); $c = [];
        foreach ($s as $k => $v) $c[$k] = is_numeric($v) ? (float) $v : $v;
        $b = json_decode((string) $s['tax_brackets'], true);
        $c['brackets'] = is_array($b) && $b ? $b : json_decode(self::DEFAULTS['tax_brackets'], true);
        return $c;
    }

    public function saveSettings(array $values, string $actor): array
    {
        $num = ['base_salary' => [500000, 20000000], 'std_days' => [1, 31], 'quota_week' => [1, 40], 'homeroom_reduce' => [0, 20], 'weeks_per_month' => [1, 5], 'ot_factor' => [0, 5],
            'seniority_start' => [0, 40], 'seniority_pct' => [0, 100], 'seniority_step' => [0, 20], 'preferential_pct' => [0, 100], 'bhxh' => [0, 30], 'bhyt' => [0, 30], 'bhtn' => [0, 30],
            'ins_cap_coef' => [1, 100], 'emp_bhxh' => [0, 40], 'emp_bhyt' => [0, 40], 'emp_bhtn' => [0, 40], 'emp_union' => [0, 10], 'personal_deduction' => [0, 200000000], 'dependent_deduction' => [0, 100000000]];
        $clean = [];
        foreach ($values as $k => $v) {
            if (! array_key_exists($k, self::DEFAULTS)) continue;
            $v = trim((string) $v);
            if (isset($num[$k])) {
                if (! is_numeric($v) || $v < $num[$k][0] || $v > $num[$k][1]) throw new \RuntimeException("Giá trị \"$k\" phải từ {$num[$k][0]} đến {$num[$k][1]}");
            } elseif ($k === 'tax_brackets') {
                $b = json_decode($v, true);
                if (! is_array($b) || ! $b) throw new \RuntimeException('Biểu thuế không hợp lệ (cần dạng [[10000000,5],[30000000,10],[null,35]])');
                $prev = 0;
                foreach ($b as $i => $row) {
                    if (! is_array($row) || count($row) !== 2 || ! is_numeric($row[1]) || $row[1] < 0 || $row[1] > 100) throw new \RuntimeException('Mỗi bậc thuế phải có dạng [mức trần, thuế suất %]');
                    $last = $i === count($b) - 1;
                    if ($last ? $row[0] !== null : (! is_numeric($row[0]) || $row[0] <= $prev)) throw new \RuntimeException('Mức trần các bậc phải tăng dần và bậc cuối là null');
                    if (! $last) $prev = $row[0];
                }
                $v = json_encode($b);
            } elseif ($k === 'school_name') {
                if ($v === '' || mb_strlen($v) > 120) throw new \RuntimeException('Tên trường không hợp lệ');
            }
            $clean[$k] = $v;
        }
        DB::transaction(function () use ($clean) {
            foreach ($clean as $k => $v) DB::statement('INSERT INTO sm_pay_settings (k, v) VALUES (?, ?) ON DUPLICATE KEY UPDATE v = VALUES(v)', [$k, $v]);
        });
        $this->log($actor, 'settings', 'Cập nhật cấu hình lương: ' . implode(', ', array_keys($clean)));
        return $this->settings();
    }

    // ---------------------------------------------------------------- năm học / tháng
    public function years(): array
    {
        return $this->rows('SELECT id, label, start_date, end_date, is_current FROM sm_school_years ORDER BY start_date DESC');
    }

    public function yearId($id): int
    {
        $id = (int) $id;
        if ($id && $this->val('SELECT id FROM sm_school_years WHERE id = ?', [$id])) return $id;
        $cur = $this->val('SELECT id FROM sm_school_years WHERE is_current = 1 ORDER BY start_date DESC LIMIT 1');
        return (int) ($cur ?: $this->val('SELECT id FROM sm_school_years ORDER BY start_date DESC LIMIT 1'));
    }

    /** Năm học chứa tháng (YYYY-MM); tháng hè / ngoài khoảng → năm học hiện tại. */
    public function yearForMonth(string $ym): int
    {
        $y = $this->val('SELECT id FROM sm_school_years WHERE start_date <= LAST_DAY(?) AND end_date >= ? ORDER BY start_date DESC LIMIT 1', [$ym . '-01', $ym . '-01'], 0);
        return (int) ($y ?: $this->yearId(0));
    }

    public function monthLabel(string $ym): string { return substr($ym, 5, 2) . '/' . substr($ym, 0, 4); }

    // ---------------------------------------------------------------- giáo viên + giờ dạy
    public function syncProfiles(): int
    {
        return (int) DB::affectingStatement('INSERT IGNORE INTO sm_pay_profiles (teacher_id) SELECT id FROM sm_teachers');
    }

    public function homerooms(int $year): array
    {
        $o = [];
        foreach ($this->rows('SELECT homeroom_teacher_id t, name FROM sm_classes WHERE school_year_id = ? AND homeroom_teacher_id IS NOT NULL', [$year]) as $r) $o[(int) $r['t']] = $r['name'];
        return $o;
    }

    /** Tiết dạy/tuần của từng giáo viên (thời khóa biểu thật) trong năm học. */
    public function periodsPerWeek(int $year): array
    {
        $o = [];
        foreach ($this->rows('SELECT cs.teacher_id t, COUNT(*) n, COUNT(DISTINCT cs.class_id) classes FROM sm_timetable tt JOIN sm_class_subjects cs ON cs.id = tt.class_subject_id JOIN sm_classes c ON c.id = cs.class_id WHERE c.school_year_id = ? GROUP BY cs.teacher_id', [$year]) as $r) $o[(int) $r['t']] = ['periods' => (int) $r['n'], 'classes' => (int) $r['classes']];
        return $o;
    }

    public function teaching(int $year): array
    {
        $cfg = $this->cfg(); $hr = $this->homerooms($year); $pw = $this->periodsPerWeek($year);
        $rows = $this->rows('SELECT t.id, t.code, t.full_name, s.name subject FROM sm_teachers t LEFT JOIN sm_subjects s ON s.id = t.main_subject_id ORDER BY s.sort_order, t.full_name');
        $items = []; $tot = ['teachers' => 0, 'periods' => 0, 'over' => 0, 'under' => 0];
        foreach ($rows as $t) {
            $id = (int) $t['id']; $home = $hr[$id] ?? null; $p = $pw[$id]['periods'] ?? 0;
            $quota = max(0, (int) $cfg['quota_week'] - ($home ? (int) $cfg['homeroom_reduce'] : 0));
            $items[] = ['teacher_id' => $id, 'code' => $t['code'], 'full_name' => $t['full_name'], 'subject' => $t['subject'], 'homeroom' => $home, 'classes' => $pw[$id]['classes'] ?? 0,
                'periods' => $p, 'quota' => $quota, 'diff' => $p - $quota];
            $tot['teachers']++; $tot['periods'] += $p; if ($p > $quota) $tot['over']++; elseif ($p < $quota) $tot['under']++;
        }
        return ['items' => $items, 'summary' => $tot, 'quota_week' => (int) $cfg['quota_week'], 'homeroom_reduce' => (int) $cfg['homeroom_reduce']];
    }

    public function staffList(int $year, array $f, int $page, int $per): array
    {
        $this->syncProfiles();
        $w = ['1=1']; $b = [];
        if (! empty($f['q'])) { $w[] = '(t.full_name LIKE ? OR t.code LIKE ?)'; $b[] = '%' . $f['q'] . '%'; $b[] = '%' . $f['q'] . '%'; }
        if (! empty($f['subject_id'])) { $w[] = 't.main_subject_id = ?'; $b[] = (int) $f['subject_id']; }
        if (($f['state'] ?? '') === 'unverified') $w[] = 'p.verified = 0';
        elseif (($f['state'] ?? '') === 'verified') $w[] = 'p.verified = 1';
        elseif (($f['state'] ?? '') === 'no_bank') $w[] = "(p.bank_no IS NULL OR p.bank_no = '')";
        elseif (($f['state'] ?? '') === 'inactive') $w[] = 'p.active = 0';
        $where = implode(' AND ', $w);
        $total = (int) $this->val("SELECT COUNT(*) FROM sm_teachers t JOIN sm_pay_profiles p ON p.teacher_id = t.id WHERE $where", $b);
        $off = ($page - 1) * $per;
        $items = $this->rows("SELECT t.id teacher_id, t.code, t.full_name, t.gender, s.name subject, p.rank_code, p.step, p.coefficient, p.seniority_years, p.position_coef, p.dependents, p.employment, p.bank_name, p.bank_no, p.verified, p.active, p.updated_at
            FROM sm_teachers t JOIN sm_pay_profiles p ON p.teacher_id = t.id LEFT JOIN sm_subjects s ON s.id = t.main_subject_id WHERE $where ORDER BY s.sort_order, t.full_name LIMIT $per OFFSET $off", $b);
        $hr = $this->homerooms($year); $cfg = $this->cfg();
        foreach ($items as &$i) {
            $i['teacher_id'] = (int) $i['teacher_id']; $i['coefficient'] = (float) $i['coefficient']; $i['position_coef'] = (float) $i['position_coef']; $i['verified'] = (bool) $i['verified']; $i['active'] = (bool) $i['active'];
            $i['homeroom'] = $hr[$i['teacher_id']] ?? null; $i['basic'] = self::n($i['coefficient'] * $cfg['base_salary']);
        }
        unset($i);
        $sum = $this->one('SELECT COUNT(*) total, SUM(p.verified = 0) unverified, SUM(p.bank_no IS NULL OR p.bank_no = \'\') no_bank, SUM(p.active = 0) inactive FROM sm_pay_profiles p') ?? [];
        return ['items' => $items, 'total' => $total, 'page' => $page, 'per_page' => $per, 'summary' => array_map('intval', $sum)];
    }

    public function staff(int $teacherId, int $year): ?array
    {
        $this->syncProfiles();
        $t = $this->one('SELECT t.id teacher_id, t.code, t.full_name, t.gender, s.name subject, p.* FROM sm_teachers t JOIN sm_pay_profiles p ON p.teacher_id = t.id LEFT JOIN sm_subjects s ON s.id = t.main_subject_id WHERE t.id = ?', [$teacherId]);
        if (! $t) return null;
        unset($t['id']);
        foreach (['coefficient', 'position_coef'] as $k) $t[$k] = (float) $t[$k];
        foreach (['verified', 'active'] as $k) $t[$k] = (bool) $t[$k];
        $t['teacher_id'] = (int) $t['teacher_id'];
        $t['homeroom'] = $this->homerooms($year)[$teacherId] ?? null;
        $t['allowances'] = $this->rows('SELECT pa.type_id, pa.value, a.code, a.name, a.kind, a.amount default_amount FROM sm_pay_profile_allowances pa JOIN sm_pay_allowance_types a ON a.id = pa.type_id WHERE pa.teacher_id = ? ORDER BY a.id', [$teacherId]);
        foreach ($t['allowances'] as &$a) { $a['type_id'] = (int) $a['type_id']; $a['value'] = $a['value'] === null ? null : (float) $a['value']; $a['default_amount'] = (float) $a['default_amount']; }
        unset($a);
        $t['teaching'] = (function () use ($teacherId, $year) { foreach ($this->teaching($year)['items'] as $r) if ($r['teacher_id'] === $teacherId) return $r; return null; })();
        $t['history'] = $this->rows('SELECT s.id slip_id, p.month, p.status period_status, s.gross, s.net, s.status FROM sm_pay_slips s JOIN sm_pay_periods p ON p.id = s.period_id WHERE s.teacher_id = ? ORDER BY p.month DESC LIMIT 12', [$teacherId]);
        return $t;
    }

    public function saveStaff(int $teacherId, array $in, string $actor): void
    {
        if (! $this->one('SELECT id FROM sm_teachers WHERE id = ?', [$teacherId])) throw new \RuntimeException('Không tìm thấy giáo viên');
        $this->syncProfiles();
        $types = array_column($this->rows('SELECT id FROM sm_pay_allowance_types'), 'id');
        $al = [];
        foreach (($in['allowances'] ?? []) as $a) {
            $tid = (int) ($a['type_id'] ?? 0);
            if (! in_array($tid, array_map('intval', $types), true)) throw new \RuntimeException('Loại phụ cấp không tồn tại');
            if (isset($al[$tid])) throw new \RuntimeException('Một loại phụ cấp bị chọn hai lần');
            $v = $a['value'] ?? null;
            if ($v !== null && $v !== '' && (! is_numeric($v) || $v < 0)) throw new \RuntimeException('Giá trị phụ cấp không hợp lệ');
            $al[$tid] = ($v === null || $v === '') ? null : (float) $v;
        }
        DB::transaction(function () use ($teacherId, $in, $al, $actor) {
            DB::update('UPDATE sm_pay_profiles SET rank_code = ?, step = ?, coefficient = ?, seniority_years = ?, position_coef = ?, dependents = ?, employment = ?, bank_name = ?, bank_no = ?, active = ?, note = ?, verified = 1, updated_by = ?, updated_at = ? WHERE teacher_id = ?', [
                trim($in['rank_code']), (int) $in['step'], round((float) $in['coefficient'], 2), (int) $in['seniority_years'], round((float) ($in['position_coef'] ?? 0), 2), (int) ($in['dependents'] ?? 0),
                $in['employment'], ($in['bank_name'] ?? '') !== '' ? trim($in['bank_name']) : null, ($in['bank_no'] ?? '') !== '' ? preg_replace('/\s+/', '', $in['bank_no']) : null,
                ! empty($in['active']) ? 1 : 0, ($in['note'] ?? '') !== '' ? trim($in['note']) : null, mb_substr($actor, 0, 80), self::now(), $teacherId]);
            DB::delete('DELETE FROM sm_pay_profile_allowances WHERE teacher_id = ?', [$teacherId]);
            foreach ($al as $tid => $v) DB::insert('INSERT INTO sm_pay_profile_allowances (teacher_id, type_id, value) VALUES (?,?,?)', [$teacherId, $tid, $v]);
        });
        $this->log($actor, 'profile', 'Cập nhật hồ sơ lương GV ' . $this->val('SELECT full_name FROM sm_teachers WHERE id = ?', [$teacherId], '#' . $teacherId));
    }

    public function verifyStaff(array $ids, string $actor): int
    {
        $ids = array_values(array_filter(array_map('intval', $ids)));
        if (! $ids) throw new \RuntimeException('Chưa chọn giáo viên');
        $in = implode(',', array_fill(0, count($ids), '?'));
        $c = DB::update("UPDATE sm_pay_profiles SET verified = 1, updated_by = ?, updated_at = ? WHERE teacher_id IN ($in)", array_merge([mb_substr($actor, 0, 80), self::now()], $ids));
        $this->log($actor, 'verify', "Xác nhận đã đối chiếu hồ sơ lương của $c giáo viên");
        return $c;
    }

    // ---------------------------------------------------------------- loại phụ cấp
    public function allowanceTypes(): array
    {
        $rows = $this->rows('SELECT a.*, (SELECT COUNT(*) FROM sm_pay_profile_allowances pa WHERE pa.type_id = a.id) used FROM sm_pay_allowance_types a ORDER BY a.active DESC, a.id');
        foreach ($rows as &$r) { $r['id'] = (int) $r['id']; $r['amount'] = (float) $r['amount']; $r['taxable'] = (bool) $r['taxable']; $r['auto_homeroom'] = (bool) $r['auto_homeroom']; $r['active'] = (bool) $r['active']; $r['used'] = (int) $r['used']; }
        return $rows;
    }

    public function saveType(?int $id, array $in, string $actor): int
    {
        $code = strtoupper(trim($in['code']));
        if ($this->one('SELECT id FROM sm_pay_allowance_types WHERE code = ? AND id <> ?', [$code, (int) $id])) throw new \RuntimeException('Mã phụ cấp đã tồn tại');
        $vals = [trim($in['name']), $in['kind'], round((float) $in['amount'], 2), ! empty($in['taxable']) ? 1 : 0, ! empty($in['auto_homeroom']) ? 1 : 0, ! empty($in['active']) ? 1 : 0, ($in['note'] ?? '') !== '' ? trim($in['note']) : null];
        if ($id) {
            if (! $this->one('SELECT id FROM sm_pay_allowance_types WHERE id = ?', [$id])) throw new \RuntimeException('Không tìm thấy loại phụ cấp');
            DB::update('UPDATE sm_pay_allowance_types SET code = ?, name = ?, kind = ?, amount = ?, taxable = ?, auto_homeroom = ?, active = ?, note = ? WHERE id = ?', array_merge([$code], $vals, [$id]));
            $this->log($actor, 'allowance', "Sửa loại phụ cấp $code");
            return $id;
        }
        DB::insert('INSERT INTO sm_pay_allowance_types (code, name, kind, amount, taxable, auto_homeroom, active, note) VALUES (?,?,?,?,?,?,?,?)', array_merge([$code], $vals));
        $id = (int) DB::getPdo()->lastInsertId();
        $this->log($actor, 'allowance', "Thêm loại phụ cấp $code");
        return $id;
    }

    public function deleteType(int $id, string $actor): void
    {
        $t = $this->one('SELECT code FROM sm_pay_allowance_types WHERE id = ?', [$id]);
        if (! $t) throw new \RuntimeException('Không tìm thấy loại phụ cấp');
        if ((int) $this->val('SELECT COUNT(*) FROM sm_pay_profile_allowances WHERE type_id = ?', [$id]) > 0) throw new \RuntimeException('Loại phụ cấp đang được gán cho giáo viên. Hãy tắt kích hoạt thay vì xóa.');
        DB::delete('DELETE FROM sm_pay_allowance_types WHERE id = ?', [$id]);
        $this->log($actor, 'allowance', "Xóa loại phụ cấp {$t['code']}");
    }

    // ---------------------------------------------------------------- điều chỉnh + chấm công (khóa khi kỳ đã duyệt)
    public function monthLocked(string $ym): bool
    {
        return in_array($this->val('SELECT status FROM sm_pay_periods WHERE month = ?', [$ym], ''), ['approved', 'paid'], true);
    }

    private function assertOpen(string $ym): void
    {
        if (! self::validMonth($ym)) throw new \RuntimeException('Tháng không hợp lệ (YYYY-MM)');
        if ($this->monthLocked($ym)) throw new \RuntimeException('Bảng lương tháng ' . $this->monthLabel($ym) . ' đã được duyệt. Hãy nhờ Hiệu trưởng mở lại trước khi sửa.');
    }

    public function adjustments(string $ym): array
    {
        $rows = $this->rows('SELECT a.id, a.month, a.teacher_id, t.code, t.full_name, a.kind, a.name, a.amount, a.taxable, a.note, a.created_by, a.created_at FROM sm_pay_adjustments a JOIN sm_teachers t ON t.id = a.teacher_id WHERE a.month = ? ORDER BY a.id DESC', [$ym]);
        $bonus = 0; $ded = 0;
        foreach ($rows as &$r) { $r['id'] = (int) $r['id']; $r['teacher_id'] = (int) $r['teacher_id']; $r['amount'] = (int) $r['amount']; $r['taxable'] = (bool) $r['taxable']; if ($r['kind'] === 'bonus') $bonus += $r['amount']; else $ded += $r['amount']; }
        unset($r);
        return ['items' => $rows, 'bonus' => $bonus, 'deduct' => $ded, 'locked' => $this->monthLocked($ym)];
    }

    public function addAdjustment(array $in, string $actor): int
    {
        $this->assertOpen($in['month']);
        $t = $this->one('SELECT t.full_name, p.active FROM sm_teachers t LEFT JOIN sm_pay_profiles p ON p.teacher_id = t.id WHERE t.id = ?', [$in['teacher_id']]);
        if (! $t) throw new \RuntimeException('Không tìm thấy giáo viên');
        DB::insert('INSERT INTO sm_pay_adjustments (month, teacher_id, kind, name, amount, taxable, note, created_by, created_at) VALUES (?,?,?,?,?,?,?,?,?)', [
            $in['month'], (int) $in['teacher_id'], $in['kind'], trim($in['name']), (int) $in['amount'], $in['kind'] === 'bonus' && ! empty($in['taxable']) ? 1 : 0, ($in['note'] ?? '') !== '' ? trim($in['note']) : null, mb_substr($actor, 0, 80), self::now()]);
        $id = (int) DB::getPdo()->lastInsertId();
        $this->log($actor, 'adjust', ($in['kind'] === 'bonus' ? 'Thưởng/cộng thêm ' : 'Khấu trừ ') . number_format((int) $in['amount'], 0, ',', '.') . 'đ cho ' . $t['full_name'] . ' (' . $this->monthLabel($in['month']) . ')');
        return $id;
    }

    public function deleteAdjustment(int $id, string $actor): void
    {
        $a = $this->one('SELECT month, name FROM sm_pay_adjustments WHERE id = ?', [$id]);
        if (! $a) throw new \RuntimeException('Không tìm thấy khoản điều chỉnh');
        $this->assertOpen($a['month']);
        DB::delete('DELETE FROM sm_pay_adjustments WHERE id = ?', [$id]);
        $this->log($actor, 'adjust', 'Xóa khoản điều chỉnh "' . $a['name'] . '" (' . $this->monthLabel($a['month']) . ')');
    }

    public function timekeeping(string $ym): array
    {
        $std = (float) $this->cfg()['std_days'];
        $rows = $this->rows('SELECT t.id teacher_id, t.code, t.full_name, s.name subject, COALESCE(k.unpaid_days, 0) unpaid_days, k.note FROM sm_teachers t JOIN sm_pay_profiles p ON p.teacher_id = t.id AND p.active = 1 LEFT JOIN sm_subjects s ON s.id = t.main_subject_id LEFT JOIN sm_pay_timekeeping k ON k.teacher_id = t.id AND k.month = ? ORDER BY s.sort_order, t.full_name', [$ym]);
        foreach ($rows as &$r) { $r['teacher_id'] = (int) $r['teacher_id']; $r['unpaid_days'] = (float) $r['unpaid_days']; }
        unset($r);
        return ['items' => $rows, 'std_days' => $std, 'locked' => $this->monthLocked($ym)];
    }

    public function saveTimekeeping(string $ym, array $items, string $actor): int
    {
        $this->assertOpen($ym);
        $std = (float) $this->cfg()['std_days']; $n = 0;
        DB::transaction(function () use ($ym, $items, $std, $actor, &$n) {
            foreach ($items as $it) {
                $tid = (int) ($it['teacher_id'] ?? 0); $d = (float) ($it['unpaid_days'] ?? 0);
                if ($d < 0 || $d > $std || fmod($d * 2, 1) !== 0.0) throw new \RuntimeException("Số ngày nghỉ không lương phải từ 0 đến $std (bội của 0,5)");
                if (! $this->one('SELECT id FROM sm_teachers WHERE id = ?', [$tid])) throw new \RuntimeException('Giáo viên không tồn tại');
                if ($d == 0.0) { DB::delete('DELETE FROM sm_pay_timekeeping WHERE month = ? AND teacher_id = ?', [$ym, $tid]); continue; }
                DB::statement('INSERT INTO sm_pay_timekeeping (month, teacher_id, unpaid_days, note, updated_by, updated_at) VALUES (?,?,?,?,?,?) ON DUPLICATE KEY UPDATE unpaid_days = VALUES(unpaid_days), note = VALUES(note), updated_by = VALUES(updated_by), updated_at = VALUES(updated_at)',
                    [$ym, $tid, $d, ($it['note'] ?? '') !== '' ? mb_substr(trim($it['note']), 0, 200) : null, mb_substr($actor, 0, 80), self::now()]);
                $n++;
            }
        });
        $this->log($actor, 'timekeeping', "Lưu chấm công tháng {$this->monthLabel($ym)}: $n giáo viên có ngày nghỉ không lương");
        return $n;
    }

    // ---------------------------------------------------------------- công thức tính lương
    public static function tax(int $taxable, array $brackets): int
    {
        $tax = 0.0; $prev = 0;
        foreach ($brackets as $b) {
            $cap = $b[0] === null ? PHP_INT_MAX : (int) $b[0];
            if ($taxable > $prev) $tax += (min($taxable, $cap) - $prev) * ((float) $b[1] / 100);
            if ($taxable <= $cap) break;
            $prev = $cap;
        }
        return self::n($tax);
    }

    /**
     * Tính 1 phiếu lương. $c = ['p' hồ sơ, 'home' bool, 'teach' tiết/tuần, 'unpaid' ngày, 'allow' [loại phụ cấp áp dụng], 'adj' [điều chỉnh]].
     */
    public function compute(array $c, array $cfg): array
    {
        $p = $c['p']; $base = (int) $cfg['base_salary']; $std = max(1.0, (float) $cfg['std_days']);
        $unpaid = min($std, max(0.0, (float) $c['unpaid'])); $f = ($std - $unpaid) / $std;
        $fullBasic = (float) $p['coefficient'] * $base; $fullPos = (float) $p['position_coef'] * $base;
        $years = (int) $p['seniority_years']; $senPct = $years >= $cfg['seniority_start'] ? $cfg['seniority_pct'] + ($years - $cfg['seniority_start']) * $cfg['seniority_step'] : 0.0;
        $fullSen = ($fullBasic + $fullPos) * $senPct / 100; $fullPref = ($fullBasic + $fullPos + $fullSen) * $cfg['preferential_pct'] / 100;
        $basic = self::n($fullBasic * $f); $pos = self::n($fullPos * $f); $sen = self::n($fullSen * $f); $pref = self::n($fullPref * $f);

        $lines = [['income', 'Lương theo hệ số ' . rtrim(rtrim(number_format((float) $p['coefficient'], 2, ',', ''), '0'), ',') . ' × lương cơ sở', $basic]];
        if ($pos) $lines[] = ['income', 'Phụ cấp chức vụ (hệ số ' . rtrim(rtrim(number_format((float) $p['position_coef'], 2, ',', ''), '0'), ',') . ')', $pos];
        if ($sen) $lines[] = ['income', 'Phụ cấp thâm niên nhà giáo (' . rtrim(rtrim(number_format($senPct, 2, ',', ''), '0'), ',') . '%, ' . $years . ' năm)', $sen];
        if ($pref) $lines[] = ['income', 'Phụ cấp ưu đãi theo nghề (' . rtrim(rtrim(number_format((float) $cfg['preferential_pct'], 2, ',', ''), '0'), ',') . '%)', $pref];

        $allowTaxable = 0; $allowFree = 0; $allowSum = 0;
        foreach ($c['allow'] as $a) {
            $v = (float) $a['value'];
            $amt = $a['kind'] === 'coef' ? $v * $base : ($a['kind'] === 'percent' ? ($fullBasic + $fullPos) * $v / 100 : $v);
            $amt = self::n($amt * $f);
            if ($amt <= 0) continue;
            $allowSum += $amt; if ($a['taxable']) $allowTaxable += $amt; else $allowFree += $amt;
            $lines[] = ['income', $a['name'] . ($a['taxable'] ? '' : ' (không chịu thuế)'), $amt];
        }

        $quotaStd = (int) $cfg['quota_week']; $quota = max(0, $quotaStd - ($c['home'] ? (int) $cfg['homeroom_reduce'] : 0));
        $over = max(0, (int) $c['teach'] - $quota); $otPeriods = round($over * $cfg['weeks_per_month'], 2);
        $rate = $quotaStd > 0 ? ($fullBasic + $fullPos + $fullSen + $fullPref) * 12 / (52 * $quotaStd) * $cfg['ot_factor'] : 0;
        $otPay = self::n($otPeriods * $rate);
        if ($otPay) $lines[] = ['income', 'Tiền dạy vượt giờ (' . rtrim(rtrim(number_format($otPeriods, 2, ',', ''), '0'), ',') . ' tiết/tháng × ' . number_format(self::n($rate), 0, ',', '.') . 'đ)', $otPay];

        $bonus = 0; $bonusTaxable = 0; $ded = 0; $dedLines = [];
        foreach ($c['adj'] as $a) {
            $amt = (int) $a['amount'];
            if ($a['kind'] === 'bonus') { $bonus += $amt; if ($a['taxable']) $bonusTaxable += $amt; $lines[] = ['income', $a['name'] . ($a['taxable'] ? '' : ' (không chịu thuế)'), $amt]; }
            else { $ded += $amt; $dedLines[] = ['deduction', $a['name'], $amt]; }
        }

        $gross = $basic + $pos + $sen + $pref + $allowSum + $otPay + $bonus;
        $insured = min($basic + $pos + $sen, self::n($cfg['ins_cap_coef'] * $base));
        $bhxh = self::n($insured * $cfg['bhxh'] / 100); $bhyt = self::n($insured * $cfg['bhyt'] / 100); $bhtn = self::n($insured * $cfg['bhtn'] / 100);
        $deps = (int) $p['dependents'];
        $taxableGross = $gross - $allowFree - ($bonus - $bonusTaxable);
        $taxable = max(0, $taxableGross - $bhxh - $bhyt - $bhtn - (int) $cfg['personal_deduction'] - $deps * (int) $cfg['dependent_deduction']);
        $pit = self::tax($taxable, $cfg['brackets']);
        $net = $gross - $bhxh - $bhyt - $bhtn - $pit - $ded;

        $lines[] = ['insurance', 'BHXH ' . $cfg['bhxh'] . '%', $bhxh]; $lines[] = ['insurance', 'BHYT ' . $cfg['bhyt'] . '%', $bhyt]; $lines[] = ['insurance', 'BHTN ' . $cfg['bhtn'] . '%', $bhtn];
        $lines[] = ['tax', 'Thuế thu nhập cá nhân', $pit];
        foreach ($dedLines as $d) $lines[] = $d;

        return ['coefficient' => (float) $p['coefficient'], 'base_salary' => $base, 'std_days' => $std, 'unpaid_days' => $unpaid, 'basic' => $basic, 'position_amt' => $pos, 'seniority_amt' => $sen, 'preferential_amt' => $pref,
            'allowance_amt' => $allowSum, 'teach_periods' => (int) $c['teach'], 'quota_periods' => $quota, 'ot_periods' => $otPeriods, 'ot_pay' => $otPay, 'bonus' => $bonus, 'gross' => $gross, 'insured_base' => $insured,
            'bhxh' => $bhxh, 'bhyt' => $bhyt, 'bhtn' => $bhtn, 'dependents' => $deps, 'taxable_income' => $taxable, 'pit' => $pit, 'other_deduct' => $ded, 'net' => $net, 'lines' => $lines];
    }

    // ---------------------------------------------------------------- kỳ lương
    public function periods(): array
    {
        $rows = $this->rows("SELECT p.id, p.month, p.school_year_id, p.status, p.calculated_at, p.approved_by, p.approved_at, p.paid_at, p.created_by, p.created_at,
            COUNT(s.id) headcount, COALESCE(SUM(s.gross),0) gross, COALESCE(SUM(s.net),0) net, COALESCE(SUM(s.bhxh+s.bhyt+s.bhtn),0) insurance, COALESCE(SUM(s.pit),0) pit, COALESCE(SUM(s.status='paid'),0) paid_count
            FROM sm_pay_periods p LEFT JOIN sm_pay_slips s ON s.period_id = p.id GROUP BY p.id ORDER BY p.month DESC");
        foreach ($rows as &$r) foreach (['id', 'school_year_id', 'headcount', 'gross', 'net', 'insurance', 'pit', 'paid_count'] as $k) $r[$k] = (int) $r[$k];
        return $rows;
    }

    public function period(int $id): ?array
    {
        foreach ($this->periods() as $p) if ($p['id'] === $id) return $p;
        return null;
    }

    public function createPeriod(string $ym, string $actor): int
    {
        if (! self::validMonth($ym)) throw new \RuntimeException('Tháng không hợp lệ');
        if ($ym > date('Y-m', strtotime('+1 month'))) throw new \RuntimeException('Chưa thể tạo bảng lương cho tháng xa hơn tháng sau');
        if ($ym < date('Y-m', strtotime('-24 months'))) throw new \RuntimeException('Chỉ tạo bảng lương trong vòng 24 tháng gần đây');
        if ($this->one('SELECT id FROM sm_pay_periods WHERE month = ?', [$ym])) throw new \RuntimeException('Bảng lương tháng ' . $this->monthLabel($ym) . ' đã tồn tại');
        DB::insert('INSERT INTO sm_pay_periods (month, school_year_id, status, created_by, created_at) VALUES (?,?,?,?,?)', [$ym, $this->yearForMonth($ym), 'draft', mb_substr($actor, 0, 80), self::now()]);
        $id = (int) DB::getPdo()->lastInsertId(); // lấy trước khi ghi nhật ký (nhật ký cũng là INSERT)
        $this->log($actor, 'period', 'Tạo bảng lương tháng ' . $this->monthLabel($ym));
        return $id;
    }

    public function deletePeriod(int $id, string $actor): void
    {
        $p = $this->period($id);
        if (! $p) throw new \RuntimeException('Không tìm thấy bảng lương');
        if (in_array($p['status'], ['approved', 'paid'], true)) throw new \RuntimeException('Bảng lương đã duyệt hoặc đã chi, không thể xóa');
        DB::delete('DELETE FROM sm_pay_periods WHERE id = ?', [$id]);
        $this->log($actor, 'period', 'Xóa bảng lương tháng ' . $this->monthLabel($p['month']));
    }

    /** Tính (hoặc tính lại) toàn bộ phiếu lương của kỳ. */
    public function calculate(int $id, string $actor): array
    {
        $p = $this->period($id);
        if (! $p) throw new \RuntimeException('Không tìm thấy bảng lương');
        if (in_array($p['status'], ['approved', 'paid'], true)) throw new \RuntimeException('Bảng lương đã được duyệt. Hãy nhờ Hiệu trưởng mở lại để tính lại.');
        $this->syncProfiles();
        $cfg = $this->cfg(); $ym = $p['month']; $year = (int) $p['school_year_id'];
        $teachers = $this->rows('SELECT t.id, t.full_name, p.* FROM sm_teachers t JOIN sm_pay_profiles p ON p.teacher_id = t.id WHERE p.active = 1 ORDER BY t.id');
        if (! $teachers) throw new \RuntimeException('Chưa có giáo viên nào đang hưởng lương');
        $hr = $this->homerooms($year); $pw = $this->periodsPerWeek($year);
        $tk = []; foreach ($this->rows('SELECT teacher_id, unpaid_days FROM sm_pay_timekeeping WHERE month = ?', [$ym]) as $r) $tk[(int) $r['teacher_id']] = (float) $r['unpaid_days'];
        $adj = []; foreach ($this->rows('SELECT teacher_id, kind, name, amount, taxable FROM sm_pay_adjustments WHERE month = ? ORDER BY id', [$ym]) as $r) $adj[(int) $r['teacher_id']][] = $r;
        $types = $this->rows('SELECT * FROM sm_pay_allowance_types WHERE active = 1');
        $assign = []; foreach ($this->rows('SELECT teacher_id, type_id, value FROM sm_pay_profile_allowances') as $r) $assign[(int) $r['teacher_id']][(int) $r['type_id']] = $r['value'];

        $warn = ['unverified' => 0, 'no_bank' => 0]; $tot = ['gross' => 0, 'net' => 0];
        DB::transaction(function () use ($id, $teachers, $cfg, $hr, $pw, $tk, $adj, $types, $assign, &$warn, &$tot) {
            DB::delete('DELETE FROM sm_pay_slips WHERE period_id = ?', [$id]);
            foreach ($teachers as $t) {
                $tid = (int) $t['teacher_id']; $allow = [];
                foreach ($types as $ty) {
                    $has = array_key_exists((int) $ty['id'], $assign[$tid] ?? []);
                    if (! $has && ! ($ty['auto_homeroom'] && isset($hr[$tid]))) continue;
                    $v = $has && $assign[$tid][(int) $ty['id']] !== null ? $assign[$tid][(int) $ty['id']] : $ty['amount'];
                    $allow[] = ['name' => $ty['name'], 'kind' => $ty['kind'], 'value' => $v, 'taxable' => (bool) $ty['taxable']];
                }
                $r = $this->compute(['p' => $t, 'home' => isset($hr[$tid]), 'teach' => $pw[$tid]['periods'] ?? 0, 'unpaid' => $tk[$tid] ?? 0, 'allow' => $allow, 'adj' => $adj[$tid] ?? []], $cfg);
                $lines = $r['lines']; unset($r['lines']);
                $cols = array_merge(['period_id' => $id, 'teacher_id' => $tid], $r);
                DB::insert('INSERT INTO sm_pay_slips (' . implode(',', array_keys($cols)) . ') VALUES (' . implode(',', array_fill(0, count($cols), '?')) . ')', array_values($cols));
                $sid = (int) DB::getPdo()->lastInsertId();
                foreach ($lines as $i => $l) DB::insert('INSERT INTO sm_pay_slip_lines (slip_id, kind, name, amount, sort) VALUES (?,?,?,?,?)', [$sid, $l[0], mb_substr($l[1], 0, 150), $l[2], $i]);
                if (! $t['verified']) $warn['unverified']++;
                if (! $t['bank_no']) $warn['no_bank']++;
                $tot['gross'] += $r['gross']; $tot['net'] += $r['net'];
            }
            DB::update("UPDATE sm_pay_periods SET status = 'calculated', calculated_at = ? WHERE id = ?", [self::now(), $id]);
        });
        $this->log($actor, 'calculate', 'Tính bảng lương tháng ' . $this->monthLabel($ym) . ': ' . count($teachers) . ' giáo viên, thực lĩnh ' . number_format($tot['net'], 0, ',', '.') . 'đ');
        return ['headcount' => count($teachers), 'gross' => $tot['gross'], 'net' => $tot['net'], 'warnings' => $warn];
    }

    public function approve(int $id, string $actor): void
    {
        $p = $this->period($id);
        if (! $p) throw new \RuntimeException('Không tìm thấy bảng lương');
        if ($p['status'] !== 'calculated') throw new \RuntimeException($p['status'] === 'draft' ? 'Bảng lương chưa được tính' : 'Bảng lương đã được duyệt');
        if ($p['headcount'] < 1) throw new \RuntimeException('Bảng lương chưa có phiếu nào');
        DB::update("UPDATE sm_pay_periods SET status = 'approved', approved_by = ?, approved_at = ? WHERE id = ?", [mb_substr($actor, 0, 80), self::now(), $id]);
        $this->log($actor, 'approve', 'Duyệt bảng lương tháng ' . $this->monthLabel($p['month']));
    }

    public function reopen(int $id, string $reason, string $actor): void
    {
        $p = $this->period($id);
        if (! $p) throw new \RuntimeException('Không tìm thấy bảng lương');
        if ($p['status'] !== 'approved') throw new \RuntimeException($p['status'] === 'paid' ? 'Bảng lương đã chi, không thể mở lại' : 'Bảng lương chưa ở trạng thái đã duyệt');
        if ($p['paid_count'] > 0) throw new \RuntimeException('Đã có phiếu được chi, không thể mở lại');
        DB::update("UPDATE sm_pay_periods SET status = 'calculated', approved_by = NULL, approved_at = NULL WHERE id = ?", [$id]);
        $this->log($actor, 'reopen', 'Mở lại bảng lương tháng ' . $this->monthLabel($p['month']) . ': ' . $reason);
    }

    private function refreshPaid(int $periodId): void
    {
        $r = $this->one("SELECT COUNT(*) c, SUM(status='paid') p FROM sm_pay_slips WHERE period_id = ?", [$periodId]) ?? ['c' => 0, 'p' => 0];
        if ((int) $r['c'] > 0 && (int) $r['c'] === (int) $r['p']) DB::update("UPDATE sm_pay_periods SET status = 'paid', paid_at = ? WHERE id = ?", [self::now(), $periodId]);
    }

    public function paySlip(int $slipId, string $method, string $ref, string $actor): void
    {
        $s = $this->one('SELECT s.id, s.period_id, s.status, s.net, t.full_name, p.status pstatus, p.month FROM sm_pay_slips s JOIN sm_pay_periods p ON p.id = s.period_id JOIN sm_teachers t ON t.id = s.teacher_id WHERE s.id = ?', [$slipId]);
        if (! $s) throw new \RuntimeException('Không tìm thấy phiếu lương');
        if ($s['pstatus'] !== 'approved') throw new \RuntimeException('Chỉ chi lương khi bảng lương đã được Hiệu trưởng duyệt');
        if ($s['status'] === 'paid') throw new \RuntimeException('Phiếu lương này đã chi');
        if (! isset(self::METHODS[$method])) throw new \RuntimeException('Hình thức chi không hợp lệ');
        DB::update("UPDATE sm_pay_slips SET status = 'paid', paid_at = ?, paid_method = ?, paid_ref = ? WHERE id = ?", [self::now(), $method, $ref !== '' ? mb_substr($ref, 0, 60) : null, $slipId]);
        $this->refreshPaid((int) $s['period_id']);
        $this->log($actor, 'pay', 'Chi lương ' . $this->monthLabel($s['month']) . ' cho ' . $s['full_name'] . ': ' . number_format((int) $s['net'], 0, ',', '.') . 'đ (' . self::METHODS[$method] . ')');
    }

    public function payAll(int $periodId, string $method, string $ref, string $actor): int
    {
        $p = $this->period($periodId);
        if (! $p) throw new \RuntimeException('Không tìm thấy bảng lương');
        if ($p['status'] !== 'approved') throw new \RuntimeException('Chỉ chi lương khi bảng lương đã được Hiệu trưởng duyệt');
        if (! isset(self::METHODS[$method])) throw new \RuntimeException('Hình thức chi không hợp lệ');
        $n = DB::update("UPDATE sm_pay_slips SET status = 'paid', paid_at = ?, paid_method = ?, paid_ref = ? WHERE period_id = ? AND status <> 'paid'", [self::now(), $method, $ref !== '' ? mb_substr($ref, 0, 60) : null, $periodId]);
        $this->refreshPaid($periodId);
        $this->log($actor, 'pay', 'Chi lương hàng loạt tháng ' . $this->monthLabel($p['month']) . ": $n phiếu (" . self::METHODS[$method] . ')');
        return $n;
    }

    // ---------------------------------------------------------------- phiếu lương
    public function slips(int $periodId, array $f, int $page, int $per): array
    {
        $w = ['s.period_id = ?']; $b = [$periodId];
        if (! empty($f['q'])) { $w[] = '(t.full_name LIKE ? OR t.code LIKE ?)'; $b[] = '%' . $f['q'] . '%'; $b[] = '%' . $f['q'] . '%'; }
        if (! empty($f['subject_id'])) { $w[] = 't.main_subject_id = ?'; $b[] = (int) $f['subject_id']; }
        if (in_array($f['status'] ?? '', ['calculated', 'paid'], true)) { $w[] = 's.status = ?'; $b[] = $f['status']; }
        $where = implode(' AND ', $w);
        $sum = $this->one("SELECT COUNT(*) c, COALESCE(SUM(s.gross),0) gross, COALESCE(SUM(s.net),0) net, COALESCE(SUM(s.bhxh+s.bhyt+s.bhtn),0) insurance, COALESCE(SUM(s.pit),0) pit FROM sm_pay_slips s JOIN sm_teachers t ON t.id = s.teacher_id WHERE $where", $b) ?? [];
        $off = ($page - 1) * $per;
        $items = $this->rows("SELECT s.id, s.teacher_id, t.code, t.full_name, sb.name subject, s.coefficient, s.gross, s.bhxh + s.bhyt + s.bhtn insurance, s.pit, s.other_deduct, s.net, s.ot_pay, s.unpaid_days, s.status, s.paid_at, pr.bank_no
            FROM sm_pay_slips s JOIN sm_teachers t ON t.id = s.teacher_id LEFT JOIN sm_subjects sb ON sb.id = t.main_subject_id LEFT JOIN sm_pay_profiles pr ON pr.teacher_id = t.id WHERE $where ORDER BY sb.sort_order, t.full_name LIMIT $per OFFSET $off", $b);
        foreach ($items as &$i) foreach (['id', 'teacher_id', 'gross', 'insurance', 'pit', 'other_deduct', 'net', 'ot_pay'] as $k) $i[$k] = (int) $i[$k];
        unset($i);
        return ['items' => $items, 'total' => (int) ($sum['c'] ?? 0), 'page' => $page, 'per_page' => $per, 'sum' => ['gross' => (int) ($sum['gross'] ?? 0), 'net' => (int) ($sum['net'] ?? 0), 'insurance' => (int) ($sum['insurance'] ?? 0), 'pit' => (int) ($sum['pit'] ?? 0)]];
    }

    public function slip(int $id): ?array
    {
        $s = $this->one('SELECT s.*, t.code, t.full_name, t.gender, sb.name subject, p.month, p.status period_status, pr.rank_code, pr.bank_name, pr.bank_no FROM sm_pay_slips s JOIN sm_pay_periods p ON p.id = s.period_id JOIN sm_teachers t ON t.id = s.teacher_id LEFT JOIN sm_subjects sb ON sb.id = t.main_subject_id LEFT JOIN sm_pay_profiles pr ON pr.teacher_id = t.id WHERE s.id = ?', [$id]);
        if (! $s) return null;
        foreach (['id', 'period_id', 'teacher_id', 'base_salary', 'basic', 'position_amt', 'seniority_amt', 'preferential_amt', 'allowance_amt', 'teach_periods', 'quota_periods', 'ot_pay', 'bonus', 'gross', 'insured_base', 'bhxh', 'bhyt', 'bhtn', 'dependents', 'taxable_income', 'pit', 'other_deduct', 'net'] as $k) $s[$k] = (int) $s[$k];
        foreach (['coefficient', 'std_days', 'unpaid_days', 'ot_periods'] as $k) $s[$k] = (float) $s[$k];
        $s['lines'] = $this->rows('SELECT kind, name, amount FROM sm_pay_slip_lines WHERE slip_id = ? ORDER BY sort, id', [$id]);
        foreach ($s['lines'] as &$l) $l['amount'] = (int) $l['amount'];
        unset($l);
        $cfg = $this->cfg();
        $s['employer'] = ['bhxh' => self::n($s['insured_base'] * $cfg['emp_bhxh'] / 100), 'bhyt' => self::n($s['insured_base'] * $cfg['emp_bhyt'] / 100), 'bhtn' => self::n($s['insured_base'] * $cfg['emp_bhtn'] / 100), 'union' => self::n($s['insured_base'] * $cfg['emp_union'] / 100)];
        $s['school_name'] = $this->settings()['school_name'];
        return $s;
    }

    // ---------------------------------------------------------------- tổng quan + báo cáo
    public function overview(string $ym): array
    {
        $cfg = $this->cfg(); $periods = $this->periods(); $cur = null; $prev = null;
        foreach ($periods as $i => $p) if ($p['month'] === $ym) { $cur = $p; $prev = $periods[$i + 1] ?? null; }
        $head = (int) $this->val('SELECT COUNT(*) FROM sm_pay_profiles WHERE active = 1');
        $prof = $this->one('SELECT SUM(verified = 0) unverified, SUM(bank_no IS NULL OR bank_no = \'\') no_bank, SUM(active = 0) inactive FROM sm_pay_profiles') ?? [];
        $trend = array_reverse(array_slice(array_values(array_filter($periods, fn ($p) => $p['headcount'] > 0)), 0, 8));
        $bySubject = $cur ? $this->rows('SELECT sb.name label, COUNT(*) c, SUM(s.gross) gross, SUM(s.net) net FROM sm_pay_slips s JOIN sm_teachers t ON t.id = s.teacher_id LEFT JOIN sm_subjects sb ON sb.id = t.main_subject_id WHERE s.period_id = ? GROUP BY sb.id, sb.name ORDER BY gross DESC', [$cur['id']]) : [];
        $top = $cur ? $this->rows('SELECT s.id, t.full_name, sb.name subject, s.gross, s.net FROM sm_pay_slips s JOIN sm_teachers t ON t.id = s.teacher_id LEFT JOIN sm_subjects sb ON sb.id = t.main_subject_id WHERE s.period_id = ? ORDER BY s.net DESC LIMIT 5', [$cur['id']]) : [];
        $struct = $cur ? $this->one('SELECT SUM(basic) basic, SUM(position_amt) position, SUM(seniority_amt) seniority, SUM(preferential_amt) preferential, SUM(allowance_amt) allowance, SUM(ot_pay) ot, SUM(bonus) bonus, SUM(insured_base) insured FROM sm_pay_slips WHERE period_id = ?', [$cur['id']]) : null;
        $alerts = [];
        $nowYm = date('Y-m');
        $hasNow = false; foreach ($periods as $p) if ($p['month'] === $nowYm) $hasNow = true;
        if (! $hasNow) $alerts[] = ['tone' => 'info', 'title' => 'Chưa có bảng lương tháng ' . $this->monthLabel($nowYm), 'text' => 'Tạo bảng lương để bắt đầu tính lương cho tháng này.', 'tab' => 'periods'];
        foreach ($periods as $p) {
            if ($p['status'] === 'calculated') $alerts[] = ['tone' => 'warn', 'title' => 'Bảng lương ' . $this->monthLabel($p['month']) . ' chờ Hiệu trưởng duyệt', 'text' => $p['headcount'] . ' phiếu, thực lĩnh ' . number_format($p['net'], 0, ',', '.') . 'đ.', 'tab' => 'periods'];
            if ($p['status'] === 'approved') $alerts[] = ['tone' => 'warn', 'title' => 'Bảng lương ' . $this->monthLabel($p['month']) . ' đã duyệt, chờ chi', 'text' => ($p['headcount'] - $p['paid_count']) . ' phiếu chưa chi.', 'tab' => 'periods'];
        }
        if ((int) ($prof['unverified'] ?? 0) > 0) $alerts[] = ['tone' => 'warn', 'title' => (int) $prof['unverified'] . ' hồ sơ lương chưa đối chiếu', 'text' => 'Hệ số, thâm niên, người phụ thuộc đang là giá trị mặc định. Hãy rà soát trước khi tính lương.', 'tab' => 'staff'];
        if ((int) ($prof['no_bank'] ?? 0) > 0) $alerts[] = ['tone' => 'info', 'title' => (int) $prof['no_bank'] . ' giáo viên chưa có số tài khoản', 'text' => 'Cần bổ sung để xuất danh sách chuyển khoản.', 'tab' => 'staff'];
        $tc = $this->teaching($this->yearForMonth($ym));
        if ($tc['summary']['over'] > 0) $alerts[] = ['tone' => 'info', 'title' => $tc['summary']['over'] . ' giáo viên dạy vượt định mức', 'text' => 'Được tính tiền dạy vượt giờ khi tính lương.', 'tab' => 'teaching'];
        return [
            'month' => $ym, 'period' => $cur, 'prev' => $prev ? ['month' => $prev['month'], 'gross' => $prev['gross'], 'net' => $prev['net']] : null,
            'headcount' => $head, 'profiles' => array_map('intval', $prof), 'trend' => array_map(fn ($p) => ['month' => $p['month'], 'gross' => $p['gross'], 'net' => $p['net'], 'insurance' => $p['insurance'], 'pit' => $p['pit']], $trend),
            'by_subject' => array_map(fn ($r) => ['label' => $r['label'] ?? 'Khác', 'count' => (int) $r['c'], 'gross' => (int) $r['gross'], 'net' => (int) $r['net']], $bySubject),
            'top' => array_map(fn ($r) => ['id' => (int) $r['id'], 'full_name' => $r['full_name'], 'subject' => $r['subject'], 'gross' => (int) $r['gross'], 'net' => (int) $r['net']], $top),
            'structure' => $struct ? array_map('intval', $struct) : null, 'alerts' => $alerts, 'base_salary' => (int) $cfg['base_salary'],
        ];
    }

    public function report(string $ym): array
    {
        $cfg = $this->cfg(); $periods = array_values(array_filter($this->periods(), fn ($p) => $p['headcount'] > 0));
        $cur = null; foreach ($periods as $p) if ($p['month'] === $ym) $cur = $p;
        $ins = $cur ? $this->one('SELECT COALESCE(SUM(insured_base),0) insured, COALESCE(SUM(bhxh),0) bhxh, COALESCE(SUM(bhyt),0) bhyt, COALESCE(SUM(bhtn),0) bhtn, COALESCE(SUM(pit),0) pit, COALESCE(SUM(gross),0) gross, COALESCE(SUM(net),0) net, COALESCE(SUM(ot_pay),0) ot FROM sm_pay_slips WHERE period_id = ?', [$cur['id']]) : null;
        $ins = $ins ? array_map('intval', $ins) : null; $emp = null;
        if ($ins) {
            $emp = ['bhxh' => self::n($ins['insured'] * $cfg['emp_bhxh'] / 100), 'bhyt' => self::n($ins['insured'] * $cfg['emp_bhyt'] / 100), 'bhtn' => self::n($ins['insured'] * $cfg['emp_bhtn'] / 100), 'union' => self::n($ins['insured'] * $cfg['emp_union'] / 100)];
            $emp['total'] = array_sum($emp);
        }
        return ['month' => $ym, 'months' => array_slice($periods, 0, 12), 'insurance' => $ins, 'employer' => $emp, 'total_cost' => $ins && $emp ? $ins['gross'] + $emp['total'] : null,
            'by_subject' => $cur ? array_map(fn ($r) => ['label' => $r['label'] ?? 'Khác', 'count' => (int) $r['c'], 'gross' => (int) $r['gross'], 'net' => (int) $r['net'], 'avg_net' => (int) $r['avg_net']],
                $this->rows('SELECT sb.name label, COUNT(*) c, SUM(s.gross) gross, SUM(s.net) net, ROUND(AVG(s.net)) avg_net FROM sm_pay_slips s JOIN sm_teachers t ON t.id = s.teacher_id LEFT JOIN sm_subjects sb ON sb.id = t.main_subject_id WHERE s.period_id = ? GROUP BY sb.id, sb.name ORDER BY gross DESC', [$cur['id']])) : []];
    }

    // ---------------------------------------------------------------- xuất CSV
    public static function csv(array $head, array $rows): string
    {
        $esc = function ($v) {
            $v = (string) $v;
            if ($v !== '' && strpbrk($v[0], "=+-@\t\r") !== false && ! is_numeric($v)) $v = "'" . $v;
            return '"' . str_replace('"', '""', $v) . '"';
        };
        $out = "\xEF\xBB\xBF" . implode(',', array_map($esc, $head)) . "\r\n";
        foreach ($rows as $r) $out .= implode(',', array_map($esc, $r)) . "\r\n";
        return $out;
    }

    public function exportSlips(int $periodId): array
    {
        $p = $this->period($periodId);
        if (! $p) throw new \RuntimeException('Không tìm thấy bảng lương');
        $rows = $this->rows('SELECT t.code, t.full_name, pr.bank_name, pr.bank_no, s.gross, s.bhxh + s.bhyt + s.bhtn ins, s.pit, s.other_deduct, s.net, s.status FROM sm_pay_slips s JOIN sm_teachers t ON t.id = s.teacher_id LEFT JOIN sm_pay_profiles pr ON pr.teacher_id = t.id LEFT JOIN sm_subjects sb ON sb.id = t.main_subject_id WHERE s.period_id = ? ORDER BY sb.sort_order, t.full_name', [$periodId]);
        $out = []; foreach ($rows as $i => $r) $out[] = [$i + 1, $r['code'], $r['full_name'], $r['bank_name'] ?? '', $r['bank_no'] ?? '', $r['gross'], $r['ins'], $r['pit'], $r['other_deduct'], $r['net'], $r['status'] === 'paid' ? 'Đã chi' : 'Chưa chi', 'Luong thang ' . $this->monthLabel($p['month'])];
        return [self::csv(['STT', 'Mã GV', 'Họ tên', 'Ngân hàng', 'Số tài khoản', 'Tổng thu nhập', 'Bảo hiểm', 'Thuế TNCN', 'Khấu trừ khác', 'Thực lĩnh', 'Tình trạng', 'Nội dung chuyển khoản'], $out), 'bang-luong-' . $p['month'] . '.csv'];
    }

    public function exportReport(string $ym): array
    {
        $r = $this->report($ym); $out = [];
        foreach ($r['months'] as $m) $out[] = [$this->monthLabel($m['month']), self::STATUS[$m['status']] ?? $m['status'], $m['headcount'], $m['gross'], $m['insurance'], $m['pit'], $m['net']];
        return [self::csv(['Tháng', 'Trạng thái', 'Số GV', 'Tổng thu nhập', 'Bảo hiểm khấu trừ', 'Thuế TNCN', 'Thực lĩnh'], $out), 'bao-cao-luong.csv'];
    }
}
