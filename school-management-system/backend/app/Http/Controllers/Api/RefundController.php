<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use Carbon\Carbon;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;

/**
 * KẾ TOÁN – HOÀN TRẢ HỌC PHÍ (prefix kt/refunds, middleware FeeStaffToken).
 * Đường dẫn thật: /api/kt/refunds/...  (và /api/v1/kt/refunds/...)
 *
 * Dữ liệu: sm_rf_requests (đề nghị), sm_rf_events (dòng thời gian), sm_rf_settings (quy trình).
 * Đọc từ bảng học phí có sẵn: sm_invoices, sm_payments (chỉ phiếu 'confirmed'), sm_students, sm_enrollments, sm_classes.
 * KHÔNG sửa bảng cũ: tiền hoàn được ghi riêng, các báo cáo thu cũ vẫn giữ nguyên số liệu.
 *
 * Quy trình: draft → pending (gửi duyệt) → approved → paid | pending → rejected → (mở lại) draft | draft/pending/approved → cancelled.
 * Quy tắc tiền: tổng hoàn "đang hiệu lực" (pending/approved/paid) của 1 hóa đơn không vượt số đã thu; lý do nộp thừa/nộp trùng
 * chỉ hoàn tối đa phần thu vượt hóa đơn; hoàn theo 1 phiếu thu thì không vượt số tiền phiếu đó.
 */
class RefundController extends Controller
{
    private const TZ = 'Asia/Ho_Chi_Minh';
    public const REASONS = ['overpaid' => 'Nộp thừa tiền', 'duplicate' => 'Nộp trùng', 'cancelled' => 'Hủy khoản thu / hóa đơn', 'withdrawal' => 'Thôi học / chuyển trường', 'waiver' => 'Miễn giảm hồi tố', 'wrong' => 'Thu nhầm / sai số tiền', 'other' => 'Lý do khác'];
    public const METHODS = ['cash' => 'Tiền mặt', 'bank_transfer' => 'Chuyển khoản', 'ewallet' => 'Ví điện tử'];
    public const STATUSES = ['draft' => 'Nháp', 'pending' => 'Chờ duyệt', 'approved' => 'Đã duyệt – chờ chi', 'paid' => 'Đã chi', 'rejected' => 'Từ chối', 'cancelled' => 'Đã hủy'];
    private const ACTIVE = "('pending','approved','paid')";
    private const DEFAULTS = ['min_amount' => 10000, 'high_amount' => 5000000, 'allow_self_approve' => 1, 'sla_days' => 7, 'default_method' => 'bank_transfer', 'require_ref' => 1];

    /** Mọi route đều qua đây: chặn tài khoản học sinh / phụ huynh / giáo viên (kế toán, quản trị, BGH được dùng) */
    public function callAction($method, $parameters)
    {
        $u = null; try { $u = request()->user(); } catch (\Throwable $e) { }
        if ($u) {
            $roles = [strtolower((string) ($u->role ?? '')), strtolower((string) ($u->current_role ?? ''))];
            if (array_intersect($roles, ['student', 'parent', 'teacher', 'homeroom_teacher'])) return response()->json(['message' => 'Tài khoản này không được dùng chức năng hoàn trả học phí.'], 403);
        }
        return $this->{$method}(...array_values($parameters));
    }

    /* ---------- tiện ích ---------- */
    private function today(): string { return Carbon::now(self::TZ)->toDateString(); }
    private function now(): string { return now()->format('Y-m-d H:i:s'); }
    private function iso($v): ?string { return $v ? str_replace(' ', 'T', substr((string) $v, 0, 19)) . 'Z' : null; }
    private function okDate($s): bool { return is_string($s) && preg_match('/^\d{4}-\d{2}-\d{2}$/', $s) && date('Y-m-d', strtotime($s)) === $s; }
    private function like(string $q): string { return '%' . str_replace(['\\', '%', '_'], ['\\\\', '\\%', '\\_'], trim($q)) . '%'; }
    private function vnd(int $n): string { return number_format($n, 0, ',', '.') . ' đ'; }

    /** [tên đăng nhập, tên hiển thị] của kế toán đang đăng nhập (FeeStaffToken gắn vào request) */
    private function actor(Request $r): array
    {
        $s = null;
        try { $s = $r->attributes->get('kt_staff'); } catch (\Throwable $e) { }
        if (!$s) { try { $s = $r->user(); } catch (\Throwable $e) { } }
        if (is_object($s) && method_exists($s, 'toArray')) $s = $s->toArray();
        $s = (array) ($s ?: []);
        $u = (string) ($s['username'] ?? $s['email'] ?? $s['id'] ?? 'ketoan');
        $n = (string) ($s['name'] ?? $s['full_name'] ?? $u);
        return [mb_substr($u, 0, 60), mb_substr($n, 0, 120)];
    }

    private function cfg(): array
    {
        $o = self::DEFAULTS;
        try { foreach (DB::select('SELECT k, v FROM sm_rf_settings') as $x) if (array_key_exists($x->k, $o)) $o[$x->k] = is_int($o[$x->k]) ? (int) $x->v : (string) $x->v; } catch (\Throwable $e) { }
        return $o;
    }

    private function yid(Request $r): int
    {
        $y = (int) $r->query('year_id', 0);
        if ($y > 0 && DB::table('sm_school_years')->where('id', $y)->exists()) return $y;
        return (int) (DB::table('sm_school_years')->where('is_current', 1)->value('id') ?: DB::table('sm_school_years')->max('id'));
    }

    private function event(int $rid, string $action, ?string $from, ?string $to, string $actor, ?string $note = null): void
    {
        DB::table('sm_rf_events')->insert(['request_id' => $rid, 'action' => $action, 'from_status' => $from, 'to_status' => $to, 'actor' => $actor, 'note' => $note !== null && $note !== '' ? mb_substr($note, 0, 600) : null, 'created_at' => $this->now()]);
    }

    private function audit(Request $r, string $action, int $id, string $detail): void
    {
        try { [$u, $n] = $this->actor($r); DB::table('sm_fin_audit')->insert(['actor_id' => null, 'actor' => $n, 'action' => 'refund.' . $action, 'entity' => 'refund', 'entity_id' => $id, 'detail' => mb_substr($detail, 0, 500), 'ip' => $r->ip(), 'created_at' => $this->now()]); } catch (\Throwable $e) { /* chưa có bảng nhật ký thì bỏ qua */ }
    }

    private function pg(Request $r): array
    {
        $per = $r->boolean('export') ? min(5000, max(1, (int) $r->query('per', 5000))) : min(100, max(5, (int) $r->query('per', 20)));
        $page = max(1, (int) $r->query('page', 1));
        return [$page, $per, ($page - 1) * $per];
    }
    private function pm(int $total, int $page, int $per): array { return ['total' => $total, 'page' => $page, 'per' => $per, 'pages' => max(1, (int) ceil($total / max(1, $per)))]; }

    /** Từ ngày đến ngày (giờ Việt Nam) cho cột timestamp UTC */
    private function localDate(string $col): string { return "DATE(CONVERT_TZ($col, '+00:00', '+07:00'))"; }

    private function nextCode(): string
    {
        $y = Carbon::now(self::TZ)->format('Y'); $prefix = "RF-$y-";
        $max = DB::selectOne("SELECT MAX(code) m FROM sm_rf_requests WHERE code LIKE ?", [$prefix . '%'])->m;
        $n = $max ? (int) substr($max, strlen($prefix)) + 1 : 1;
        return $prefix . str_pad((string) $n, 5, '0', STR_PAD_LEFT);
    }

    /* ---------- tài chính của hóa đơn / phiếu thu ---------- */
    private function invPaid(int $invoiceId): int { return (int) DB::table('sm_payments')->where('invoice_id', $invoiceId)->where('status', 'confirmed')->sum('amount'); }
    private function invActive(int $invoiceId, int $exclude = 0): int { return (int) DB::selectOne('SELECT COALESCE(SUM(amount),0) n FROM sm_rf_requests WHERE invoice_id = ? AND status IN ' . self::ACTIVE . ' AND id <> ?', [$invoiceId, $exclude])->n; }
    private function payActive(int $paymentId, int $exclude = 0): int { return (int) DB::selectOne('SELECT COALESCE(SUM(amount),0) n FROM sm_rf_requests WHERE payment_id = ? AND status IN ' . self::ACTIVE . ' AND id <> ?', [$paymentId, $exclude])->n; }

    /** Số tiền tối đa còn hoàn được + lý do giới hạn */
    private function cap(object $inv, ?object $pay, string $reason, int $exclude = 0): array
    {
        $paid = $this->invPaid((int) $inv->id); $active = $this->invActive((int) $inv->id, $exclude);
        $max = $paid - $active; $why = 'Số đã thu của hóa đơn trừ các khoản đã/đang hoàn';
        if (in_array($reason, ['overpaid', 'duplicate'], true) && $inv->status !== 'cancelled') { $over = max(0, $paid - (int) $inv->total) - $active; if ($over < $max) { $max = $over; $why = 'Phần thu vượt hóa đơn (' . $this->vnd(max(0, $paid - (int) $inv->total)) . ') trừ các khoản đã/đang hoàn'; } }
        if ($pay) { $pa = (int) $pay->amount - $this->payActive((int) $pay->id, $exclude); if ($pa < $max) { $max = $pa; $why = 'Số tiền của phiếu thu ' . $pay->receipt_code . ' trừ các khoản đã/đang hoàn'; } }
        return [max(0, $max), $why];
    }

    /* ---------- định dạng ---------- */
    private const BASE = "FROM sm_rf_requests r JOIN sm_students s ON s.id = r.student_id LEFT JOIN sm_invoices i ON i.id = r.invoice_id
        LEFT JOIN (SELECT student_id, school_year_id, MIN(class_id) AS class_id FROM sm_enrollments GROUP BY student_id, school_year_id) e ON e.student_id = r.student_id AND e.school_year_id = r.school_year_id
        LEFT JOIN sm_classes c ON c.id = e.class_id LEFT JOIN sm_payments p ON p.id = r.payment_id";
    private const COLS = "r.*, s.code AS scode, s.full_name AS sname, i.code AS icode, i.title AS ititle, i.total AS itotal, c.name AS class_name, p.receipt_code AS pcode";

    private function fmt(object $x, string $me = '', ?array $cfg = null): array
    {
        $cfg = $cfg ?? $this->cfg(); $today = $this->today(); $open = in_array($x->status, ['pending', 'approved'], true);
        $due = $x->due_date; $overdue = $open && $due && $due < $today;
        return ['id' => (int) $x->id, 'code' => $x->code, 'status' => $x->status, 'status_label' => self::STATUSES[$x->status] ?? $x->status, 'reason' => $x->reason, 'reason_label' => self::REASONS[$x->reason] ?? $x->reason, 'reason_note' => $x->reason_note,
            'amount' => (int) $x->amount, 'method' => $x->method, 'method_label' => self::METHODS[$x->method] ?? $x->method, 'student_id' => (int) $x->student_id, 'scode' => $x->scode, 'sname' => $x->sname, 'class_name' => $x->class_name,
            'invoice_id' => $x->invoice_id ? (int) $x->invoice_id : null, 'icode' => $x->icode, 'ititle' => $x->ititle, 'payment_id' => $x->payment_id ? (int) $x->payment_id : null, 'pcode' => $x->pcode,
            'payee_name' => $x->payee_name, 'payee_phone' => $x->payee_phone, 'bank_name' => $x->bank_name, 'bank_account' => $x->bank_account, 'bank_holder' => $x->bank_holder,
            'due_date' => $due, 'overdue' => $overdue, 'overdue_days' => $overdue ? (int) ((strtotime($today) - strtotime($due)) / 86400) : 0, 'high' => (int) $x->amount >= (int) $cfg['high_amount'],
            'requested_by' => $x->requested_by, 'requested_name' => $x->requested_name, 'mine' => $me !== '' && $x->requested_by === $me, 'created_at' => $this->iso($x->created_at), 'submitted_at' => $this->iso($x->submitted_at),
            'decided_name' => $x->decided_name, 'decided_at' => $this->iso($x->decided_at), 'decide_note' => $x->decide_note, 'paid_at' => $this->iso($x->paid_at), 'paid_by' => $x->paid_by, 'paid_ref' => $x->paid_ref, 'paid_note' => $x->paid_note,
            'cancelled_at' => $this->iso($x->cancelled_at), 'cancel_note' => $x->cancel_note];
    }

    private function can(array $f, array $cfg, string $me): array
    {
        $st = $f['status']; $own = $f['mine'];
        return ['edit' => in_array($st, ['draft', 'pending'], true), 'submit' => $st === 'draft', 'approve' => $st === 'pending' && ($cfg['allow_self_approve'] || !$own), 'reject' => $st === 'pending' && ($cfg['allow_self_approve'] || !$own),
            'pay' => $st === 'approved', 'cancel' => in_array($st, ['draft', 'pending', 'approved'], true), 'reopen' => $st === 'rejected', 'self_blocked' => $st === 'pending' && !$cfg['allow_self_approve'] && $own];
    }

    private function load(int $id): object { $x = DB::selectOne('SELECT ' . self::COLS . ' ' . self::BASE . ' WHERE r.id = ?', [$id]); abort_unless($x, 404, 'Không tìm thấy đề nghị hoàn trả.'); return $x; }

    /* ================== TỔNG QUAN & CẤU HÌNH ================== */
    public function meta(Request $r)
    {
        [$u, $n] = $this->actor($r);
        $years = array_map(fn ($y) => ['id' => (int) $y->id, 'label' => $y->label ?? ('Năm ' . $y->id), 'current' => (bool) ($y->is_current ?? 0)], DB::select('SELECT * FROM sm_school_years ORDER BY id DESC'));
        return response()->json(['reasons' => self::REASONS, 'methods' => self::METHODS, 'statuses' => self::STATUSES, 'settings' => $this->cfg(), 'years' => $years, 'year_id' => $this->yid($r), 'today' => $this->today(), 'me' => ['username' => $u, 'name' => $n]]);
    }

    public function overview(Request $r)
    {
        [$u, $n] = $this->actor($r); $cfg = $this->cfg(); $today = $this->today(); $y = $this->yid($r);
        $cnt = ['draft' => 0, 'pending' => 0, 'approved' => 0, 'paid' => 0, 'rejected' => 0, 'cancelled' => 0]; $amt = $cnt;
        foreach (DB::select('SELECT status, COUNT(*) n, COALESCE(SUM(amount),0) a FROM sm_rf_requests WHERE school_year_id = ? GROUP BY status', [$y]) as $x) { $cnt[$x->status] = (int) $x->n; $amt[$x->status] = (int) $x->a; }
        $m1 = Carbon::now(self::TZ)->format('Y-m-01');
        $mp = DB::selectOne("SELECT COUNT(*) n, COALESCE(SUM(amount),0) a FROM sm_rf_requests WHERE status = 'paid' AND " . $this->localDate('paid_at') . ' >= ?', [$m1]);
        $over = (int) DB::selectOne("SELECT COUNT(*) n FROM sm_rf_requests WHERE status IN ('pending','approved') AND due_date < ?", [$today])->n;
        $high = (int) DB::selectOne("SELECT COUNT(*) n FROM sm_rf_requests WHERE status = 'pending' AND amount >= ?", [(int) $cfg['high_amount']])->n;
        $avg = DB::selectOne("SELECT AVG(TIMESTAMPDIFF(HOUR, submitted_at, paid_at)) h FROM sm_rf_requests WHERE status = 'paid' AND submitted_at IS NOT NULL AND paid_at >= ?", [date('Y-m-d', strtotime('-90 day'))])->h;
        $mine = (int) DB::selectOne("SELECT COUNT(*) n FROM sm_rf_requests WHERE status = 'draft' AND requested_by = ?", [$u])->n;
        $sugg = count($this->suggestionRows($y, 200));
        $months = []; for ($k = 5; $k >= 0; $k--) $months[Carbon::now(self::TZ)->subMonths($k)->format('Y-m')] = ['m' => '', 'paid' => 0, 'n' => 0, 'created' => 0];
        foreach (DB::select("SELECT DATE_FORMAT(CONVERT_TZ(paid_at, '+00:00', '+07:00'), '%Y-%m') ym, COUNT(*) n, SUM(amount) a FROM sm_rf_requests WHERE status = 'paid' AND paid_at >= ? GROUP BY ym", [date('Y-m-01', strtotime('-6 month'))]) as $x) if (isset($months[$x->ym])) { $months[$x->ym]['paid'] = (int) $x->a; $months[$x->ym]['n'] = (int) $x->n; }
        foreach (DB::select("SELECT DATE_FORMAT(CONVERT_TZ(created_at, '+00:00', '+07:00'), '%Y-%m') ym, COUNT(*) n FROM sm_rf_requests WHERE created_at >= ? GROUP BY ym", [date('Y-m-01', strtotime('-6 month'))]) as $x) if (isset($months[$x->ym])) $months[$x->ym]['created'] = (int) $x->n;
        $byReason = array_map(fn ($x) => ['reason' => $x->reason, 'label' => self::REASONS[$x->reason] ?? $x->reason, 'n' => (int) $x->n, 'amount' => (int) $x->a], DB::select("SELECT reason, COUNT(*) n, COALESCE(SUM(amount),0) a FROM sm_rf_requests WHERE school_year_id = ? AND status IN ('pending','approved','paid') GROUP BY reason ORDER BY a DESC", [$y]));
        $todo = [];
        foreach (DB::select('SELECT ' . self::COLS . ' ' . self::BASE . " WHERE r.status IN ('pending','approved') ORDER BY (r.due_date < ?) DESC, r.amount DESC, r.id LIMIT 8", [$today]) as $x) $todo[] = $this->fmt($x, $u, $cfg);
        $recent = array_map(fn ($e) => ['id' => (int) $e->id, 'request_id' => (int) $e->request_id, 'code' => $e->code, 'action' => $e->action, 'to_status' => $e->to_status, 'actor' => $e->actor, 'note' => $e->note, 'at' => $this->iso($e->created_at), 'sname' => $e->sname, 'amount' => (int) $e->amount],
            DB::select('SELECT e.*, r.code, r.amount, s.full_name sname FROM sm_rf_events e JOIN sm_rf_requests r ON r.id = e.request_id JOIN sm_students s ON s.id = r.student_id ORDER BY e.id DESC LIMIT 8'));
        return response()->json(['counts' => $cnt, 'amounts' => $amt, 'month' => ['paid' => (int) $mp->a, 'n' => (int) $mp->n], 'overdue' => $over, 'high_pending' => $high, 'avg_hours' => $avg !== null ? round((float) $avg, 1) : null, 'my_drafts' => $mine, 'suggestions' => $sugg,
            'months' => array_map(fn ($ym, $v) => ['ym' => $ym] + $v, array_keys($months), array_values($months)), 'by_reason' => $byReason, 'todo' => $todo, 'recent' => $recent, 'settings' => $cfg]);
    }

    /** Số nhỏ cho huy hiệu trên thanh tab (nhẹ) */
    public function badges(Request $r)
    {
        $today = $this->today(); $c = ['pending' => 0, 'approved' => 0];
        foreach (DB::select("SELECT status, COUNT(*) n FROM sm_rf_requests WHERE status IN ('pending','approved') GROUP BY status") as $x) $c[$x->status] = (int) $x->n;
        $over = (int) DB::selectOne("SELECT COUNT(*) n FROM sm_rf_requests WHERE status IN ('pending','approved') AND due_date < ?", [$today])->n;
        return response()->json(['pending' => $c['pending'], 'approved' => $c['approved'], 'overdue' => $over, 'suggestions' => count($this->suggestionRows($this->yid($r), 99))]);
    }

    public function settings(Request $r) { return response()->json($this->cfg()); }
    public function settingsSave(Request $r)
    {
        $min = (int) $r->input('min_amount', -1); abort_if($min < 1000 || $min > 100000000, 422, 'Số tiền hoàn tối thiểu từ 1.000 đến 100.000.000 đ.');
        $high = (int) $r->input('high_amount', -1); abort_if($high < $min || $high > 1000000000, 422, 'Mức "giá trị lớn" phải từ mức tối thiểu đến 1 tỷ đ.');
        $sla = (int) $r->input('sla_days', -1); abort_if($sla < 1 || $sla > 90, 422, 'Số ngày xử lý từ 1 đến 90.');
        $dm = (string) $r->input('default_method', ''); abort_unless(isset(self::METHODS[$dm]), 422, 'Hình thức chi mặc định không hợp lệ.');
        $v = ['min_amount' => (string) $min, 'high_amount' => (string) $high, 'sla_days' => (string) $sla, 'default_method' => $dm, 'allow_self_approve' => $r->boolean('allow_self_approve') ? '1' : '0', 'require_ref' => $r->boolean('require_ref') ? '1' : '0'];
        foreach ($v as $k => $val) { DB::table('sm_rf_settings')->where('k', $k)->exists() ? DB::table('sm_rf_settings')->where('k', $k)->update(['v' => $val]) : DB::table('sm_rf_settings')->insert(['k' => $k, 'v' => $val]); }
        $this->audit($r, 'settings', 0, 'Cập nhật cài đặt quy trình hoàn trả');
        return response()->json(['message' => 'Đã lưu cài đặt quy trình hoàn trả.'] + $this->cfg());
    }

    /* ================== TRA CỨU HỌC SINH / HÓA ĐƠN ================== */
    public function students(Request $r)
    {
        $q = trim((string) $r->query('q', '')); abort_if(mb_strlen($q) < 2, 422, 'Nhập ít nhất 2 ký tự (mã hoặc họ tên học sinh).');
        $y = $this->yid($r); $k = $this->like($q);
        $rows = DB::select("SELECT s.id, s.code, s.full_name, c.name class_name,
              (SELECT COALESCE(SUM(p.amount),0) FROM sm_payments p WHERE p.student_id = s.id AND p.status = 'confirmed') paid,
              (SELECT COALESCE(SUM(f.amount),0) FROM sm_rf_requests f WHERE f.student_id = s.id AND f.status IN " . self::ACTIVE . ') refunded
            FROM sm_students s LEFT JOIN (SELECT student_id, MIN(class_id) class_id FROM sm_enrollments WHERE school_year_id = ? GROUP BY student_id) e ON e.student_id = s.id LEFT JOIN sm_classes c ON c.id = e.class_id
            WHERE s.code LIKE ? OR s.full_name LIKE ? ORDER BY s.full_name LIMIT 15', [$y, $k, $k]);
        return response()->json(['data' => array_map(fn ($x) => ['id' => (int) $x->id, 'code' => $x->code, 'name' => $x->full_name, 'class_name' => $x->class_name, 'paid' => (int) $x->paid, 'refunded' => (int) $x->refunded], $rows)]);
    }

    public function studentFinance(Request $r, $id)
    {
        $s = DB::selectOne('SELECT s.id, s.code, s.full_name FROM sm_students s WHERE s.id = ?', [(int) $id]); abort_unless($s, 404, 'Không tìm thấy học sinh.');
        $invs = DB::select("SELECT i.id, i.code, i.title, i.status, i.total, i.due_date, i.school_year_id, y.label AS year_label, c.name AS class_name,
              (SELECT COALESCE(SUM(p.amount),0) FROM sm_payments p WHERE p.invoice_id = i.id AND p.status = 'confirmed') paid,
              (SELECT COALESCE(SUM(f.amount),0) FROM sm_rf_requests f WHERE f.invoice_id = i.id AND f.status IN " . self::ACTIVE . ') active
            FROM sm_invoices i LEFT JOIN sm_school_years y ON y.id = i.school_year_id
            LEFT JOIN (SELECT student_id, school_year_id, MIN(class_id) class_id FROM sm_enrollments GROUP BY student_id, school_year_id) e ON e.student_id = i.student_id AND e.school_year_id = i.school_year_id LEFT JOIN sm_classes c ON c.id = e.class_id
            WHERE i.student_id = ? ORDER BY i.id DESC LIMIT 40', [(int) $id]);
        $out = [];
        foreach ($invs as $i) {
            $pays = array_map(fn ($p) => ['id' => (int) $p->id, 'receipt_code' => $p->receipt_code, 'amount' => (int) $p->amount, 'method' => $p->method, 'reference' => $p->reference, 'paid_at' => $this->iso($p->paid_at), 'refunded' => (int) $p->ra, 'available' => max(0, (int) $p->amount - (int) $p->ra)],
                DB::select("SELECT p.*, (SELECT COALESCE(SUM(f.amount),0) FROM sm_rf_requests f WHERE f.payment_id = p.id AND f.status IN " . self::ACTIVE . ') ra FROM sm_payments p WHERE p.invoice_id = ? AND p.status = ? ORDER BY p.paid_at DESC, p.id DESC', [$i->id, 'confirmed']));
            $over = $i->status === 'cancelled' ? (int) $i->paid : max(0, (int) $i->paid - (int) $i->total);
            $out[] = ['id' => (int) $i->id, 'code' => $i->code, 'title' => $i->title, 'status' => $i->status, 'year_label' => $i->year_label, 'class_name' => $i->class_name, 'total' => (int) $i->total, 'paid' => (int) $i->paid, 'active_refund' => (int) $i->active,
                'overpaid' => max(0, $over - (int) $i->active), 'refundable' => max(0, (int) $i->paid - (int) $i->active), 'payments' => $pays];
        }
        return response()->json(['student' => ['id' => (int) $s->id, 'code' => $s->code, 'name' => $s->full_name], 'invoices' => $out]);
    }

    /* ================== DANH SÁCH & CHI TIẾT ================== */
    public function index(Request $r)
    {
        [$u] = $this->actor($r); $cfg = $this->cfg(); $today = $this->today(); [$page, $per, $off] = $this->pg($r);
        $w = ['1=1']; $b = [];
        $yr = (string) $r->query('year', 'all'); if ($yr === 'current') { $w[] = 'r.school_year_id = ?'; $b[] = $this->yid($r); } elseif (ctype_digit($yr) && (int) $yr > 0) { $w[] = 'r.school_year_id = ?'; $b[] = (int) $yr; }
        $st = (string) $r->query('status', 'all');
        if ($st === 'open') $w[] = "r.status IN ('pending','approved')"; elseif (isset(self::STATUSES[$st])) { $w[] = 'r.status = ?'; $b[] = $st; }
        $rs = (string) $r->query('reason', ''); if (isset(self::REASONS[$rs])) { $w[] = 'r.reason = ?'; $b[] = $rs; }
        $mt = (string) $r->query('method', ''); if (isset(self::METHODS[$mt])) { $w[] = 'r.method = ?'; $b[] = $mt; }
        if ($sid = (int) $r->query('student_id', 0)) { $w[] = 'r.student_id = ?'; $b[] = $sid; }
        if ($iid = (int) $r->query('invoice_id', 0)) { $w[] = 'r.invoice_id = ?'; $b[] = $iid; }
        $f = (string) $r->query('from', ''); $t = (string) $r->query('to', '');
        if ($this->okDate($f)) { $w[] = $this->localDate('r.created_at') . ' >= ?'; $b[] = $f; } if ($this->okDate($t)) { $w[] = $this->localDate('r.created_at') . ' <= ?'; $b[] = $t; }
        if ($r->boolean('overdue')) { $w[] = "r.status IN ('pending','approved') AND r.due_date < ?"; $b[] = $today; }
        if ($r->boolean('high')) { $w[] = 'r.amount >= ?'; $b[] = (int) $cfg['high_amount']; }
        if ($r->boolean('mine')) { $w[] = 'r.requested_by = ?'; $b[] = $u; }
        $q = trim((string) $r->query('q', '')); if ($q !== '') { $k = $this->like($q); $w[] = '(r.code LIKE ? OR s.full_name LIKE ? OR s.code LIKE ? OR r.payee_name LIKE ? OR i.code LIKE ?)'; array_push($b, $k, $k, $k, $k, $k); }
        $where = implode(' AND ', $w);
        $order = ['amount' => 'r.amount DESC, r.id DESC', 'due' => 'r.due_date IS NULL, r.due_date, r.id', 'old' => 'r.id ASC'][(string) $r->query('sort', '')] ?? 'r.id DESC';
        $total = (int) DB::selectOne("SELECT COUNT(*) n " . self::BASE . " WHERE $where", $b)->n;
        $sum = DB::selectOne("SELECT COALESCE(SUM(r.amount),0) a " . self::BASE . " WHERE $where", $b)->a;
        $rows = DB::select('SELECT ' . self::COLS . ' ' . self::BASE . " WHERE $where ORDER BY $order LIMIT $per OFFSET $off", $b);
        $counts = ['all' => 0, 'open' => 0]; foreach (array_keys(self::STATUSES) as $k) $counts[$k] = 0;
        foreach (DB::select('SELECT status, COUNT(*) n FROM sm_rf_requests GROUP BY status') as $x) { $counts[$x->status] = (int) $x->n; $counts['all'] += (int) $x->n; }
        $counts['open'] = $counts['pending'] + $counts['approved'];
        return response()->json(['counts' => $counts, 'sum' => (int) $sum, 'meta' => $this->pm($total, $page, $per), 'data' => array_map(fn ($x) => $this->fmt($x, $u, $cfg), $rows)]);
    }

    public function show(Request $r, $id)
    {
        [$u] = $this->actor($r); $cfg = $this->cfg(); $x = $this->load((int) $id); $f = $this->fmt($x, $u, $cfg);
        $ev = array_map(fn ($e) => ['id' => (int) $e->id, 'action' => $e->action, 'from' => $e->from_status, 'to' => $e->to_status, 'actor' => $e->actor, 'note' => $e->note, 'at' => $this->iso($e->created_at)], DB::select('SELECT * FROM sm_rf_events WHERE request_id = ? ORDER BY id', [(int) $id]));
        $fin = null; $warn = []; $inv = $x->invoice_id ? DB::table('sm_invoices')->where('id', $x->invoice_id)->first() : null; $pay = $x->payment_id ? DB::table('sm_payments')->where('id', $x->payment_id)->first() : null;
        if ($inv) {
            $paid = $this->invPaid((int) $inv->id); $active = $this->invActive((int) $inv->id); [$max, $why] = $this->cap($inv, $pay, $x->reason, (int) $x->id);
            $fin = ['invoice' => ['id' => (int) $inv->id, 'code' => $inv->code, 'title' => $inv->title, 'status' => $inv->status, 'total' => (int) $inv->total, 'paid' => $paid, 'active_refund' => $active], 'max_refund' => $max, 'cap_reason' => $why,
                'payment' => $pay ? ['id' => (int) $pay->id, 'receipt_code' => $pay->receipt_code, 'amount' => (int) $pay->amount, 'method' => $pay->method, 'reference' => $pay->reference, 'paid_at' => $this->iso($pay->paid_at)] : null];
            if (in_array($x->status, ['draft', 'pending', 'approved'], true)) {
                if ((int) $x->amount > $max) $warn[] = ['tone' => 'rose', 'text' => 'Số tiền hoàn (' . $this->vnd((int) $x->amount) . ') vượt mức còn hoàn được (' . $this->vnd($max) . ').'];
                if ($inv->status !== 'cancelled' && ($paid - $active - ($x->status === 'draft' ? (int) $x->amount : 0)) < (int) $inv->total) $warn[] = ['tone' => 'amber', 'text' => 'Sau khi hoàn, hóa đơn ' . $inv->code . ' có thể còn nợ học phí.'];
            }
        }
        if ($f['high'] && in_array($x->status, ['pending', 'approved'], true)) $warn[] = ['tone' => 'amber', 'text' => 'Khoản hoàn giá trị lớn (từ ' . $this->vnd((int) $cfg['high_amount']) . ') – cần ghi chú rõ khi duyệt.'];
        if ($f['overdue']) $warn[] = ['tone' => 'rose', 'text' => 'Quá hạn xử lý ' . $f['overdue_days'] . ' ngày (hạn ' . $x->due_date . ').'];
        $dups = DB::select("SELECT code, status, amount FROM sm_rf_requests WHERE invoice_id = ? AND id <> ? AND status IN ('draft','pending','approved')", [(int) ($x->invoice_id ?? 0), (int) $id]);
        if ($dups) $warn[] = ['tone' => 'sky', 'text' => 'Hóa đơn này còn ' . count($dups) . ' đề nghị khác đang xử lý: ' . implode(', ', array_map(fn ($d) => $d->code, $dups)) . '.'];
        $can = $this->can($f, $cfg, $u); if ($can['self_blocked']) $warn[] = ['tone' => 'amber', 'text' => 'Quy định của trường: người lập đề nghị không được tự duyệt. Hãy nhờ kế toán khác duyệt.'];
        return response()->json(['data' => $f, 'events' => $ev, 'finance' => $fin, 'warnings' => $warn, 'can' => $can, 'settings' => $cfg]);
    }

    /* ================== TẠO / SỬA ================== */
    private function readPayload(Request $r, ?object $cur): array
    {
        $cfg = $this->cfg(); $d = [];
        $sid = $cur ? (int) $cur->student_id : (int) $r->input('student_id', 0); abort_unless($sid && DB::table('sm_students')->where('id', $sid)->exists(), 422, 'Hãy chọn học sinh.');
        $iid = (int) $r->input('invoice_id', 0); abort_unless($iid, 422, 'Hãy chọn hóa đơn cần hoàn trả.');
        $inv = DB::table('sm_invoices')->where('id', $iid)->first(); abort_unless($inv && (int) $inv->student_id === $sid, 422, 'Hóa đơn không thuộc học sinh này.');
        $pid = (int) $r->input('payment_id', 0); $pay = null;
        if ($pid) { $pay = DB::table('sm_payments')->where('id', $pid)->first(); abort_unless($pay && (int) $pay->invoice_id === $iid && $pay->status === 'confirmed', 422, 'Phiếu thu không hợp lệ (phải là phiếu đã xác nhận của hóa đơn này).'); }
        $reason = (string) $r->input('reason', ''); abort_unless(isset(self::REASONS[$reason]), 422, 'Hãy chọn lý do hoàn trả.');
        $amount = (int) $r->input('amount', 0); abort_if($amount < (int) $cfg['min_amount'], 422, 'Số tiền hoàn tối thiểu là ' . $this->vnd((int) $cfg['min_amount']) . '.');
        [$max, $why] = $this->cap($inv, $pay, $reason, $cur ? (int) $cur->id : 0);
        abort_if($amount > $max, 422, 'Số tiền hoàn vượt mức còn hoàn được: ' . $this->vnd($max) . ' (' . $why . ').');
        $method = (string) $r->input('method', $cfg['default_method']); abort_unless(isset(self::METHODS[$method]), 422, 'Hình thức chi không hợp lệ.');
        $note = trim((string) $r->input('reason_note', '')); abort_if(mb_strlen($note) > 500, 422, 'Giải trình tối đa 500 ký tự.');
        $payee = trim((string) $r->input('payee_name', '')); abort_if(mb_strlen($payee) < 2 || mb_strlen($payee) > 120, 422, 'Nhập họ tên người nhận tiền (phụ huynh).');
        $phone = trim((string) $r->input('payee_phone', '')); abort_if($phone !== '' && !preg_match('/^[0-9 +().-]{8,20}$/', $phone), 422, 'Số điện thoại không hợp lệ.');
        $bank = ['bank_name' => trim((string) $r->input('bank_name', '')), 'bank_account' => trim((string) $r->input('bank_account', '')), 'bank_holder' => trim((string) $r->input('bank_holder', ''))];
        abort_if($bank['bank_account'] !== '' && !preg_match('/^[0-9A-Za-z .-]{4,40}$/', $bank['bank_account']), 422, 'Số tài khoản không hợp lệ.');
        if ($r->boolean('submit')) {
            abort_if(mb_strlen($note) < 5, 422, 'Hãy ghi giải trình lý do hoàn trả (ít nhất 5 ký tự) trước khi gửi duyệt.');
            if ($method === 'bank_transfer') abort_if($bank['bank_name'] === '' || $bank['bank_account'] === '' || $bank['bank_holder'] === '', 422, 'Chuyển khoản cần đủ: ngân hàng, số tài khoản, chủ tài khoản.');
        }
        return ['student_id' => $sid, 'invoice_id' => $iid, 'payment_id' => $pid ?: null, 'school_year_id' => $inv->school_year_id, 'reason' => $reason, 'reason_note' => $note ?: null, 'amount' => $amount, 'method' => $method, 'payee_name' => $payee, 'payee_phone' => $phone ?: null,
            'bank_name' => $bank['bank_name'] ?: null, 'bank_account' => $bank['bank_account'] ?: null, 'bank_holder' => mb_strtoupper($bank['bank_holder']) ?: null];
    }

    private function toPending(int $id, string $from, array $actor): void
    {
        $cfg = $this->cfg(); $due = date('Y-m-d', strtotime($this->today() . ' +' . (int) $cfg['sla_days'] . ' day'));
        $n = DB::table('sm_rf_requests')->where('id', $id)->where('status', $from)->update(['status' => 'pending', 'submitted_at' => $this->now(), 'due_date' => $due, 'updated_at' => $this->now()]);
        abort_if($n < 1, 409, 'Đề nghị vừa được xử lý ở nơi khác, hãy tải lại.');
        $this->event($id, 'submit', $from, 'pending', $actor[1], 'Gửi duyệt – hạn xử lý ' . $due);
    }

    public function store(Request $r)
    {
        $a = $this->actor($r); $d = $this->readPayload($r, null); $now = $this->now(); $id = 0;
        for ($try = 0; $try < 5 && !$id; $try++) {
            try { $id = DB::table('sm_rf_requests')->insertGetId($d + ['code' => $this->nextCode(), 'status' => 'draft', 'requested_by' => $a[0], 'requested_name' => $a[1], 'created_at' => $now, 'updated_at' => $now]); }
            catch (\Throwable $e) { if ($try === 4) throw $e; usleep(20000); }
        }
        $this->event($id, 'create', null, 'draft', $a[1], 'Lập đề nghị hoàn ' . $this->vnd($d['amount']));
        if ($r->boolean('submit')) $this->toPending($id, 'draft', $a);
        $x = DB::table('sm_rf_requests')->where('id', $id)->first();
        $this->audit($r, 'create', $id, "Lập đề nghị {$x->code} – " . $this->vnd($d['amount']));
        return response()->json(['id' => $id, 'code' => $x->code, 'status' => $x->status, 'message' => $r->boolean('submit') ? 'Đã gửi đề nghị hoàn trả chờ duyệt.' : 'Đã lưu nháp đề nghị hoàn trả.'], 201);
    }

    public function update(Request $r, $id)
    {
        $a = $this->actor($r); $cur = DB::table('sm_rf_requests')->where('id', (int) $id)->first(); abort_unless($cur, 404, 'Không tìm thấy đề nghị hoàn trả.');
        abort_unless(in_array($cur->status, ['draft', 'pending'], true), 422, 'Chỉ sửa được đề nghị đang nháp hoặc chờ duyệt.');
        $d = $this->readPayload($r, $cur); unset($d['student_id']);
        $n = DB::table('sm_rf_requests')->where('id', $cur->id)->whereIn('status', ['draft', 'pending'])->update($d + ['updated_at' => $this->now()]); abort_if($n < 1, 409, 'Đề nghị vừa được xử lý ở nơi khác, hãy tải lại.');
        $this->event((int) $cur->id, 'update', $cur->status, $cur->status, $a[1], 'Chỉnh sửa: ' . $this->vnd($d['amount']) . ' – ' . (self::REASONS[$d['reason']] ?? ''));
        if ($cur->status === 'draft' && $r->boolean('submit')) $this->toPending((int) $cur->id, 'draft', $a);
        $this->audit($r, 'update', (int) $cur->id, "Sửa đề nghị {$cur->code}");
        return response()->json(['id' => (int) $cur->id, 'message' => ($cur->status === 'draft' && $r->boolean('submit')) ? 'Đã gửi đề nghị chờ duyệt.' : 'Đã lưu thay đổi.']);
    }

    /* ================== CHUYỂN TRẠNG THÁI ================== */
    private function one(int $id): object { $c = DB::table('sm_rf_requests')->where('id', $id)->first(); abort_unless($c, 404, 'Không tìm thấy đề nghị hoàn trả.'); return $c; }
    private function recheck(object $c): void
    {
        $inv = DB::table('sm_invoices')->where('id', $c->invoice_id)->first(); $pay = $c->payment_id ? DB::table('sm_payments')->where('id', $c->payment_id)->first() : null; abort_unless($inv, 422, 'Hóa đơn gốc không còn tồn tại.');
        [$max, $why] = $this->cap($inv, $pay, $c->reason, (int) $c->id); abort_if((int) $c->amount > $max, 422, 'Số tiền hoàn (' . $this->vnd((int) $c->amount) . ') vượt mức còn hoàn được (' . $this->vnd($max) . '). Hãy sửa lại số tiền.');
    }

    public function submit(Request $r, $id)
    {
        $a = $this->actor($r); $c = $this->one((int) $id); abort_unless($c->status === 'draft', 422, 'Chỉ gửi duyệt được đề nghị đang nháp.');
        abort_if(mb_strlen((string) $c->reason_note) < 5, 422, 'Hãy ghi giải trình lý do (ít nhất 5 ký tự) trước khi gửi duyệt.');
        abort_if($c->method === 'bank_transfer' && (!$c->bank_name || !$c->bank_account || !$c->bank_holder), 422, 'Chuyển khoản cần đủ: ngân hàng, số tài khoản, chủ tài khoản.');
        $this->recheck($c); $this->toPending((int) $c->id, 'draft', $a); $this->audit($r, 'submit', (int) $c->id, "Gửi duyệt {$c->code}");
        return response()->json(['message' => 'Đã gửi duyệt.']);
    }

    private function decide(Request $r, int $id, string $to): array
    {
        $a = $this->actor($r); $cfg = $this->cfg(); $c = $this->one($id); abort_unless($c->status === 'pending', 422, 'Chỉ xử lý được đề nghị đang chờ duyệt.');
        abort_if(!$cfg['allow_self_approve'] && $c->requested_by === $a[0], 403, 'Quy định của trường: người lập đề nghị không được tự duyệt/từ chối.');
        $note = trim((string) $r->input('note', '')); abort_if(mb_strlen($note) > 500, 422, 'Ghi chú tối đa 500 ký tự.');
        if ($to === 'rejected') abort_if(mb_strlen($note) < 5, 422, 'Hãy nhập lý do từ chối (ít nhất 5 ký tự).');
        if ($to === 'approved') { abort_if((int) $c->amount >= (int) $cfg['high_amount'] && mb_strlen($note) < 5, 422, 'Khoản hoàn giá trị lớn: hãy ghi chú căn cứ duyệt (ít nhất 5 ký tự).'); $this->recheck($c); }
        $n = DB::table('sm_rf_requests')->where('id', $id)->where('status', 'pending')->update(['status' => $to, 'decided_by' => $a[0], 'decided_name' => $a[1], 'decided_at' => $this->now(), 'decide_note' => $note ?: null, 'updated_at' => $this->now()]);
        abort_if($n < 1, 409, 'Đề nghị vừa được xử lý ở nơi khác, hãy tải lại.');
        $this->event($id, $to === 'approved' ? 'approve' : 'reject', 'pending', $to, $a[1], $note);
        $this->audit($r, $to === 'approved' ? 'approve' : 'reject', $id, ($to === 'approved' ? 'Duyệt ' : 'Từ chối ') . $c->code);
        return [$c, $a];
    }
    public function approve(Request $r, $id) { $this->decide($r, (int) $id, 'approved'); return response()->json(['message' => 'Đã duyệt đề nghị hoàn trả – chuyển sang chờ chi tiền.']); }
    public function reject(Request $r, $id) { $this->decide($r, (int) $id, 'rejected'); return response()->json(['message' => 'Đã từ chối đề nghị hoàn trả.']); }

    private function payOne(Request $r, int $id, array $in): string
    {
        $a = $this->actor($r); $cfg = $this->cfg(); $c = $this->one($id); abort_unless($c->status === 'approved', 422, 'Chỉ chi được đề nghị đã duyệt.');
        $method = (string) ($in['method'] ?? $c->method); abort_unless(isset(self::METHODS[$method]), 422, 'Hình thức chi không hợp lệ.');
        $ref = trim((string) ($in['ref'] ?? '')); abort_if(mb_strlen($ref) > 80, 422, 'Mã giao dịch tối đa 80 ký tự.');
        abort_if($method !== 'cash' && $cfg['require_ref'] && mb_strlen($ref) < 4, 422, 'Hãy nhập mã giao dịch / số chứng từ chuyển khoản (ít nhất 4 ký tự).');
        $date = (string) ($in['date'] ?? ''); if ($date !== '') { abort_unless($this->okDate($date) && $date <= $this->today(), 422, 'Ngày chi không hợp lệ (không được ở tương lai).'); $at = Carbon::parse($date . ' ' . Carbon::now(self::TZ)->format('H:i:s'), self::TZ)->setTimezone('UTC')->format('Y-m-d H:i:s'); } else $at = $this->now();
        $note = trim((string) ($in['note'] ?? '')); abort_if(mb_strlen($note) > 300, 422, 'Ghi chú chi tối đa 300 ký tự.');
        if ($ref !== '') abort_if(DB::table('sm_rf_requests')->where('paid_ref', $ref)->where('id', '<>', $id)->where('status', 'paid')->exists(), 422, 'Mã giao dịch "' . $ref . '" đã được dùng cho một khoản hoàn khác.');
        $this->recheck($c);
        $n = DB::table('sm_rf_requests')->where('id', $id)->where('status', 'approved')->update(['status' => 'paid', 'method' => $method, 'paid_at' => $at, 'paid_by' => $a[1], 'paid_ref' => $ref ?: null, 'paid_note' => $note ?: null, 'updated_at' => $this->now()]);
        abort_if($n < 1, 409, 'Đề nghị vừa được xử lý ở nơi khác, hãy tải lại.');
        $this->event($id, 'pay', 'approved', 'paid', $a[1], 'Đã chi ' . $this->vnd((int) $c->amount) . ' (' . (self::METHODS[$method] ?? $method) . ')' . ($ref ? ' – mã ' . $ref : ''));
        $this->audit($r, 'pay', $id, "Chi hoàn {$c->code} – " . $this->vnd((int) $c->amount));
        return $c->code;
    }
    public function pay(Request $r, $id) { $this->payOne($r, (int) $id, ['method' => $r->input('method'), 'ref' => $r->input('ref'), 'date' => $r->input('date'), 'note' => $r->input('note')]); return response()->json(['message' => 'Đã ghi nhận chi tiền hoàn trả.']); }

    public function cancel(Request $r, $id)
    {
        $a = $this->actor($r); $c = $this->one((int) $id); abort_unless(in_array($c->status, ['draft', 'pending', 'approved'], true), 422, 'Chỉ hủy được đề nghị chưa chi tiền.');
        $note = trim((string) $r->input('note', '')); abort_if(mb_strlen($note) < 3 || mb_strlen($note) > 300, 422, 'Hãy nhập lý do hủy (3–300 ký tự).');
        $n = DB::table('sm_rf_requests')->where('id', $c->id)->whereIn('status', ['draft', 'pending', 'approved'])->update(['status' => 'cancelled', 'cancelled_at' => $this->now(), 'cancel_note' => $note, 'updated_at' => $this->now()]); abort_if($n < 1, 409, 'Đề nghị vừa được xử lý ở nơi khác, hãy tải lại.');
        $this->event((int) $c->id, 'cancel', $c->status, 'cancelled', $a[1], $note); $this->audit($r, 'cancel', (int) $c->id, "Hủy {$c->code}");
        return response()->json(['message' => 'Đã hủy đề nghị hoàn trả.']);
    }

    public function reopen(Request $r, $id)
    {
        $a = $this->actor($r); $c = $this->one((int) $id); abort_unless($c->status === 'rejected', 422, 'Chỉ mở lại được đề nghị bị từ chối.');
        $n = DB::table('sm_rf_requests')->where('id', $c->id)->where('status', 'rejected')->update(['status' => 'draft', 'decided_by' => null, 'decided_name' => null, 'decided_at' => null, 'decide_note' => null, 'updated_at' => $this->now()]); abort_if($n < 1, 409, 'Đề nghị vừa được xử lý ở nơi khác, hãy tải lại.');
        $this->event((int) $c->id, 'reopen', 'rejected', 'draft', $a[1], 'Mở lại để chỉnh sửa và gửi duyệt lại'); return response()->json(['message' => 'Đã chuyển về nháp để chỉnh sửa.']);
    }

    public function comment(Request $r, $id)
    {
        $a = $this->actor($r); $c = $this->one((int) $id); $body = trim((string) $r->input('body', '')); abort_if(mb_strlen($body) < 1 || mb_strlen($body) > 600, 422, 'Nội dung trao đổi từ 1 đến 600 ký tự.');
        $this->event((int) $c->id, 'comment', null, null, $a[1], $body); return response()->json(['message' => 'Đã ghi chú.'], 201);
    }

    /** Duyệt / chi hàng loạt: action = approve | pay (pay dùng chung mã giao dịch lô + ngày chi) */
    public function bulk(Request $r)
    {
        $ids = array_values(array_unique(array_map('intval', (array) $r->input('ids', [])))); abort_if(count($ids) < 1 || count($ids) > 100, 422, 'Chọn từ 1 đến 100 đề nghị.');
        $act = (string) $r->input('action', ''); abort_unless(in_array($act, ['approve', 'pay'], true), 422, 'Thao tác không hợp lệ.');
        $ok = 0; $fail = [];
        foreach ($ids as $id) {
            try {
                if ($act === 'approve') $this->decide($r, $id, 'approved'); else $this->payOne($r, $id, ['method' => $r->input('method'), 'ref' => $r->input('ref') ? $r->input('ref') . '-' . $id : '', 'date' => $r->input('date'), 'note' => $r->input('note')]);
                $ok++;
            } catch (\Throwable $e) { $c = DB::table('sm_rf_requests')->where('id', $id)->value('code'); $fail[] = ['id' => $id, 'code' => $c, 'error' => $e->getMessage()]; }
        }
        return response()->json(['ok' => $ok, 'failed' => $fail, 'message' => "Đã xử lý $ok/" . count($ids) . ' đề nghị' . ($fail ? ', ' . count($fail) . ' đề nghị không thực hiện được.' : '.')]);
    }

    /* ================== ĐỀ XUẤT TỰ ĐỘNG ================== */
    private function suggestionRows(int $y, int $limit = 100): array
    {
        $out = [];
        $rows = DB::select("SELECT i.id, i.code, i.title, i.status, i.total, i.student_id, s.code scode, s.full_name sname, c.name class_name,
              COALESCE(p.paid,0) paid, COALESCE(a.active,0) active
            FROM sm_invoices i JOIN sm_students s ON s.id = i.student_id
            JOIN (SELECT invoice_id, SUM(amount) paid FROM sm_payments WHERE status = 'confirmed' GROUP BY invoice_id) p ON p.invoice_id = i.id
            LEFT JOIN (SELECT invoice_id, SUM(amount) active FROM sm_rf_requests WHERE status IN " . self::ACTIVE . " GROUP BY invoice_id) a ON a.invoice_id = i.id
            LEFT JOIN (SELECT student_id, school_year_id, MIN(class_id) class_id FROM sm_enrollments GROUP BY student_id, school_year_id) e ON e.student_id = i.student_id AND e.school_year_id = i.school_year_id LEFT JOIN sm_classes c ON c.id = e.class_id
            WHERE i.school_year_id = ? AND ((i.status = 'cancelled' AND p.paid - COALESCE(a.active,0) > 0) OR (i.status <> 'cancelled' AND p.paid - i.total - COALESCE(a.active,0) > 0))
            ORDER BY (p.paid - i.total) DESC LIMIT $limit", [$y]);
        $seen = [];
        foreach ($rows as $x) {
            $cancelled = $x->status === 'cancelled'; $amt = $cancelled ? (int) $x->paid - (int) $x->active : (int) $x->paid - (int) $x->total - (int) $x->active; if ($amt <= 0) continue; $seen[(int) $x->id] = 1;
            $out[] = ['key' => 'i' . $x->id, 'type' => $cancelled ? 'cancelled' : 'overpaid', 'reason' => $cancelled ? 'cancelled' : 'overpaid', 'student_id' => (int) $x->student_id, 'scode' => $x->scode, 'sname' => $x->sname, 'class_name' => $x->class_name, 'invoice_id' => (int) $x->id, 'icode' => $x->code, 'ititle' => $x->title,
                'total' => (int) $x->total, 'paid' => (int) $x->paid, 'amount' => $amt, 'payment_id' => null, 'evidence' => $cancelled ? 'Hóa đơn đã hủy nhưng vẫn còn ' . $this->vnd($amt) . ' tiền đã thu.' : 'Đã thu ' . $this->vnd((int) $x->paid) . ' > hóa đơn ' . $this->vnd((int) $x->total) . '.'];
        }
        $dups = DB::select("SELECT p.id, p.receipt_code, p.amount, p.reference, p.invoice_id, p.student_id, i.code icode, i.title ititle, i.total, i.status istatus, s.code scode, s.full_name sname,
              (SELECT COALESCE(SUM(f.amount),0) FROM sm_rf_requests f WHERE f.payment_id = p.id AND f.status IN " . self::ACTIVE . ") ra
            FROM sm_payments p JOIN sm_invoices i ON i.id = p.invoice_id JOIN sm_students s ON s.id = p.student_id
            WHERE p.status = 'confirmed' AND i.school_year_id = ? AND p.reference IS NOT NULL AND p.reference <> '' AND p.id > (SELECT MIN(p2.id) FROM sm_payments p2 WHERE p2.reference = p.reference AND p2.status = 'confirmed')
            ORDER BY p.id DESC LIMIT 50", [$y]);
        foreach ($dups as $x) { if (isset($seen[(int) $x->invoice_id]) || (int) $x->ra >= (int) $x->amount) continue;
            $out[] = ['key' => 'p' . $x->id, 'type' => 'duplicate', 'reason' => 'duplicate', 'student_id' => (int) $x->student_id, 'scode' => $x->scode, 'sname' => $x->sname, 'class_name' => null, 'invoice_id' => (int) $x->invoice_id, 'icode' => $x->icode, 'ititle' => $x->ititle,
                'total' => (int) $x->total, 'paid' => (int) $x->amount, 'amount' => (int) $x->amount - (int) $x->ra, 'payment_id' => (int) $x->id, 'evidence' => 'Phiếu thu ' . $x->receipt_code . ' trùng mã giao dịch "' . $x->reference . '" với phiếu đã ghi nhận trước đó.']; }
        return array_slice($out, 0, $limit);
    }
    public function suggestions(Request $r)
    {
        $rows = $this->suggestionRows($this->yid($r)); $tot = array_sum(array_column($rows, 'amount'));
        return response()->json(['data' => $rows, 'summary' => ['count' => count($rows), 'amount' => $tot, 'overpaid' => count(array_filter($rows, fn ($x) => $x['type'] === 'overpaid')), 'cancelled' => count(array_filter($rows, fn ($x) => $x['type'] === 'cancelled')), 'duplicate' => count(array_filter($rows, fn ($x) => $x['type'] === 'duplicate'))]]);
    }

    /* ================== SỔ CHI & BÁO CÁO ================== */
    public function ledger(Request $r)
    {
        $today = $this->today(); $from = (string) $r->query('from', date('Y-m-01', strtotime($today))); $to = (string) $r->query('to', $today); abort_unless($this->okDate($from) && $this->okDate($to) && $from <= $to, 422, 'Khoảng ngày không hợp lệ.');
        [$page, $per, $off] = $this->pg($r); $w = "r.status = 'paid' AND " . $this->localDate('r.paid_at') . ' BETWEEN ? AND ?'; $b = [$from, $to];
        $mt = (string) $r->query('method', ''); if (isset(self::METHODS[$mt])) { $w .= ' AND r.method = ?'; $b[] = $mt; }
        $q = trim((string) $r->query('q', '')); if ($q !== '') { $k = $this->like($q); $w .= ' AND (r.code LIKE ? OR s.full_name LIKE ? OR s.code LIKE ? OR r.paid_ref LIKE ? OR r.payee_name LIKE ?)'; array_push($b, $k, $k, $k, $k, $k); }
        $tot = DB::selectOne('SELECT COUNT(*) n, COALESCE(SUM(r.amount),0) a ' . self::BASE . " WHERE $w", $b);
        $byM = []; foreach (DB::select('SELECT r.method, COUNT(*) n, SUM(r.amount) a ' . self::BASE . " WHERE $w GROUP BY r.method ORDER BY a DESC", $b) as $x) $byM[] = ['method' => $x->method, 'label' => self::METHODS[$x->method] ?? $x->method, 'n' => (int) $x->n, 'amount' => (int) $x->a];
        $byD = []; foreach (DB::select('SELECT ' . $this->localDate('r.paid_at') . ' d, COUNT(*) n, SUM(r.amount) a ' . self::BASE . " WHERE $w GROUP BY d ORDER BY d", $b) as $x) $byD[] = ['d' => $x->d, 'n' => (int) $x->n, 'amount' => (int) $x->a];
        $rows = DB::select('SELECT ' . self::COLS . ' ' . self::BASE . " WHERE $w ORDER BY r.paid_at DESC, r.id DESC LIMIT $per OFFSET $off", $b); [$u] = $this->actor($r); $cfg = $this->cfg();
        return response()->json(['from' => $from, 'to' => $to, 'total' => ['n' => (int) $tot->n, 'amount' => (int) $tot->a], 'by_method' => $byM, 'by_day' => $byD, 'meta' => $this->pm((int) $tot->n, $page, $per), 'data' => array_map(fn ($x) => $this->fmt($x, $u, $cfg), $rows)]);
    }

    public function report(Request $r)
    {
        $y = (string) $r->query('year', 'current'); $yid = $y === 'all' ? 0 : ($y === 'current' ? $this->yid($r) : (int) $y); $yw = $yid ? ' AND r.school_year_id = ' . $yid : '';
        $st = array_fill_keys(array_keys(self::STATUSES), ['n' => 0, 'amount' => 0]); foreach (DB::select("SELECT r.status, COUNT(*) n, COALESCE(SUM(r.amount),0) a FROM sm_rf_requests r WHERE 1=1$yw GROUP BY r.status") as $x) $st[$x->status] = ['n' => (int) $x->n, 'amount' => (int) $x->a];
        $reason = array_map(fn ($x) => ['reason' => $x->reason, 'label' => self::REASONS[$x->reason] ?? $x->reason, 'n' => (int) $x->n, 'amount' => (int) $x->a], DB::select("SELECT r.reason, COUNT(*) n, COALESCE(SUM(r.amount),0) a FROM sm_rf_requests r WHERE r.status IN ('pending','approved','paid')$yw GROUP BY r.reason ORDER BY a DESC"));
        $method = array_map(fn ($x) => ['method' => $x->method, 'label' => self::METHODS[$x->method] ?? $x->method, 'n' => (int) $x->n, 'amount' => (int) $x->a], DB::select("SELECT r.method, COUNT(*) n, COALESCE(SUM(r.amount),0) a FROM sm_rf_requests r WHERE r.status = 'paid'$yw GROUP BY r.method ORDER BY a DESC"));
        $month = array_map(fn ($x) => ['ym' => $x->ym, 'n' => (int) $x->n, 'amount' => (int) $x->a], DB::select("SELECT DATE_FORMAT(CONVERT_TZ(r.paid_at, '+00:00', '+07:00'), '%Y-%m') ym, COUNT(*) n, SUM(r.amount) a FROM sm_rf_requests r WHERE r.status = 'paid'$yw GROUP BY ym ORDER BY ym"));
        $cls = array_map(fn ($x) => ['class_name' => $x->cn ?: 'Chưa xếp lớp', 'n' => (int) $x->n, 'amount' => (int) $x->a], DB::select("SELECT c.name cn, COUNT(*) n, SUM(r.amount) a FROM sm_rf_requests r LEFT JOIN (SELECT student_id, school_year_id, MIN(class_id) class_id FROM sm_enrollments GROUP BY student_id, school_year_id) e ON e.student_id = r.student_id AND e.school_year_id = r.school_year_id LEFT JOIN sm_classes c ON c.id = e.class_id WHERE r.status = 'paid'$yw GROUP BY c.name ORDER BY a DESC LIMIT 10"));
        $sla = DB::selectOne("SELECT AVG(TIMESTAMPDIFF(HOUR, r.submitted_at, r.decided_at)) h1, AVG(TIMESTAMPDIFF(HOUR, r.decided_at, r.paid_at)) h2, AVG(TIMESTAMPDIFF(HOUR, r.submitted_at, r.paid_at)) h3,
              SUM(CASE WHEN r.paid_at IS NOT NULL AND r.due_date IS NOT NULL AND DATE(CONVERT_TZ(r.paid_at, '+00:00', '+07:00')) <= r.due_date THEN 1 ELSE 0 END) ontime, SUM(CASE WHEN r.paid_at IS NOT NULL AND r.due_date IS NOT NULL THEN 1 ELSE 0 END) done FROM sm_rf_requests r WHERE r.status = 'paid'$yw");
        $decided = (int) $st['paid']['n'] + (int) $st['approved']['n'] + (int) $st['rejected']['n'];
        $repeat = array_map(fn ($x) => ['student_id' => (int) $x->student_id, 'scode' => $x->scode, 'sname' => $x->sname, 'n' => (int) $x->n, 'amount' => (int) $x->a], DB::select("SELECT r.student_id, s.code scode, s.full_name sname, COUNT(*) n, SUM(r.amount) a FROM sm_rf_requests r JOIN sm_students s ON s.id = r.student_id WHERE r.status IN ('pending','approved','paid')$yw GROUP BY r.student_id, s.code, s.full_name HAVING COUNT(*) >= 2 ORDER BY n DESC, a DESC LIMIT 10"));
        $hl = fn ($v) => $v !== null ? round((float) $v, 1) : null;
        return response()->json(['status' => $st, 'by_reason' => $reason, 'by_method' => $method, 'by_month' => $month, 'by_class' => $cls, 'repeat' => $repeat,
            'totals' => ['paid_amount' => $st['paid']['amount'], 'paid_n' => $st['paid']['n'], 'open_amount' => $st['pending']['amount'] + $st['approved']['amount'], 'open_n' => $st['pending']['n'] + $st['approved']['n'], 'reject_rate' => $decided > 0 ? round($st['rejected']['n'] / $decided * 100, 1) : null],
            'sla' => ['submit_to_decide_h' => $hl($sla->h1), 'decide_to_pay_h' => $hl($sla->h2), 'total_h' => $hl($sla->h3), 'ontime_pct' => (int) $sla->done > 0 ? round((int) $sla->ontime / (int) $sla->done * 100, 1) : null],
            'years' => array_map(fn ($yy) => ['id' => (int) $yy->id, 'label' => $yy->label ?? ('Năm ' . $yy->id)], DB::select('SELECT * FROM sm_school_years ORDER BY id DESC'))]);
    }
}
