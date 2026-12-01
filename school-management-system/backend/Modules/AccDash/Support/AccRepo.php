<?php

namespace Modules\AccDash\Support;

use Illuminate\Support\Facades\DB;

/**
 * Truy vấn tài chính cho Dashboard Kế toán. Chỉ dùng SQL thật trên các bảng:
 * sm_invoices, sm_invoice_lines, sm_payments, sm_fee_*, sm_students, sm_enrollments, sm_classes, sm_teachers.
 */
class AccRepo
{
    public const METHODS = ['cash' => 'Tiền mặt', 'bank_transfer' => 'Chuyển khoản', 'card' => 'Thẻ', 'ewallet' => 'Ví điện tử'];
    public const CATS = ['tuition' => 'Học phí', 'insurance' => 'Bảo hiểm', 'fund' => 'Quỹ', 'service' => 'Dịch vụ', 'uniform' => 'Đồng phục', 'other' => 'Hoạt động khác'];
    public const TERMS = ['YEAR' => 'Đầu năm', 'HK1' => 'Học kỳ 1', 'HK2' => 'Học kỳ 2'];

    /** Hóa đơn + tổng đã thu (chỉ phiếu đã xác nhận). Alias: i, pp */
    public const INV = "FROM sm_invoices i LEFT JOIN (SELECT invoice_id, SUM(amount) paid FROM sm_payments WHERE status='confirmed' GROUP BY invoice_id) pp ON pp.invoice_id = i.id";
    public const PAID = 'COALESCE(pp.paid,0)';
    public const BAL = 'GREATEST(CAST(i.total AS SIGNED) - CAST(COALESCE(pp.paid,0) AS SIGNED), 0)';
    /** Lớp của học sinh trong đúng năm của hóa đơn. Alias: e, c, t */
    public const CLS = 'LEFT JOIN sm_enrollments e ON e.student_id = i.student_id AND e.school_year_id = i.school_year_id LEFT JOIN sm_classes c ON c.id = e.class_id LEFT JOIN sm_teachers t ON t.id = c.homeroom_teacher_id';

    // ---------------------------------------------------------------- tiện ích
    public static function today(): string { return date('Y-m-d'); }
    public static function now(): string { return date('Y-m-d H:i:s'); }
    public static function n($v): int { return (int) round((float) $v); }

    public function rows(string $sql, array $b = []): array
    {
        return array_map(fn ($r) => (array) $r, DB::select($sql, $b));
    }

    public function one(string $sql, array $b = []): ?array
    {
        $r = DB::select($sql, $b);
        return $r ? (array) $r[0] : null;
    }

    public function val(string $sql, array $b = [], $d = 0)
    {
        $r = $this->one($sql, $b);
        if (! $r) return $d;
        $v = array_values($r)[0];
        return $v ?? $d;
    }

    public function log(string $actor, string $action, string $summary): void
    {
        try {
            DB::insert('INSERT INTO sm_acc_log (actor, action, summary, created_at) VALUES (?,?,?,?)', [mb_substr($actor, 0, 80), $action, mb_substr($summary, 0, 300), self::now()]);
        } catch (\Throwable $e) { /* bảng nhật ký chưa tạo: bỏ qua, không làm hỏng thao tác chính */ }
    }

    public function setting(string $k, string $d = ''): string
    {
        try { return (string) $this->val('SELECT v FROM sm_acc_settings WHERE k = ?', [$k], $d); } catch (\Throwable $e) { return $d; }
    }

    public function settings(): array
    {
        $out = ['target_rate' => '95', 'alert_due_days' => '7', 'remind_template' => ''];
        try { foreach ($this->rows('SELECT k, v FROM sm_acc_settings') as $r) $out[$r['k']] = $r['v']; } catch (\Throwable $e) {}
        return $out;
    }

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

    /** Điều kiện WHERE chung cho hóa đơn: năm, kỳ, khối, lớp. */
    public function invWhere(int $year, array $f = []): array
    {
        $w = ["i.status = 'issued'", 'i.school_year_id = ?']; $b = [$year];
        if (! empty($f['term']) && isset(self::TERMS[$f['term']])) { $w[] = 'i.term = ?'; $b[] = $f['term']; }
        if (! empty($f['grade'])) { $w[] = 'c.grade = ?'; $b[] = (int) $f['grade']; }
        if (! empty($f['class_id'])) { $w[] = 'c.id = ?'; $b[] = (int) $f['class_id']; }
        if (! empty($f['period_id'])) { $w[] = 'i.period_id = ?'; $b[] = (int) $f['period_id']; }
        return [$w, $b];
    }

    // ---------------------------------------------------------------- tổng quan
    public function kpi(int $year, array $f = []): array
    {
        [$w, $b] = $this->invWhere($year, $f);
        $T = "'" . self::today() . "'";
        $r = $this->one("SELECT COUNT(*) inv, COUNT(DISTINCT i.student_id) students, COALESCE(SUM(i.total),0) expected, COALESCE(SUM(i.discount),0) discount,
            COALESCE(SUM(" . self::PAID . "),0) collected, COALESCE(SUM(" . self::BAL . "),0) balance,
            COALESCE(SUM(CASE WHEN " . self::BAL . " > 0 AND i.due_date < $T THEN " . self::BAL . " ELSE 0 END),0) overdue,
            SUM(CASE WHEN " . self::BAL . " > 0 AND i.due_date < $T THEN 1 ELSE 0 END) overdue_inv,
            SUM(CASE WHEN " . self::BAL . " = 0 THEN 1 ELSE 0 END) paid_inv
            " . self::INV . ' ' . self::CLS . ' WHERE ' . implode(' AND ', $w), $b) ?? [];
        $own = $this->one("SELECT COUNT(*) c FROM (SELECT i.student_id, SUM(" . self::BAL . ") bal " . self::INV . ' ' . self::CLS . ' WHERE ' . implode(' AND ', $w) . ' GROUP BY i.student_id HAVING bal > 0) x', $b);
        $od = $this->one("SELECT COUNT(*) c FROM (SELECT i.student_id, SUM(CASE WHEN i.due_date < $T THEN " . self::BAL . " ELSE 0 END) bal " . self::INV . ' ' . self::CLS . ' WHERE ' . implode(' AND ', $w) . ' GROUP BY i.student_id HAVING bal > 0) x', $b);
        $exp = self::n($r['expected'] ?? 0); $col = self::n($r['collected'] ?? 0);
        $students = (int) ($r['students'] ?? 0); $owing = (int) ($own['c'] ?? 0);

        $pw = 'i.school_year_id = ?'; $pb = [$year];
        $pend = $this->one("SELECT COUNT(*) c, COALESCE(SUM(p.amount),0) s FROM sm_payments p JOIN sm_invoices i ON i.id = p.invoice_id WHERE p.status = 'pending' AND $pw", $pb);
        $todayRow = $this->one("SELECT COUNT(*) c, COALESCE(SUM(p.amount),0) s FROM sm_payments p JOIN sm_invoices i ON i.id = p.invoice_id WHERE p.status = 'confirmed' AND DATE(p.paid_at) = $T AND $pw", $pb);
        $monthRow = $this->one("SELECT COUNT(*) c, COALESCE(SUM(p.amount),0) s FROM sm_payments p JOIN sm_invoices i ON i.id = p.invoice_id WHERE p.status = 'confirmed' AND DATE_FORMAT(p.paid_at,'%Y-%m') = '" . date('Y-m') . "' AND $pw", $pb);
        $disp = (int) $this->val('SELECT COUNT(*) FROM sm_invoice_disputes d JOIN sm_invoices i ON i.id = d.invoice_id WHERE d.status = ? AND i.school_year_id = ?', ['open', $year]);
        $wv = $this->one('SELECT COUNT(*) c FROM sm_fee_waivers WHERE school_year_id = ?', [$year]);

        return [
            'expected' => $exp, 'collected' => $col, 'balance' => self::n($r['balance'] ?? 0),
            'rate' => $exp > 0 ? round($col * 100 / $exp, 1) : 0.0,
            'discount' => self::n($r['discount'] ?? 0),
            'overdue' => self::n($r['overdue'] ?? 0), 'overdue_inv' => (int) ($r['overdue_inv'] ?? 0),
            'invoices' => (int) ($r['inv'] ?? 0), 'paid_invoices' => (int) ($r['paid_inv'] ?? 0),
            'students' => $students, 'owing_students' => $owing, 'cleared_students' => max(0, $students - $owing),
            'overdue_students' => (int) ($od['c'] ?? 0),
            'pending_count' => (int) ($pend['c'] ?? 0), 'pending_amount' => self::n($pend['s'] ?? 0),
            'today_count' => (int) ($todayRow['c'] ?? 0), 'today_amount' => self::n($todayRow['s'] ?? 0),
            'month_count' => (int) ($monthRow['c'] ?? 0), 'month_amount' => self::n($monthRow['s'] ?? 0),
            'disputes_open' => $disp, 'waivers' => (int) ($wv['c'] ?? 0),
        ];
    }

    /** Thu theo tháng (đã xác nhận) và phát hành theo tháng — 12 tháng của năm học. */
    public function trend(int $year): array
    {
        $y = $this->one('SELECT start_date FROM sm_school_years WHERE id = ?', [$year]);
        $start = strtotime(($y['start_date'] ?? date('Y-09-01')));
        $first = date('Y-m-01', $start);
        $paid = []; foreach ($this->rows("SELECT DATE_FORMAT(p.paid_at,'%Y-%m') m, SUM(p.amount) s, COUNT(*) c FROM sm_payments p JOIN sm_invoices i ON i.id = p.invoice_id WHERE p.status = 'confirmed' AND i.school_year_id = ? GROUP BY m", [$year]) as $r) $paid[$r['m']] = $r;
        $iss = []; foreach ($this->rows("SELECT DATE_FORMAT(i.issue_date,'%Y-%m') m, SUM(i.total) s FROM sm_invoices i WHERE i.status = 'issued' AND i.school_year_id = ? GROUP BY m", [$year]) as $r) $iss[$r['m']] = $r;
        $out = [];
        for ($k = 0; $k < 12; $k++) {
            $m = date('Y-m', strtotime("$first +$k month"));
            $out[] = ['month' => $m, 'label' => 'T' . (int) substr($m, 5, 2), 'collected' => self::n($paid[$m]['s'] ?? 0), 'receipts' => (int) ($paid[$m]['c'] ?? 0), 'issued' => self::n($iss[$m]['s'] ?? 0)];
        }
        return $out;
    }

    public function byMethod(int $year, array $f = []): array
    {
        $w = ["p.status = 'confirmed'", 'i.school_year_id = ?']; $b = [$year];
        if (! empty($f['term']) && isset(self::TERMS[$f['term']])) { $w[] = 'i.term = ?'; $b[] = $f['term']; }
        $rows = $this->rows('SELECT p.method, COUNT(*) c, SUM(p.amount) s FROM sm_payments p JOIN sm_invoices i ON i.id = p.invoice_id WHERE ' . implode(' AND ', $w) . ' GROUP BY p.method ORDER BY s DESC', $b);
        $tot = array_sum(array_map(fn ($r) => (float) $r['s'], $rows)) ?: 1;
        return array_map(fn ($r) => ['key' => $r['method'], 'label' => self::METHODS[$r['method']] ?? $r['method'], 'count' => (int) $r['c'], 'amount' => self::n($r['s']), 'pct' => round($r['s'] * 100 / $tot, 1)], $rows);
    }

    /** Thu theo nhóm khoản: phân bổ tiền đã thu theo tỷ lệ từng dòng trong hóa đơn (ước tính). */
    public function byCategory(int $year, array $f = []): array
    {
        $w = ["i.status = 'issued'", 'i.school_year_id = ?']; $b = [$year];
        if (! empty($f['term']) && isset(self::TERMS[$f['term']])) { $w[] = 'i.term = ?'; $b[] = $f['term']; }
        $rows = $this->rows("SELECT COALESCE(fi.category,'other') cat, SUM(l.amount) expected,
              SUM(CASE WHEN i.total > 0 THEN l.amount * LEAST(1, COALESCE(pp.paid,0) / i.total) ELSE 0 END) collected
            " . self::INV . ' JOIN sm_invoice_lines l ON l.invoice_id = i.id LEFT JOIN sm_fee_items fi ON fi.id = l.fee_item_id WHERE ' . implode(' AND ', $w) . ' GROUP BY cat ORDER BY expected DESC', $b);
        return array_map(fn ($r) => ['key' => $r['cat'], 'label' => self::CATS[$r['cat']] ?? $r['cat'], 'expected' => self::n($r['expected']), 'collected' => self::n($r['collected']),
            'rate' => $r['expected'] > 0 ? round($r['collected'] * 100 / $r['expected'], 1) : 0], $rows);
    }

    public function byGrade(int $year, array $f = []): array
    {
        [$w, $b] = $this->invWhere($year, $f);
        $rows = $this->rows('SELECT c.grade, COUNT(DISTINCT i.student_id) students, SUM(i.total) expected, SUM(' . self::PAID . ') collected, SUM(' . self::BAL . ') balance ' . self::INV . ' ' . self::CLS . ' WHERE ' . implode(' AND ', $w) . ' AND c.grade IS NOT NULL GROUP BY c.grade ORDER BY c.grade', $b);
        return array_map(fn ($r) => ['grade' => (int) $r['grade'], 'students' => (int) $r['students'], 'expected' => self::n($r['expected']), 'collected' => self::n($r['collected']), 'balance' => self::n($r['balance']),
            'rate' => $r['expected'] > 0 ? round($r['collected'] * 100 / $r['expected'], 1) : 0], $rows);
    }

    public function byTerm(int $year): array
    {
        $rows = $this->rows('SELECT i.term, COUNT(*) inv, SUM(i.total) expected, SUM(' . self::PAID . ') collected, SUM(' . self::BAL . ') balance ' . self::INV . " WHERE i.status = 'issued' AND i.school_year_id = ? GROUP BY i.term", [$year]);
        $out = [];
        foreach (array_keys(self::TERMS) as $k) {
            foreach ($rows as $r) if ($r['term'] === $k) {
                $out[] = ['term' => $k, 'label' => self::TERMS[$k], 'invoices' => (int) $r['inv'], 'expected' => self::n($r['expected']), 'collected' => self::n($r['collected']), 'balance' => self::n($r['balance']),
                    'rate' => $r['expected'] > 0 ? round($r['collected'] * 100 / $r['expected'], 1) : 0];
            }
        }
        return $out;
    }

    /** Tuổi nợ quá hạn: 1–30, 31–60, 61–90, >90 ngày. */
    public function aging(int $year, array $f = []): array
    {
        [$w, $b] = $this->invWhere($year, $f);
        $T = "'" . self::today() . "'";
        $rows = $this->rows("SELECT CASE WHEN DATEDIFF($T, i.due_date) <= 30 THEN 1 WHEN DATEDIFF($T, i.due_date) <= 60 THEN 2 WHEN DATEDIFF($T, i.due_date) <= 90 THEN 3 ELSE 4 END b,
              COUNT(*) c, SUM(" . self::BAL . ") s " . self::INV . ' ' . self::CLS . ' WHERE ' . implode(' AND ', $w) . ' AND ' . self::BAL . " > 0 AND i.due_date < $T GROUP BY b", $b);
        $lab = [1 => '1–30 ngày', 2 => '31–60 ngày', 3 => '61–90 ngày', 4 => 'Trên 90 ngày'];
        $out = [];
        foreach ($lab as $k => $l) { $r = current(array_filter($rows, fn ($x) => (int) $x['b'] === $k)) ?: []; $out[] = ['key' => $k, 'label' => $l, 'invoices' => (int) ($r['c'] ?? 0), 'amount' => self::n($r['s'] ?? 0)]; }
        return $out;
    }

    public function classStats(int $year, array $f = []): array
    {
        [$w, $b] = $this->invWhere($year, $f);
        $rows = $this->rows("SELECT c.id, c.name, c.grade, t.full_name homeroom, COUNT(DISTINCT i.student_id) students, SUM(i.total) expected, SUM(" . self::PAID . ") collected, SUM(" . self::BAL . ") balance,
              COUNT(DISTINCT CASE WHEN " . self::BAL . " > 0 THEN i.student_id END) owing
            " . self::INV . ' ' . self::CLS . ' WHERE ' . implode(' AND ', $w) . ' AND c.id IS NOT NULL GROUP BY c.id, c.name, c.grade, t.full_name ORDER BY c.grade, c.name', $b);
        return array_map(fn ($r) => ['id' => (int) $r['id'], 'name' => $r['name'], 'grade' => (int) $r['grade'], 'homeroom' => $r['homeroom'], 'students' => (int) $r['students'],
            'expected' => self::n($r['expected']), 'collected' => self::n($r['collected']), 'balance' => self::n($r['balance']), 'owing' => (int) $r['owing'],
            'rate' => $r['expected'] > 0 ? round($r['collected'] * 100 / $r['expected'], 1) : 0], $rows);
    }

    public function topDebtors(int $year, int $limit = 8, array $f = []): array
    {
        $r = $this->debts($year, array_merge($f, ['sort' => 'balance', 'dir' => 'desc']), 1, $limit);
        return $r['items'];
    }

    public function recentPayments(int $year, int $limit = 8): array
    {
        return $this->rows("SELECT p.id, p.receipt_code, p.amount, p.method, p.status, p.paid_at, s.id student_id, s.code student_code, s.full_name student, c.name class_name, i.code invoice_code
            FROM sm_payments p JOIN sm_invoices i ON i.id = p.invoice_id JOIN sm_students s ON s.id = p.student_id
            LEFT JOIN sm_enrollments e ON e.student_id = i.student_id AND e.school_year_id = i.school_year_id LEFT JOIN sm_classes c ON c.id = e.class_id
            WHERE i.school_year_id = ? ORDER BY p.paid_at DESC, p.id DESC LIMIT " . (int) $limit, [$year]);
    }

    /** Thông báo hệ thống (tính trực tiếp từ dữ liệu). */
    public function alerts(int $year, array $kpi): array
    {
        $set = $this->settings(); $target = (float) $set['target_rate']; $days = max(1, (int) $set['alert_due_days']);
        $out = [];
        if ($kpi['pending_count'] > 0) $out[] = ['level' => 'warn', 'icon' => 'clock', 'title' => $kpi['pending_count'] . ' phiếu thu chờ xác nhận', 'detail' => 'Tổng ' . number_format($kpi['pending_amount'], 0, ',', '.') . 'đ cần đối soát với sao kê ngân hàng.', 'tab' => 'payments', 'filter' => 'pending'];
        if ($kpi['disputes_open'] > 0) $out[] = ['level' => 'info', 'icon' => 'chat', 'title' => $kpi['disputes_open'] . ' khiếu nại hóa đơn chưa trả lời', 'detail' => 'Học sinh/phụ huynh đang chờ phản hồi từ Phòng Kế toán.', 'tab' => 'disputes', 'filter' => 'open'];
        if ($kpi['overdue_students'] > 0) $out[] = ['level' => 'danger', 'icon' => 'alert', 'title' => $kpi['overdue_students'] . ' học sinh nợ quá hạn', 'detail' => 'Tổng nợ quá hạn ' . number_format($kpi['overdue'], 0, ',', '.') . 'đ trên ' . $kpi['overdue_inv'] . ' hóa đơn.', 'tab' => 'debts', 'filter' => 'overdue'];
        $T = self::today();
        $soon = $this->rows("SELECT fp.id, fp.name, fp.due_date, DATEDIFF(fp.due_date, '$T') left_days, SUM(i.total) exp, SUM(" . self::PAID . ") col " . self::INV . ' JOIN sm_fee_periods fp ON fp.id = i.period_id' . " WHERE i.status = 'issued' AND i.school_year_id = ? AND fp.status = 'open' AND fp.due_date >= '$T' AND DATEDIFF(fp.due_date, '$T') <= $days GROUP BY fp.id, fp.name, fp.due_date", [$year]);
        foreach ($soon as $s) {
            $rate = $s['exp'] > 0 ? round($s['col'] * 100 / $s['exp'], 1) : 0;
            $out[] = ['level' => $rate < $target ? 'warn' : 'info', 'icon' => 'calendar', 'title' => 'Đợt “' . $s['name'] . '” còn ' . (int) $s['left_days'] . ' ngày', 'detail' => "Đã thu $rate% (mục tiêu $target%).", 'tab' => 'periods', 'filter' => (string) $s['id']];
        }
        if ($kpi['expected'] > 0 && $kpi['rate'] >= $target) $out[] = ['level' => 'ok', 'icon' => 'check', 'title' => 'Đạt mục tiêu thu ' . $target . '%', 'detail' => 'Tỷ lệ thu hiện tại ' . $kpi['rate'] . '%.', 'tab' => 'reports', 'filter' => ''];
        $yest = date('Y-m-d', strtotime('-1 day'));
        $unclosed = (int) $this->val("SELECT COUNT(*) FROM sm_payments WHERE status = 'confirmed' AND DATE(paid_at) = ? AND NOT EXISTS (SELECT 1 FROM sm_acc_closings WHERE close_date = ?)", [$yest, $yest]);
        if ($unclosed > 0) $out[] = ['level' => 'info', 'icon' => 'lock', 'title' => 'Chưa chốt quỹ ngày ' . date('d/m', strtotime($yest)), 'detail' => $unclosed . ' phiếu thu chưa được chốt sổ quỹ.', 'tab' => 'cashbook', 'filter' => $yest];
        return $out;
    }

    public function overview(int $year): array
    {
        $kpi = $this->kpi($year);
        $classes = $this->classStats($year);
        $rated = array_values(array_filter($classes, fn ($c) => $c['expected'] > 0));
        usort($rated, fn ($a, $b) => $a['rate'] <=> $b['rate']);
        $y = $this->one('SELECT id, label FROM sm_school_years WHERE id = ?', [$year]);
        return [
            'year' => $y, 'today' => self::today(), 'target_rate' => (float) $this->setting('target_rate', '95'),
            'kpi' => $kpi, 'trend' => $this->trend($year), 'by_method' => $this->byMethod($year), 'by_category' => $this->byCategory($year),
            'by_grade' => $this->byGrade($year), 'by_term' => $this->byTerm($year), 'aging' => $this->aging($year),
            'lowest_classes' => array_slice($rated, 0, 5), 'highest_classes' => array_slice(array_reverse($rated), 0, 5),
            'top_debtors' => $this->topDebtors($year, 8), 'recent' => $this->recentPayments($year, 8), 'alerts' => $this->alerts($year, $kpi),
        ];
    }

    // ---------------------------------------------------------------- công nợ
    public function debts(int $year, array $f, int $page, int $per): array
    {
        [$w, $b] = $this->invWhere($year, $f);
        $T = "'" . self::today() . "'";
        if (! empty($f['q'])) { $w[] = '(s.full_name LIKE ? OR s.code LIKE ?)'; $b[] = '%' . $f['q'] . '%'; $b[] = '%' . $f['q'] . '%'; }
        $having = ['balance > 0'];
        if (($f['status'] ?? '') === 'overdue') $having[] = 'overdue > 0';
        if (($f['status'] ?? '') === 'due') $having[] = 'overdue = 0';
        if (! empty($f['min'])) { $having[] = 'balance >= ' . (int) $f['min']; }
        $inner = "SELECT s.id, s.code, s.full_name, c.id class_id, c.name class_name, c.grade, t.full_name homeroom, COUNT(*) inv_count, SUM(i.total) invoiced, SUM(" . self::PAID . ") paid, SUM(" . self::BAL . ") balance,
              MIN(CASE WHEN " . self::BAL . " > 0 THEN i.due_date END) oldest_due,
              SUM(CASE WHEN " . self::BAL . " > 0 AND i.due_date < $T THEN " . self::BAL . " ELSE 0 END) overdue,
              (SELECT MAX(r.created_at) FROM sm_acc_reminders r WHERE r.student_id = s.id) last_reminder
            " . self::INV . ' JOIN sm_students s ON s.id = i.student_id ' . self::CLS . ' WHERE ' . implode(' AND ', $w) . ' GROUP BY s.id, s.code, s.full_name, c.id, c.name, c.grade, t.full_name HAVING ' . implode(' AND ', $having);
        $sums = $this->one("SELECT COUNT(*) c, COALESCE(SUM(balance),0) bal, COALESCE(SUM(overdue),0) od FROM ($inner) x", $b) ?? [];
        $sorts = ['balance' => 'balance', 'overdue' => 'overdue', 'name' => 'full_name', 'class' => 'class_name', 'due' => 'oldest_due', 'code' => 'code'];
        $col = $sorts[$f['sort'] ?? 'balance'] ?? 'balance'; $dir = strtolower($f['dir'] ?? 'desc') === 'asc' ? 'ASC' : 'DESC';
        $off = max(0, ($page - 1) * $per);
        $items = $this->rows("$inner ORDER BY $col $dir, full_name ASC LIMIT $per OFFSET $off", $b);
        $today = strtotime(self::today());
        foreach ($items as &$r) {
            $r['id'] = (int) $r['id']; $r['grade'] = $r['grade'] !== null ? (int) $r['grade'] : null; $r['class_id'] = $r['class_id'] !== null ? (int) $r['class_id'] : null;
            foreach (['invoiced', 'paid', 'balance', 'overdue'] as $k) $r[$k] = self::n($r[$k]);
            $r['inv_count'] = (int) $r['inv_count'];
            $r['days_overdue'] = ($r['overdue'] > 0 && $r['oldest_due']) ? max(0, (int) floor(($today - strtotime($r['oldest_due'])) / 86400)) : 0;
        }
        unset($r);
        return ['items' => $items, 'total' => (int) ($sums['c'] ?? 0), 'page' => $page, 'per_page' => $per, 'sum_balance' => self::n($sums['bal'] ?? 0), 'sum_overdue' => self::n($sums['od'] ?? 0)];
    }

    // ---------------------------------------------------------------- hóa đơn
    public function invoices(int $year, array $f, int $page, int $per): array
    {
        [$w, $b] = $this->invWhere($year, $f);
        if (! empty($f['q'])) { $w[] = '(s.full_name LIKE ? OR s.code LIKE ? OR i.code LIKE ?)'; array_push($b, '%' . $f['q'] . '%', '%' . $f['q'] . '%', '%' . $f['q'] . '%'); }
        $T = "'" . self::today() . "'";
        $st = $f['pay'] ?? '';
        if ($st === 'paid') $w[] = self::BAL . ' = 0';
        elseif ($st === 'unpaid') $w[] = self::PAID . ' = 0';
        elseif ($st === 'partial') $w[] = self::PAID . ' > 0 AND ' . self::BAL . ' > 0';
        elseif ($st === 'overdue') $w[] = self::BAL . " > 0 AND i.due_date < $T";
        $from = self::INV . ' JOIN sm_students s ON s.id = i.student_id ' . self::CLS . ' WHERE ' . implode(' AND ', $w);
        $total = (int) $this->val("SELECT COUNT(*) $from", $b);
        $off = max(0, ($page - 1) * $per);
        $items = $this->rows("SELECT i.id, i.code, i.term, i.title, i.issue_date, i.due_date, i.total, i.discount, " . self::PAID . " paid, " . self::BAL . " balance, s.id student_id, s.code student_code, s.full_name student, c.name class_name
            $from ORDER BY i.id DESC LIMIT $per OFFSET $off", $b);
        foreach ($items as &$r) { foreach (['total', 'discount', 'paid', 'balance'] as $k) $r[$k] = self::n($r[$k]); $r['id'] = (int) $r['id']; $r['student_id'] = (int) $r['student_id']; }
        unset($r);
        return ['items' => $items, 'total' => $total, 'page' => $page, 'per_page' => $per];
    }

    public function invoice(int $id): ?array
    {
        $inv = $this->one("SELECT i.*, " . self::PAID . " paid, " . self::BAL . " balance, s.code student_code, s.full_name student, c.name class_name, t.full_name homeroom, sy.label year_label
            " . self::INV . ' JOIN sm_students s ON s.id = i.student_id JOIN sm_school_years sy ON sy.id = i.school_year_id ' . self::CLS . ' WHERE i.id = ?', [$id]);
        if (! $inv) return null;
        foreach (['total', 'subtotal', 'discount', 'paid', 'balance'] as $k) $inv[$k] = self::n($inv[$k]);
        $inv['lines'] = array_map(function ($l) { foreach (['unit_price', 'discount', 'amount'] as $k) $l[$k] = self::n($l[$k]); return $l; },
            $this->rows('SELECT l.id, l.description, l.quantity, l.unit_price, l.discount, l.amount, fi.category FROM sm_invoice_lines l LEFT JOIN sm_fee_items fi ON fi.id = l.fee_item_id WHERE l.invoice_id = ? ORDER BY l.id', [$id]));
        $inv['payments'] = array_map(function ($p) { $p['amount'] = self::n($p['amount']); return $p; },
            $this->rows('SELECT id, receipt_code, amount, method, reference, payer_note, status, paid_at, confirmed_by, confirmed_at, reject_reason FROM sm_payments WHERE invoice_id = ? ORDER BY id DESC', [$id]));
        $inv['disputes'] = $this->rows('SELECT id, message, status, reply, replied_by, created_at, replied_at FROM sm_invoice_disputes WHERE invoice_id = ? ORDER BY id DESC', [$id]);
        $inv['overdue_days'] = ($inv['balance'] > 0 && $inv['due_date'] < self::today()) ? (int) floor((strtotime(self::today()) - strtotime($inv['due_date'])) / 86400) : 0;
        return $inv;
    }

    // ---------------------------------------------------------------- học sinh
    public function searchStudents(string $q, int $year): array
    {
        $q = trim($q);
        if ($q === '') return [];
        return $this->rows("SELECT s.id, s.code, s.full_name, c.name class_name,
              (SELECT COALESCE(SUM(GREATEST(CAST(i.total AS SIGNED) - CAST(COALESCE(pp.paid,0) AS SIGNED),0)),0) " . self::INV . " WHERE i.student_id = s.id AND i.status = 'issued' AND i.school_year_id = ?) balance
            FROM sm_students s LEFT JOIN sm_enrollments e ON e.student_id = s.id AND e.school_year_id = ? LEFT JOIN sm_classes c ON c.id = e.class_id
            WHERE s.full_name LIKE ? OR s.code LIKE ? ORDER BY s.full_name LIMIT 12", [$year, $year, '%' . $q . '%', '%' . $q . '%']);
    }

    public function studentFinance(int $sid, int $year): ?array
    {
        $s = $this->one('SELECT s.id, s.code, s.full_name, s.gender, s.birth_date FROM sm_students s WHERE s.id = ?', [$sid]);
        if (! $s) return null;
        $s['class'] = $this->one('SELECT c.id, c.name, c.grade, t.full_name homeroom, sy.label year_label FROM sm_enrollments e JOIN sm_classes c ON c.id = e.class_id JOIN sm_school_years sy ON sy.id = e.school_year_id LEFT JOIN sm_teachers t ON t.id = c.homeroom_teacher_id WHERE e.student_id = ? AND e.school_year_id = ?', [$sid, $year])
            ?? $this->one('SELECT c.id, c.name, c.grade, t.full_name homeroom, sy.label year_label FROM sm_enrollments e JOIN sm_classes c ON c.id = e.class_id JOIN sm_school_years sy ON sy.id = e.school_year_id LEFT JOIN sm_teachers t ON t.id = c.homeroom_teacher_id WHERE e.student_id = ? ORDER BY sy.start_date DESC LIMIT 1', [$sid]);
        $invs = $this->rows('SELECT i.id, i.code, i.term, i.title, i.school_year_id, sy.label year_label, i.issue_date, i.due_date, i.total, i.discount, ' . self::PAID . ' paid, ' . self::BAL . " balance
            " . self::INV . " JOIN sm_school_years sy ON sy.id = i.school_year_id WHERE i.student_id = ? AND i.status = 'issued' ORDER BY sy.start_date DESC, FIELD(i.term,'YEAR','HK1','HK2')", [$sid]);
        $T = self::today(); $tot = ['invoiced' => 0, 'paid' => 0, 'balance' => 0, 'overdue' => 0];
        foreach ($invs as &$r) {
            foreach (['total', 'discount', 'paid', 'balance'] as $k) $r[$k] = self::n($r[$k]);
            $r['school_year_id'] = (int) $r['school_year_id']; $r['id'] = (int) $r['id'];
            $tot['invoiced'] += $r['total']; $tot['paid'] += $r['paid']; $tot['balance'] += $r['balance'];
            if ($r['balance'] > 0 && $r['due_date'] < $T) $tot['overdue'] += $r['balance'];
        }
        unset($r);
        $s['totals'] = $tot; $s['invoices'] = $invs;
        $s['payments'] = array_map(function ($p) { $p['amount'] = self::n($p['amount']); return $p; },
            $this->rows('SELECT p.id, p.receipt_code, p.amount, p.method, p.status, p.paid_at, i.code invoice_code FROM sm_payments p JOIN sm_invoices i ON i.id = p.invoice_id WHERE p.student_id = ? ORDER BY p.paid_at DESC, p.id DESC LIMIT 30', [$sid]));
        $s['waivers'] = $this->rows('SELECT w.id, w.kind, w.label, w.percent, w.note, w.approved_by, sy.label year_label FROM sm_fee_waivers w JOIN sm_school_years sy ON sy.id = w.school_year_id WHERE w.student_id = ? ORDER BY sy.start_date DESC', [$sid]);
        $s['reminders'] = $this->rows('SELECT id, channel, message, amount, created_by, created_at FROM sm_acc_reminders WHERE student_id = ? ORDER BY id DESC LIMIT 15', [$sid]);
        $s['disputes'] = $this->rows('SELECT d.id, d.invoice_id, d.message, d.status, d.created_at FROM sm_invoice_disputes d WHERE d.student_id = ? ORDER BY d.id DESC LIMIT 10', [$sid]);
        $w = $this->one('SELECT balance FROM sm_wallets WHERE student_code = ?', [$s['code']]);
        $s['wallet'] = $w ? self::n($w['balance']) : null;
        return $s;
    }

    // ---------------------------------------------------------------- phiếu thu
    public function payments(int $year, array $f, int $page, int $per): array
    {
        $w = ['i.school_year_id = ?']; $b = [$year];
        if (! empty($f['status']) && in_array($f['status'], ['confirmed', 'pending', 'rejected', 'cancelled'], true)) { $w[] = 'p.status = ?'; $b[] = $f['status']; }
        if (! empty($f['method']) && isset(self::METHODS[$f['method']])) { $w[] = 'p.method = ?'; $b[] = $f['method']; }
        if (! empty($f['term']) && isset(self::TERMS[$f['term']])) { $w[] = 'i.term = ?'; $b[] = $f['term']; }
        if (! empty($f['from']) && strtotime($f['from'])) { $w[] = 'DATE(p.paid_at) >= ?'; $b[] = date('Y-m-d', strtotime($f['from'])); }
        if (! empty($f['to']) && strtotime($f['to'])) { $w[] = 'DATE(p.paid_at) <= ?'; $b[] = date('Y-m-d', strtotime($f['to'])); }
        if (! empty($f['q'])) { $w[] = '(s.full_name LIKE ? OR s.code LIKE ? OR p.receipt_code LIKE ? OR p.reference LIKE ? OR i.code LIKE ?)'; $q = '%' . $f['q'] . '%'; array_push($b, $q, $q, $q, $q, $q); }
        $from = 'FROM sm_payments p JOIN sm_invoices i ON i.id = p.invoice_id JOIN sm_students s ON s.id = p.student_id LEFT JOIN sm_enrollments e ON e.student_id = i.student_id AND e.school_year_id = i.school_year_id LEFT JOIN sm_classes c ON c.id = e.class_id WHERE ' . implode(' AND ', $w);
        $sum = $this->one("SELECT COUNT(*) c, COALESCE(SUM(p.amount),0) s $from", $b) ?? [];
        $counts = $this->statusCounts($year, $f);
        $off = max(0, ($page - 1) * $per);
        $items = $this->rows("SELECT p.id, p.receipt_code, p.invoice_id, p.amount, p.method, p.reference, p.payer_note, p.status, p.paid_at, p.confirmed_by, p.confirmed_at, p.reject_reason,
              i.code invoice_code, i.term, s.id student_id, s.code student_code, s.full_name student, c.name class_name $from ORDER BY p.paid_at DESC, p.id DESC LIMIT $per OFFSET $off", $b);
        foreach ($items as &$r) { $r['amount'] = self::n($r['amount']); $r['id'] = (int) $r['id']; $r['invoice_id'] = (int) $r['invoice_id']; $r['student_id'] = (int) $r['student_id']; }
        unset($r);
        return ['items' => $items, 'total' => (int) ($sum['c'] ?? 0), 'sum_amount' => self::n($sum['s'] ?? 0), 'page' => $page, 'per_page' => $per, 'counts' => $counts];
    }

    public function statusCounts(int $year, array $f): array
    {
        $w = ['i.school_year_id = ?']; $b = [$year];
        if (! empty($f['method']) && isset(self::METHODS[$f['method']])) { $w[] = 'p.method = ?'; $b[] = $f['method']; }
        if (! empty($f['term']) && isset(self::TERMS[$f['term']])) { $w[] = 'i.term = ?'; $b[] = $f['term']; }
        $rows = $this->rows('SELECT p.status, COUNT(*) c, SUM(p.amount) s FROM sm_payments p JOIN sm_invoices i ON i.id = p.invoice_id WHERE ' . implode(' AND ', $w) . ' GROUP BY p.status', $b);
        $out = ['confirmed' => ['count' => 0, 'amount' => 0], 'pending' => ['count' => 0, 'amount' => 0], 'rejected' => ['count' => 0, 'amount' => 0], 'cancelled' => ['count' => 0, 'amount' => 0]];
        foreach ($rows as $r) if (isset($out[$r['status']])) $out[$r['status']] = ['count' => (int) $r['c'], 'amount' => self::n($r['s'])];
        return $out;
    }

    public function invoiceBalance(int $invoiceId, ?int $excludePayment = null): ?array
    {
        $r = $this->one('SELECT i.id, i.code, i.student_id, i.total, i.status, i.due_date FROM sm_invoices i WHERE i.id = ?', [$invoiceId]);
        if (! $r) return null;
        $paid = (int) $this->val("SELECT COALESCE(SUM(amount),0) FROM sm_payments WHERE invoice_id = ? AND status = 'confirmed'" . ($excludePayment ? ' AND id <> ' . (int) $excludePayment : ''), [$invoiceId]);
        $r['paid'] = $paid; $r['balance'] = max(0, (int) $r['total'] - $paid);
        return $r;
    }

    /** Lập phiếu thu tại quầy: tạo ngay ở trạng thái đã xác nhận. */
    public function collect(array $d, string $actor): array
    {
        return DB::transaction(function () use ($d, $actor) {
            $inv = $this->one('SELECT id, student_id, total, status FROM sm_invoices WHERE id = ? FOR UPDATE', [$d['invoice_id']]);
            if (! $inv) throw new \RuntimeException('Không tìm thấy hóa đơn');
            if ($inv['status'] !== 'issued') throw new \RuntimeException('Hóa đơn đã bị hủy, không thể thu tiền');
            $bal = $this->invoiceBalance((int) $inv['id']);
            if ($bal['balance'] <= 0) throw new \RuntimeException('Hóa đơn này đã thu đủ');
            if ($d['amount'] > $bal['balance']) throw new \RuntimeException('Số tiền vượt quá số còn nợ (' . number_format($bal['balance'], 0, ',', '.') . 'đ)');
            $now = self::now();
            DB::insert('INSERT INTO sm_payments (receipt_code, invoice_id, student_id, amount, method, reference, payer_note, status, paid_at, created_at, confirmed_by, confirmed_at) VALUES (?,?,?,?,?,?,?,?,?,?,?,?)',
                ['TMP' . substr(md5(uniqid('', true)), 0, 14), $inv['id'], $inv['student_id'], $d['amount'], $d['method'], $d['reference'] ?: null, $d['note'] ?: null, 'confirmed', $now, $now, $actor, $now]);
            $pid = (int) DB::getPdo()->lastInsertId();
            $code = 'PT' . date('y') . str_pad((string) $pid, 6, '0', STR_PAD_LEFT);
            DB::update('UPDATE sm_payments SET receipt_code = ? WHERE id = ?', [$code, $pid]);
            DB::insert('INSERT INTO sm_payment_log (payment_id, action, detail, actor, created_at) VALUES (?,?,?,?,?)', [$pid, 'collect', 'Thu ' . number_format($d['amount'], 0, ',', '.') . 'đ (' . (self::METHODS[$d['method']] ?? $d['method']) . ')', $actor, $now]);
            $this->log($actor, 'payment.collect', "Lập phiếu thu $code — " . number_format($d['amount'], 0, ',', '.') . 'đ cho hóa đơn ' . $bal['code']);
            return ['id' => $pid, 'receipt_code' => $code, 'balance_after' => $bal['balance'] - $d['amount']];
        });
    }

    public function payment(int $id): ?array
    {
        return $this->one('SELECT p.*, i.code invoice_code FROM sm_payments p JOIN sm_invoices i ON i.id = p.invoice_id WHERE p.id = ?', [$id]);
    }

    public function confirmPayment(int $id, string $actor): void
    {
        DB::transaction(function () use ($id, $actor) {
            $p = $this->one('SELECT * FROM sm_payments WHERE id = ? FOR UPDATE', [$id]);
            if (! $p) throw new \RuntimeException('Không tìm thấy phiếu thu');
            if ($p['status'] !== 'pending') throw new \RuntimeException('Chỉ xác nhận được phiếu đang chờ (hiện: ' . $p['status'] . ')');
            $bal = $this->invoiceBalance((int) $p['invoice_id'], $id);
            if ((int) $p['amount'] > $bal['balance']) throw new \RuntimeException('Số tiền phiếu vượt số còn nợ của hóa đơn ' . $bal['code'] . ' (' . number_format($bal['balance'], 0, ',', '.') . 'đ)');
            $now = self::now();
            DB::update("UPDATE sm_payments SET status = 'confirmed', confirmed_by = ?, confirmed_at = ?, reject_reason = NULL WHERE id = ?", [$actor, $now, $id]);
            DB::insert('INSERT INTO sm_payment_log (payment_id, action, detail, actor, created_at) VALUES (?,?,?,?,?)', [$id, 'confirm', 'Xác nhận ' . number_format($p['amount'], 0, ',', '.') . 'đ', $actor, $now]);
            $this->log($actor, 'payment.confirm', 'Xác nhận phiếu ' . $p['receipt_code']);
        });
    }

    public function rejectPayment(int $id, string $reason, string $actor): void
    {
        DB::transaction(function () use ($id, $reason, $actor) {
            $p = $this->one('SELECT * FROM sm_payments WHERE id = ? FOR UPDATE', [$id]);
            if (! $p) throw new \RuntimeException('Không tìm thấy phiếu thu');
            if ($p['status'] !== 'pending') throw new \RuntimeException('Chỉ từ chối được phiếu đang chờ');
            $now = self::now();
            DB::update("UPDATE sm_payments SET status = 'rejected', reject_reason = ?, confirmed_by = ?, confirmed_at = ? WHERE id = ?", [$reason, $actor, $now, $id]);
            DB::insert('INSERT INTO sm_payment_log (payment_id, action, detail, actor, created_at) VALUES (?,?,?,?,?)', [$id, 'reject', $reason, $actor, $now]);
            $this->log($actor, 'payment.reject', 'Từ chối phiếu ' . $p['receipt_code'] . ': ' . $reason);
        });
    }

    public function voidPayment(int $id, string $reason, string $actor): void
    {
        DB::transaction(function () use ($id, $reason, $actor) {
            $p = $this->one('SELECT * FROM sm_payments WHERE id = ? FOR UPDATE', [$id]);
            if (! $p) throw new \RuntimeException('Không tìm thấy phiếu thu');
            if ($p['status'] !== 'confirmed') throw new \RuntimeException('Chỉ hủy được phiếu đã xác nhận');
            $now = self::now();
            DB::update("UPDATE sm_payments SET status = 'cancelled', reject_reason = ? WHERE id = ?", [$reason, $id]);
            DB::insert('INSERT INTO sm_payment_log (payment_id, action, detail, actor, created_at) VALUES (?,?,?,?,?)', [$id, 'void', $reason, $actor, $now]);
            $this->log($actor, 'payment.void', 'Hủy phiếu ' . $p['receipt_code'] . ': ' . $reason);
        });
    }

    public function paymentLog(int $id): array
    {
        return $this->rows('SELECT action, detail, actor, created_at FROM sm_payment_log WHERE payment_id = ? ORDER BY id DESC', [$id]);
    }

    // ---------------------------------------------------------------- khiếu nại
    public function disputes(int $year, string $status): array
    {
        $w = ['i.school_year_id = ?']; $b = [$year];
        if (in_array($status, ['open', 'answered'], true)) { $w[] = 'd.status = ?'; $b[] = $status; }
        return $this->rows('SELECT d.id, d.invoice_id, d.message, d.status, d.reply, d.replied_by, d.created_at, d.replied_at, i.code invoice_code, i.total, s.id student_id, s.code student_code, s.full_name student, c.name class_name
            FROM sm_invoice_disputes d JOIN sm_invoices i ON i.id = d.invoice_id JOIN sm_students s ON s.id = d.student_id
            LEFT JOIN sm_enrollments e ON e.student_id = i.student_id AND e.school_year_id = i.school_year_id LEFT JOIN sm_classes c ON c.id = e.class_id
            WHERE ' . implode(' AND ', $w) . ' ORDER BY d.status = \'open\' DESC, d.created_at DESC LIMIT 200', $b);
    }

    // ---------------------------------------------------------------- đợt thu
    public function periods(int $year): array
    {
        $T = self::today();
        $rows = $this->rows("SELECT fp.id, fp.code, fp.name, fp.term, fp.grade, fp.open_date, fp.due_date, fp.status, fp.note, fp.issued_at, DATEDIFF(fp.due_date, '$T') days_left,
              COUNT(i.id) invoices, COUNT(DISTINCT i.student_id) students, COALESCE(SUM(i.total),0) expected, COALESCE(SUM(" . self::PAID . "),0) collected, COALESCE(SUM(" . self::BAL . "),0) balance,
              SUM(CASE WHEN " . self::BAL . " = 0 THEN 1 ELSE 0 END) paid_inv
            FROM sm_fee_periods fp LEFT JOIN sm_invoices i ON i.period_id = fp.id AND i.status = 'issued' LEFT JOIN (SELECT invoice_id, SUM(amount) paid FROM sm_payments WHERE status = 'confirmed' GROUP BY invoice_id) pp ON pp.invoice_id = i.id
            WHERE fp.school_year_id = ? GROUP BY fp.id, fp.code, fp.name, fp.term, fp.grade, fp.open_date, fp.due_date, fp.status, fp.note, fp.issued_at ORDER BY fp.open_date", [$year]);
        foreach ($rows as &$r) {
            foreach (['expected', 'collected', 'balance'] as $k) $r[$k] = self::n($r[$k]);
            foreach (['invoices', 'students', 'paid_inv', 'days_left', 'id'] as $k) $r[$k] = (int) $r[$k];
            $r['rate'] = $r['expected'] > 0 ? round($r['collected'] * 100 / $r['expected'], 1) : 0;
            $r['items'] = $this->rows('SELECT fi.name, fi.category, pi.amount FROM sm_fee_period_items pi JOIN sm_fee_items fi ON fi.id = pi.fee_item_id WHERE pi.period_id = ? ORDER BY fi.id', [$r['id']]);
            $r['log'] = $this->rows('SELECT action, detail, actor, created_at FROM sm_fee_period_log WHERE period_id = ? ORDER BY id DESC LIMIT 6', [$r['id']]);
        }
        unset($r);
        return $rows;
    }

    public function extendPeriod(int $id, string $newDue, string $reason, string $actor): void
    {
        DB::transaction(function () use ($id, $newDue, $reason, $actor) {
            $p = $this->one('SELECT * FROM sm_fee_periods WHERE id = ? FOR UPDATE', [$id]);
            if (! $p) throw new \RuntimeException('Không tìm thấy đợt thu');
            if (! in_array($p['status'], ['open', 'draft'], true)) throw new \RuntimeException('Chỉ gia hạn được đợt đang mở');
            if ($newDue <= $p['due_date']) throw new \RuntimeException('Hạn mới phải sau hạn hiện tại (' . date('d/m/Y', strtotime($p['due_date'])) . ')');
            DB::update('UPDATE sm_fee_periods SET due_date = ? WHERE id = ?', [$newDue, $id]);
            DB::update("UPDATE sm_invoices SET due_date = ? WHERE period_id = ? AND status = 'issued'", [$newDue, $id]);
            $now = self::now();
            $detail = 'Gia hạn từ ' . $p['due_date'] . ' đến ' . $newDue . ': ' . $reason;
            DB::insert('INSERT INTO sm_fee_period_log (period_id, action, detail, actor, created_at) VALUES (?,?,?,?,?)', [$id, 'extend', mb_substr($detail, 0, 500), $actor, $now]);
            $this->log($actor, 'period.extend', 'Gia hạn đợt ' . $p['code'] . ' đến ' . date('d/m/Y', strtotime($newDue)));
        });
    }

    // ---------------------------------------------------------------- miễn giảm
    public function waivers(int $year, string $q = ''): array
    {
        $w = ['w.school_year_id = ?']; $b = [$year];
        if ($q !== '') { $w[] = '(s.full_name LIKE ? OR s.code LIKE ?)'; $b[] = "%$q%"; $b[] = "%$q%"; }
        $rows = $this->rows('SELECT w.id, w.student_id, w.kind, w.label, w.percent, w.note, w.approved_by, w.created_at, s.code student_code, s.full_name student, c.name class_name,
              COALESCE((SELECT SUM(i.discount) FROM sm_invoices i WHERE i.student_id = w.student_id AND i.school_year_id = w.school_year_id AND i.status = \'issued\'), 0) discount_total
            FROM sm_fee_waivers w JOIN sm_students s ON s.id = w.student_id LEFT JOIN sm_enrollments e ON e.student_id = w.student_id AND e.school_year_id = w.school_year_id LEFT JOIN sm_classes c ON c.id = e.class_id
            WHERE ' . implode(' AND ', $w) . ' ORDER BY w.percent DESC, s.full_name', $b);
        foreach ($rows as &$r) { $r['percent'] = (int) $r['percent']; $r['discount_total'] = self::n($r['discount_total']); $r['id'] = (int) $r['id']; $r['student_id'] = (int) $r['student_id']; }
        unset($r);
        $sum = $this->rows('SELECT kind, label, COUNT(*) c FROM sm_fee_waivers WHERE school_year_id = ? GROUP BY kind, label ORDER BY c DESC', [$year]);
        return ['items' => $rows, 'by_kind' => $sum];
    }

    // ---------------------------------------------------------------- quỹ cuối ngày
    public function cashbook(string $date): array
    {
        $items = $this->rows("SELECT p.id, p.receipt_code, p.amount, p.method, p.reference, p.paid_at, p.confirmed_by, s.code student_code, s.full_name student, i.code invoice_code
            FROM sm_payments p JOIN sm_students s ON s.id = p.student_id JOIN sm_invoices i ON i.id = p.invoice_id WHERE p.status = 'confirmed' AND DATE(p.paid_at) = ? ORDER BY p.paid_at", [$date]);
        $by = []; $staff = []; $total = 0;
        foreach ($items as &$r) {
            $r['amount'] = self::n($r['amount']); $r['id'] = (int) $r['id']; $total += $r['amount'];
            $by[$r['method']] = ($by[$r['method']] ?? 0) + $r['amount'];
            $k = $r['confirmed_by'] ?: '—'; $staff[$k] = ($staff[$k] ?? ['name' => $k, 'count' => 0, 'amount' => 0]); $staff[$k]['count']++; $staff[$k]['amount'] += $r['amount'];
        }
        unset($r);
        $m = []; foreach (self::METHODS as $k => $l) $m[] = ['key' => $k, 'label' => $l, 'amount' => $by[$k] ?? 0];
        $closing = $this->one('SELECT * FROM sm_acc_closings WHERE close_date = ?', [$date]);
        return ['date' => $date, 'items' => $items, 'total' => $total, 'receipts' => count($items), 'by_method' => $m, 'by_staff' => array_values($staff), 'cash_expected' => $by['cash'] ?? 0, 'closing' => $closing];
    }

    public function closeDay(string $date, int $counted, string $note, string $actor): array
    {
        if ($date > self::today()) throw new \RuntimeException('Không thể chốt quỹ cho ngày trong tương lai');
        if ($this->one('SELECT id FROM sm_acc_closings WHERE close_date = ?', [$date])) throw new \RuntimeException('Ngày ' . date('d/m/Y', strtotime($date)) . ' đã được chốt quỹ');
        $cb = $this->cashbook($date);
        DB::insert('INSERT INTO sm_acc_closings (close_date, receipts, total_collected, cash_expected, cash_counted, diff, note, closed_by, created_at) VALUES (?,?,?,?,?,?,?,?,?)',
            [$date, $cb['receipts'], $cb['total'], $cb['cash_expected'], $counted, $counted - $cb['cash_expected'], $note ?: null, $actor, self::now()]);
        $this->log($actor, 'cash.close', 'Chốt quỹ ngày ' . date('d/m/Y', strtotime($date)) . ' — thu ' . number_format($cb['total'], 0, ',', '.') . 'đ, lệch ' . number_format($counted - $cb['cash_expected'], 0, ',', '.') . 'đ');
        return $this->cashbook($date);
    }

    public function closings(): array
    {
        return array_map(function ($r) { foreach (['total_collected', 'cash_expected', 'cash_counted', 'diff'] as $k) $r[$k] = (int) $r[$k]; return $r; },
            $this->rows('SELECT * FROM sm_acc_closings ORDER BY close_date DESC LIMIT 30'));
    }

    // ---------------------------------------------------------------- nhắc nợ
    public function remind(array $studentIds, int $year, string $channel, string $template, string $actor): array
    {
        $done = 0; $skipped = 0;
        foreach (array_unique(array_map('intval', $studentIds)) as $sid) {
            $inv = $this->one('SELECT i.id, i.code, i.due_date, ' . self::BAL . ' balance, s.full_name, c.name class_name ' . self::INV . ' JOIN sm_students s ON s.id = i.student_id ' . self::CLS . "
                WHERE i.student_id = ? AND i.school_year_id = ? AND i.status = 'issued' AND " . self::BAL . ' > 0 ORDER BY i.due_date LIMIT 1', [$sid, $year]);
            if (! $inv) { $skipped++; continue; }
            $tot = (int) $this->val('SELECT COALESCE(SUM(' . self::BAL . ') , 0) ' . self::INV . " WHERE i.student_id = ? AND i.school_year_id = ? AND i.status = 'issued'", [$sid, $year]);
            $msg = strtr($template, ['{ten}' => $inv['full_name'], '{lop}' => $inv['class_name'] ?? '', '{hoadon}' => $inv['code'], '{sotien}' => number_format($tot, 0, ',', '.') . 'đ', '{han}' => date('d/m/Y', strtotime($inv['due_date']))]);
            DB::insert('INSERT INTO sm_acc_reminders (student_id, invoice_id, channel, message, amount, created_by, created_at) VALUES (?,?,?,?,?,?,?)', [$sid, $inv['id'], $channel, mb_substr($msg, 0, 600), $tot, $actor, self::now()]);
            $done++;
        }
        if ($done) $this->log($actor, 'debt.remind', "Gửi nhắc nợ cho $done học sinh (kênh $channel)");
        return ['sent' => $done, 'skipped' => $skipped];
    }

    public function reminders(int $page, int $per): array
    {
        $total = (int) $this->val('SELECT COUNT(*) FROM sm_acc_reminders');
        $off = max(0, ($page - 1) * $per);
        $items = $this->rows("SELECT r.id, r.student_id, r.channel, r.message, r.amount, r.created_by, r.created_at, s.code student_code, s.full_name student FROM sm_acc_reminders r JOIN sm_students s ON s.id = r.student_id ORDER BY r.id DESC LIMIT $per OFFSET $off");
        return ['items' => $items, 'total' => $total, 'page' => $page, 'per_page' => $per];
    }

    public function logs(int $limit = 100): array
    {
        return $this->rows('SELECT id, actor, action, summary, created_at FROM sm_acc_log ORDER BY id DESC LIMIT ' . (int) $limit);
    }

    // ---------------------------------------------------------------- báo cáo
    public function report(int $year, string $term): array
    {
        $f = $term ? ['term' => $term] : [];
        $y = $this->one('SELECT id, label FROM sm_school_years WHERE id = ?', [$year]);
        return ['year' => $y, 'term' => $term, 'generated_at' => self::now(), 'kpi' => $this->kpi($year, $f), 'by_grade' => $this->byGrade($year, $f), 'by_term' => $this->byTerm($year),
            'by_method' => $this->byMethod($year, $f), 'by_category' => $this->byCategory($year, $f), 'classes' => $this->classStats($year, $f), 'aging' => $this->aging($year, $f), 'school' => $this->schoolInfo()];
    }

    public function schoolInfo(): array
    {
        $o = [];
        try { foreach ($this->rows("SELECT skey k, svalue v FROM sm_fee_settings WHERE skey IN ('school_name','school_address','receipt_accountant','receipt_treasurer','hotline')") as $r) $o[$r['k']] = $r['v']; } catch (\Throwable $e) {}
        return $o;
    }

    public static function csv(array $head, array $rows): string
    {
        $out = "\xEF\xBB\xBF" . implode(',', array_map([self::class, 'cell'], $head)) . "\r\n";
        foreach ($rows as $r) $out .= implode(',', array_map([self::class, 'cell'], $r)) . "\r\n";
        return $out;
    }

    private static function cell($v): string
    {
        $v = (string) ($v ?? '');
        if ($v !== '' && in_array($v[0], ['=', '+', '-', '@'], true) && ! is_numeric($v)) $v = "'" . $v; // chống công thức độc hại khi mở bằng Excel
        return '"' . str_replace('"', '""', $v) . '"';
    }
}
