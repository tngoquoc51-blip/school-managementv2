<?php
// Đặt tại: backend/Modules/FinReport/Services/FinReportService.php

namespace Modules\FinReport\Services;

use Illuminate\Support\Facades\DB;

/**
 * Báo cáo thu chi – số liệu lấy từ DB thật:
 * sm_invoices · sm_invoice_lines · sm_payments (chỉ tính status = confirmed)
 * sm_enrollments (học sinh ↔ lớp theo năm học) · sm_classes · sm_teachers (GVCN)
 * sm_fin_expenses + cb_vouchers (chi / thu khác).
 */
class FinReportService
{
    private const SKIP_INV = "('cancelled','void','draft')";

    public function filters(array $q): array
    {
        $year = (int) ($q['year'] ?? 0);
        if (!$year) {
            $year = (int) (DB::table('sm_school_years')->where('is_current', 1)->orderByDesc('id')->value('id')
                ?? DB::table('sm_school_years')->orderByDesc('id')->value('id'));
        }
        $term = in_array(($q['term'] ?? ''), ['YEAR', 'HK1', 'HK2'], true) ? $q['term'] : null;
        $grade = in_array((int) ($q['grade'] ?? 0), [10, 11, 12], true) ? (int) $q['grade'] : null;
        $class = (int) ($q['class_id'] ?? 0) ?: null;
        return compact('year', 'term', 'grade', 'class');
    }

    /** SQL hóa đơn + đã thu + còn nợ, đã áp bộ lọc. */
    private function invSql(array $f): array
    {
        $sql = "SELECT i.id AS invoice_id, i.code, i.student_id, i.term, i.total, i.due_date,
                       COALESCE(p.paid,0) AS paid,
                       GREATEST(i.total - COALESCE(p.paid,0),0) AS outstanding
                FROM sm_invoices i
                LEFT JOIN (SELECT invoice_id, SUM(amount) paid FROM sm_payments
                           WHERE status='confirmed' GROUP BY invoice_id) p ON p.invoice_id = i.id
                WHERE i.school_year_id = ? AND i.status NOT IN " . self::SKIP_INV;
        $b = [$f['year']];
        if ($f['term']) { $sql .= ' AND i.term = ?'; $b[] = $f['term']; }
        if ($f['class'] || $f['grade']) {
            $sql .= ' AND i.student_id IN (SELECT e.student_id FROM sm_enrollments e
                       JOIN sm_classes c ON c.id = e.class_id WHERE e.school_year_id = ?';
            $b[] = $f['year'];
            if ($f['class']) { $sql .= ' AND e.class_id = ?'; $b[] = $f['class']; }
            if ($f['grade']) { $sql .= ' AND c.grade = ?'; $b[] = $f['grade']; }
            $sql .= ')';
        }
        return [$sql, $b];
    }

    private function enrCond(array $f): array
    {
        $sql = ' AND e.school_year_id = ?'; $b = [$f['year']];
        if ($f['class']) { $sql .= ' AND e.class_id = ?'; $b[] = $f['class']; }
        if ($f['grade']) { $sql .= ' AND c.grade = ?'; $b[] = $f['grade']; }
        return [$sql, $b];
    }

    public function meta(array $f): array
    {
        $years = DB::table('sm_school_years')->orderByDesc('id')
            ->get(['id', 'label', 'start_date', 'end_date', 'is_current', 'status']);
        $classes = DB::select("SELECT c.id, c.name, c.grade, c.homeroom_teacher_id,
                    t.full_name AS teacher, t.code AS teacher_code,
                    (SELECT COUNT(*) FROM sm_enrollments e WHERE e.class_id = c.id AND e.school_year_id = c.school_year_id) AS students
                FROM sm_classes c LEFT JOIN sm_teachers t ON t.id = c.homeroom_teacher_id
                WHERE c.school_year_id = ? ORDER BY c.grade, c.name", [$f['year']]);
        $items = DB::table('sm_fee_items')->orderBy('id')->get(['id', 'code', 'name', 'category', 'amount']);
        return ['year' => $f['year'], 'years' => $years, 'classes' => $classes, 'items' => $items];
    }

    public function overview(array $f): array
    {
        [$inv, $ib] = $this->invSql($f);
        [$ec, $eb] = $this->enrCond($f);

        $t = DB::selectOne("SELECT COUNT(*) invoices, COALESCE(SUM(total),0) billed, COALESCE(SUM(paid),0) collected,
                COALESCE(SUM(outstanding),0) outstanding,
                COALESCE(SUM(CASE WHEN outstanding=0 THEN 1 ELSE 0 END),0) invoices_paid,
                COALESCE(SUM(CASE WHEN outstanding>0 AND due_date < CURDATE() THEN outstanding ELSE 0 END),0) overdue
            FROM ($inv) x", $ib);

        $stuAgg = "(SELECT student_id, SUM(total) billed, SUM(paid) paid, SUM(outstanding) outstanding FROM ($inv) y GROUP BY student_id)";

        $stu = DB::selectOne("SELECT COUNT(*) total,
                COALESCE(SUM(CASE WHEN s.billed>0 AND s.outstanding=0 THEN 1 ELSE 0 END),0) paid,
                COALESCE(SUM(CASE WHEN s.outstanding>0 AND s.paid>0 THEN 1 ELSE 0 END),0) partial,
                COALESCE(SUM(CASE WHEN s.outstanding>0 AND s.paid=0 THEN 1 ELSE 0 END),0) unpaid
            FROM sm_enrollments e JOIN sm_classes c ON c.id=e.class_id
            LEFT JOIN $stuAgg s ON s.student_id = e.student_id
            WHERE 1=1 $ec", array_merge($ib, $eb));

        $pending = DB::selectOne("SELECT COUNT(*) n, COALESCE(SUM(p.amount),0) amt FROM sm_payments p
            JOIN sm_invoices i ON i.id=p.invoice_id WHERE p.status='pending' AND i.school_year_id=?", [$f['year']]);

        $monthly = DB::select("SELECT DATE_FORMAT(p.paid_at,'%Y-%m') m, SUM(p.amount) amount, COUNT(*) n
            FROM sm_payments p JOIN ($inv) x ON x.invoice_id = p.invoice_id
            WHERE p.status='confirmed' GROUP BY m ORDER BY m", $ib);

        $methods = DB::select("SELECT COALESCE(NULLIF(p.method,''),'other') method, SUM(p.amount) amount, COUNT(*) n
            FROM sm_payments p JOIN ($inv) x ON x.invoice_id = p.invoice_id
            WHERE p.status='confirmed' GROUP BY method ORDER BY amount DESC", $ib);

        $terms = DB::select("SELECT term, SUM(total) billed, SUM(paid) collected, SUM(outstanding) outstanding FROM ($inv) x
            GROUP BY term ORDER BY FIELD(term,'YEAR','HK1','HK2')", $ib);

        $grades = DB::select("SELECT c.grade, COUNT(DISTINCT e.student_id) students, COALESCE(SUM(s.billed),0) billed,
                COALESCE(SUM(s.paid),0) collected, COALESCE(SUM(s.outstanding),0) outstanding
            FROM sm_enrollments e JOIN sm_classes c ON c.id=e.class_id
            LEFT JOIN $stuAgg s ON s.student_id = e.student_id
            WHERE 1=1 $ec GROUP BY c.grade ORDER BY c.grade", array_merge($ib, $eb));

        $exp = $this->expenseTotals($f);
        $billed = (int) $t->billed; $collected = (int) $t->collected;
        $kpi = [
            'billed' => $billed, 'collected' => $collected, 'outstanding' => (int) $t->outstanding,
            'rate' => $billed ? round($collected * 100 / $billed, 1) : 0,
            'overdue' => (int) $t->overdue,
            'invoices' => (int) $t->invoices, 'invoices_paid' => (int) $t->invoices_paid,
            'pending_count' => (int) $pending->n, 'pending_amount' => (int) $pending->amt,
            'students' => (int) $stu->total, 'students_paid' => (int) $stu->paid,
            'students_partial' => (int) $stu->partial, 'students_unpaid' => (int) $stu->unpaid,
            'expense' => $exp['expense'], 'other_income' => $exp['other_income'],
            'net' => $collected + $exp['other_income'] - $exp['expense'],
        ];
        return [
            'kpi' => $kpi, 'monthly' => $monthly, 'methods' => $methods, 'terms' => $terms, 'grades' => $grades,
            'categories' => $this->feeRows($f, true), 'alerts' => $this->alerts($f, $kpi),
        ];
    }

    private function expenseTotals(array $f): array
    {
        $exp = (int) DB::table('sm_fin_expenses')->where('school_year_id', $f['year'])
            ->whereNotIn('status', ['cancelled', 'void', 'rejected'])->sum('amount');
        $in = 0; $out = 0;
        try {
            $in = (int) DB::table('cb_vouchers')->where('direction', 'in')->where('status', 'approved')->sum('amount');
            $out = (int) DB::table('cb_vouchers')->where('direction', 'out')->where('status', 'approved')->sum('amount');
        } catch (\Throwable $e) {}
        return ['expense' => $exp + $out, 'other_income' => $in];
    }

    /** Theo khoản thu (hoặc theo nhóm khoản thu). Tiền đã thu phân bổ theo tỷ lệ dòng hóa đơn. */
    public function feeRows(array $f, bool $groupCategory = false): array
    {
        [$inv, $ib] = $this->invSql($f);
        $key = $groupCategory ? 'fi.category' : 'fi.id';
        $sel = $groupCategory ? 'fi.category AS code, fi.category AS name' : 'fi.id, fi.code, fi.name, fi.category, fi.amount AS unit_price';
        $rows = DB::select("SELECT $sel,
                COUNT(DISTINCT x.student_id) students,
                COUNT(DISTINCT CASE WHEN x.outstanding>0 THEN x.student_id END) owing_students,
                COALESCE(SUM(l.amount),0) billed,
                COALESCE(ROUND(SUM(l.amount * LEAST(x.paid / NULLIF(x.total,0), 1))),0) collected
            FROM sm_invoice_lines l
            JOIN ($inv) x ON x.invoice_id = l.invoice_id
            JOIN sm_fee_items fi ON fi.id = l.fee_item_id
            GROUP BY $key ORDER BY " . ($groupCategory ? 'billed DESC' : 'fi.id'), $ib);
        return array_map(function ($r) {
            $r = (array) $r;
            $r['billed'] = (int) $r['billed']; $r['collected'] = (int) $r['collected'];
            $r['students'] = (int) $r['students']; $r['owing_students'] = (int) $r['owing_students'];
            $r['outstanding'] = max($r['billed'] - $r['collected'], 0);
            $r['rate'] = $r['billed'] ? round($r['collected'] * 100 / $r['billed'], 1) : 0;
            return $r;
        }, $rows);
    }

    public function classRows(array $f): array
    {
        [$inv, $ib] = $this->invSql($f);
        [$ec, $eb] = $this->enrCond($f);
        $rows = DB::select("SELECT c.id, c.name, c.grade, c.homeroom_teacher_id, t.full_name AS teacher, t.code AS teacher_code,
                COUNT(e.student_id) students,
                COALESCE(SUM(s.billed),0) billed, COALESCE(SUM(s.paid),0) collected, COALESCE(SUM(s.outstanding),0) outstanding,
                COALESCE(SUM(CASE WHEN s.outstanding>0 THEN 1 ELSE 0 END),0) owing_students,
                COALESCE(SUM(CASE WHEN s.billed>0 AND s.outstanding=0 THEN 1 ELSE 0 END),0) paid_students
            FROM sm_enrollments e
            JOIN sm_classes c ON c.id = e.class_id
            LEFT JOIN sm_teachers t ON t.id = c.homeroom_teacher_id
            LEFT JOIN (SELECT student_id, SUM(total) billed, SUM(paid) paid, SUM(outstanding) outstanding FROM ($inv) y GROUP BY student_id) s
                   ON s.student_id = e.student_id
            WHERE 1=1 $ec GROUP BY c.id, c.name, c.grade, c.homeroom_teacher_id, t.full_name, t.code
            ORDER BY c.grade, c.name", array_merge($ib, $eb));
        return array_map(function ($r) {
            $r = (array) $r;
            foreach (['students', 'billed', 'collected', 'outstanding', 'owing_students', 'paid_students'] as $k) $r[$k] = (int) $r[$k];
            $r['rate'] = $r['billed'] ? round($r['collected'] * 100 / $r['billed'], 1) : 0;
            return $r;
        }, $rows);
    }

    /** Mỗi học sinh một dòng riêng, tính theo mã/ID học sinh nên không trùng lặp. */
    public function studentRows(array $f, array $q = []): array
    {
        [$inv, $ib] = $this->invSql($f);
        [$ec, $eb] = $this->enrCond($f);
        $sql = "SELECT st.id, st.code, st.full_name, st.gender, st.birth_date, c.id AS class_id, c.name AS class_name, c.grade,
                COALESCE(s.billed,0) billed, COALESCE(s.paid,0) paid, COALESCE(s.outstanding,0) outstanding,
                COALESCE(s.overdue,0) overdue, COALESCE(s.invoices,0) invoices, s.last_paid
            FROM sm_enrollments e
            JOIN sm_students st ON st.id = e.student_id
            JOIN sm_classes c ON c.id = e.class_id
            LEFT JOIN (SELECT y.student_id, SUM(y.total) billed, SUM(y.paid) paid, SUM(y.outstanding) outstanding,
                              SUM(CASE WHEN y.due_date < CURDATE() THEN y.outstanding ELSE 0 END) overdue, COUNT(*) invoices,
                              (SELECT MAX(p.paid_at) FROM sm_payments p WHERE p.student_id = y.student_id AND p.status='confirmed') last_paid
                       FROM ($inv) y GROUP BY y.student_id) s ON s.student_id = st.id
            WHERE 1=1 $ec";
        $b = array_merge($ib, $eb);

        $kw = trim((string) ($q['q'] ?? ''));
        if ($kw !== '') { $sql .= ' AND (st.full_name LIKE ? OR st.code LIKE ?)'; $b[] = "%$kw%"; $b[] = "%$kw%"; }
        $status = $q['status'] ?? '';
        if ($status === 'paid')    $sql .= ' AND COALESCE(s.billed,0) > 0 AND COALESCE(s.outstanding,0) = 0';
        if ($status === 'partial') $sql .= ' AND s.outstanding > 0 AND s.paid > 0';
        if ($status === 'unpaid')  $sql .= ' AND s.outstanding > 0 AND s.paid = 0';
        if ($status === 'owing')   $sql .= ' AND s.outstanding > 0';

        $sort = ['outstanding' => 'outstanding DESC', 'paid' => 'paid DESC', 'name' => 'st.full_name ASC', 'code' => 'st.code ASC'][$q['sort'] ?? ''] ?? 'c.grade, c.name, st.full_name';
        $sql .= " ORDER BY $sort";

        $total = (int) DB::selectOne("SELECT COUNT(*) n FROM (" . preg_replace('/ ORDER BY .*$/s', '', $sql) . ") z", $b)->n;
        $per = min(max((int) ($q['per_page'] ?? 50), 1), 1000);
        $page = max((int) ($q['page'] ?? 1), 1);
        $rows = DB::select($sql . ' LIMIT ' . $per . ' OFFSET ' . (($page - 1) * $per), $b);
        $rows = array_map(function ($r) {
            $r = (array) $r;
            foreach (['billed', 'paid', 'outstanding', 'overdue', 'invoices'] as $k) $r[$k] = (int) $r[$k];
            $r['status'] = $r['billed'] === 0 ? 'none' : ($r['outstanding'] === 0 ? 'paid' : ($r['paid'] > 0 ? 'partial' : 'unpaid'));
            return $r;
        }, $rows);
        return ['rows' => $rows, 'total' => $total, 'page' => $page, 'per_page' => $per];
    }

    public function studentDetail(int $id, array $f): ?array
    {
        $st = DB::selectOne("SELECT st.id, st.code, st.full_name, st.gender, st.birth_date, st.status, c.name AS class_name, c.grade,
                t.full_name AS teacher FROM sm_students st
            LEFT JOIN sm_enrollments e ON e.student_id = st.id AND e.school_year_id = ?
            LEFT JOIN sm_classes c ON c.id = e.class_id LEFT JOIN sm_teachers t ON t.id = c.homeroom_teacher_id
            WHERE st.id = ?", [$f['year'], $id]);
        if (!$st) return null;

        $invs = DB::select("SELECT i.id, i.code, i.term, i.title, i.issue_date, i.due_date, i.subtotal, i.discount, i.total, i.status,
                COALESCE((SELECT SUM(p.amount) FROM sm_payments p WHERE p.invoice_id=i.id AND p.status='confirmed'),0) paid
            FROM sm_invoices i WHERE i.student_id = ? AND i.school_year_id = ? ORDER BY i.issue_date, i.id", [$id, $f['year']]);
        $ids = array_map(fn ($i) => $i->id, $invs);
        $lines = $ids ? DB::table('sm_invoice_lines')->whereIn('invoice_id', $ids)->get() : collect();
        $pays = $ids ? DB::table('sm_payments')->whereIn('invoice_id', $ids)->orderByDesc('paid_at')
            ->get(['id', 'invoice_id', 'receipt_code', 'amount', 'method', 'status', 'paid_at', 'confirmed_by', 'reference']) : collect();

        $billed = 0; $paid = 0;
        foreach ($invs as $i) {
            $i->paid = (int) $i->paid;
            $i->outstanding = $i->status === 'issued' ? max($i->total - $i->paid, 0) : 0;
            $i->lines = $lines->where('invoice_id', $i->id)->values();
            if ($i->status === 'issued') { $billed += $i->total; $paid += $i->paid; }
        }
        return ['student' => $st, 'invoices' => $invs, 'payments' => $pays,
            'totals' => ['billed' => (int) $billed, 'paid' => (int) $paid, 'outstanding' => max((int) $billed - (int) $paid, 0)]];
    }

    public function aging(array $f): array
    {
        [$inv, $ib] = $this->invSql($f);
        $buckets = DB::select("SELECT
                CASE WHEN due_date >= CURDATE() THEN 'b0'
                     WHEN DATEDIFF(CURDATE(), due_date) <= 30 THEN 'b1'
                     WHEN DATEDIFF(CURDATE(), due_date) <= 60 THEN 'b2'
                     WHEN DATEDIFF(CURDATE(), due_date) <= 90 THEN 'b3' ELSE 'b4' END AS bucket,
                COUNT(*) invoices, COUNT(DISTINCT student_id) students, SUM(outstanding) amount
            FROM ($inv) x WHERE outstanding > 0 GROUP BY bucket", $ib);
        $labels = ['b0' => 'Chưa đến hạn', 'b1' => 'Quá hạn 1–30 ngày', 'b2' => 'Quá hạn 31–60 ngày', 'b3' => 'Quá hạn 61–90 ngày', 'b4' => 'Quá hạn trên 90 ngày'];
        $map = [];
        foreach ($buckets as $b) $map[$b->bucket] = $b;
        $out = [];
        foreach ($labels as $k => $l) {
            $b = $map[$k] ?? null;
            $out[] = ['key' => $k, 'label' => $l, 'invoices' => (int) ($b->invoices ?? 0), 'students' => (int) ($b->students ?? 0), 'amount' => (int) ($b->amount ?? 0)];
        }
        return $out;
    }

    public function debtors(array $f, int $limit = 100): array
    {
        return $this->studentRows($f, ['status' => 'owing', 'sort' => 'outstanding', 'per_page' => $limit])['rows'];
    }

    public function cashflow(array $f, ?string $from, ?string $to): array
    {
        $g = array_merge($f, ['term' => null, 'class' => null, 'grade' => null]);
        [$inv, $ib] = $this->invSql($g);
        $mm = DB::selectOne("SELECT MIN(p.paid_at) a, MAX(p.paid_at) z FROM sm_payments p JOIN ($inv) x ON x.invoice_id=p.invoice_id WHERE p.status='confirmed'", $ib);
        $fromD = $from ?: substr((string) ($mm->a ?? date('Y-m-01')), 0, 7) . '-01';
        $toD = $to ?: date('Y-m-t', strtotime(max((string) ($mm->z ?? 'now'), date('Y-m-d'))));

        $feeIn = $this->monthMap("SELECT DATE_FORMAT(p.paid_at,'%Y-%m') m, SUM(p.amount) v FROM sm_payments p JOIN ($inv) x ON x.invoice_id=p.invoice_id
            WHERE p.status='confirmed' AND DATE(p.paid_at) BETWEEN ? AND ? GROUP BY m", array_merge($ib, [$fromD, $toD]));
        $otherIn = $this->monthMap("SELECT DATE_FORMAT(voucher_at,'%Y-%m') m, SUM(amount) v FROM cb_vouchers WHERE direction='in' AND status='approved'
            AND DATE(voucher_at) BETWEEN ? AND ? GROUP BY m", [$fromD, $toD]);
        $expA = $this->monthMap("SELECT DATE_FORMAT(spent_at,'%Y-%m') m, SUM(amount) v FROM sm_fin_expenses WHERE school_year_id=? AND status NOT IN ('cancelled','void','rejected')
            AND spent_at BETWEEN ? AND ? GROUP BY m", [$f['year'], $fromD, $toD]);
        $expB = $this->monthMap("SELECT DATE_FORMAT(voucher_at,'%Y-%m') m, SUM(amount) v FROM cb_vouchers WHERE direction='out' AND status='approved'
            AND DATE(voucher_at) BETWEEN ? AND ? GROUP BY m", [$fromD, $toD]);

        $months = []; $cum = 0;
        for ($d = strtotime($fromD), $i = 0; $d <= strtotime($toD) && $i < 48; $d = strtotime('+1 month', $d), $i++) {
            $m = date('Y-m', $d);
            $in = ($feeIn[$m] ?? 0) + ($otherIn[$m] ?? 0);
            $out = ($expA[$m] ?? 0) + ($expB[$m] ?? 0);
            $cum += $in - $out;
            $months[] = ['month' => $m, 'fee_income' => $feeIn[$m] ?? 0, 'other_income' => $otherIn[$m] ?? 0,
                'expense' => $out, 'net' => $in - $out, 'cumulative' => $cum];
        }

        $cats = [];
        try {
            $cats = DB::select("SELECT cat, SUM(v) amount FROM (
                    SELECT COALESCE(category,'Khác') cat, amount v FROM sm_fin_expenses WHERE school_year_id=? AND status NOT IN ('cancelled','void','rejected') AND spent_at BETWEEN ? AND ?
                    UNION ALL
                    SELECT COALESCE(c.name,'Khác') cat, v.amount v FROM cb_vouchers v LEFT JOIN cb_categories c ON c.id=v.category_id
                    WHERE v.direction='out' AND v.status='approved' AND DATE(v.voucher_at) BETWEEN ? AND ?) z GROUP BY cat ORDER BY amount DESC",
                [$f['year'], $fromD, $toD, $fromD, $toD]);
        } catch (\Throwable $e) {}

        $accounts = [];
        try {
            $accounts = DB::select("SELECT a.id, a.name, a.type, a.color, a.opening_balance +
                COALESCE((SELECT SUM(CASE WHEN v.direction='in' THEN v.amount WHEN v.direction='out' THEN -v.amount ELSE 0 END)
                          FROM cb_vouchers v WHERE v.account_id=a.id AND v.status='approved'),0) AS balance
                FROM cb_accounts a WHERE a.is_active=1 ORDER BY a.sort_order, a.id");
        } catch (\Throwable $e) {}

        return ['from' => $fromD, 'to' => $toD, 'months' => $months, 'expense_categories' => $cats, 'accounts' => $accounts];
    }

    private function monthMap(string $sql, array $b): array
    {
        $m = [];
        try { foreach (DB::select($sql, $b) as $r) $m[$r->m] = (int) $r->v; } catch (\Throwable $e) {}
        return $m;
    }

    public function transactions(array $f, array $q, bool $paged = true): array
    {
        $sql = "SELECT p.id, p.receipt_code, p.amount, p.method, p.status, p.paid_at, p.reference, p.confirmed_by, p.reject_reason,
                i.code AS invoice_code, i.term, st.id AS student_id, st.code AS student_code, st.full_name, c.name AS class_name
            FROM sm_payments p
            JOIN sm_invoices i ON i.id = p.invoice_id
            JOIN sm_students st ON st.id = p.student_id
            LEFT JOIN sm_enrollments e ON e.student_id = st.id AND e.school_year_id = i.school_year_id
            LEFT JOIN sm_classes c ON c.id = e.class_id
            WHERE i.school_year_id = ?";
        $b = [$f['year']];
        if ($f['term'])  { $sql .= ' AND i.term = ?'; $b[] = $f['term']; }
        if ($f['class']) { $sql .= ' AND e.class_id = ?'; $b[] = $f['class']; }
        if ($f['grade']) { $sql .= ' AND c.grade = ?'; $b[] = $f['grade']; }
        if (!empty($q['status']) && in_array($q['status'], ['confirmed', 'pending', 'rejected'], true)) { $sql .= ' AND p.status = ?'; $b[] = $q['status']; }
        if (!empty($q['method'])) { $sql .= ' AND p.method = ?'; $b[] = $q['method']; }
        if (!empty($q['from'])) { $sql .= ' AND DATE(p.paid_at) >= ?'; $b[] = $q['from']; }
        if (!empty($q['to']))   { $sql .= ' AND DATE(p.paid_at) <= ?'; $b[] = $q['to']; }
        $kw = trim((string) ($q['q'] ?? ''));
        if ($kw !== '') {
            $sql .= ' AND (p.receipt_code LIKE ? OR st.full_name LIKE ? OR st.code LIKE ? OR i.code LIKE ?)';
            array_push($b, "%$kw%", "%$kw%", "%$kw%", "%$kw%");
        }
        $sum = DB::selectOne("SELECT COUNT(*) n, COALESCE(SUM(amount),0) amount FROM ($sql) z", $b);
        $sql .= ' ORDER BY p.paid_at DESC, p.id DESC';
        if ($paged) {
            $per = min(max((int) ($q['per_page'] ?? 25), 1), 100);
            $page = max((int) ($q['page'] ?? 1), 1);
            $sql .= " LIMIT $per OFFSET " . (($page - 1) * $per);
        } else { $sql .= ' LIMIT 50000'; $per = 50000; $page = 1; }
        $rows = array_map(fn ($r) => (array) $r, DB::select($sql, $b));
        foreach ($rows as &$r) $r['amount'] = (int) $r['amount'];
        return ['rows' => $rows, 'total' => (int) $sum->n, 'sum_amount' => (int) $sum->amount, 'page' => $page, 'per_page' => $per];
    }

    private function alerts(array $f, array $k): array
    {
        $a = [];
        $vnd = fn ($n) => number_format($n, 0, ',', '.') . 'đ';
        if ($k['pending_count'] > 0) $a[] = ['level' => 'warn', 'title' => $k['pending_count'] . ' phiếu thu chờ xác nhận', 'text' => 'Tổng ' . $vnd($k['pending_amount']) . ' cần kế toán xác nhận đã nhận tiền.', 'tab' => 'transactions', 'status' => 'pending'];
        if ($k['overdue'] > 0) $a[] = ['level' => 'danger', 'title' => 'Công nợ quá hạn ' . $vnd($k['overdue']), 'text' => 'Có hóa đơn đã quá hạn thanh toán, nên nhắc nợ phụ huynh.', 'tab' => 'debt'];
        $low = array_values(array_filter($this->classRows(array_merge($f, ['class' => null])), fn ($c) => $c['billed'] > 0 && $c['rate'] < 50));
        if ($low) $a[] = ['level' => 'info', 'title' => count($low) . ' lớp thu dưới 50%', 'text' => 'Ví dụ: ' . implode(', ', array_map(fn ($c) => $c['name'], array_slice($low, 0, 4))) . '. Phối hợp với GVCN.', 'tab' => 'classes'];
        if ($k['rate'] >= 90) $a[] = ['level' => 'ok', 'title' => 'Tỷ lệ thu đạt ' . $k['rate'] . '%', 'text' => 'Kết quả thu năm học đang rất tốt.', 'tab' => 'overview'];
        return $a;
    }

    /* ---- Báo cáo đã lưu + nhật ký xuất (bảng rpt_saved_reports, rpt_export_logs có sẵn) ---- */
    public function saved(int $uid): array
    {
        return DB::table('rpt_saved_reports')->where('report_type', 'like', 'fin:%')->where('user_id', $uid)->orderByDesc('id')->get()->all();
    }

    public function saveReport(int $uid, string $name, string $type, array $params): int
    {
        return DB::table('rpt_saved_reports')->insertGetId([
            'user_id' => $uid, 'name' => mb_substr($name, 0, 120), 'report_type' => 'fin:' . $type,
            'params' => json_encode($params, JSON_UNESCAPED_UNICODE), 'created_at' => now(),
        ]);
    }

    public function deleteReport(int $uid, int $id): void
    {
        DB::table('rpt_saved_reports')->where('id', $id)->where('user_id', $uid)->where('report_type', 'like', 'fin:%')->delete();
    }

    public function logExport(int $uid, string $name, string $type, array $params, int $rows, ?string $ip): void
    {
        try {
            DB::table('rpt_export_logs')->insert(['user_id' => $uid, 'user_name' => $name, 'report_type' => 'fin:' . $type,
                'params' => json_encode($params, JSON_UNESCAPED_UNICODE), 'row_count' => $rows, 'ip' => $ip, 'created_at' => now()]);
        } catch (\Throwable $e) {}
    }
}
