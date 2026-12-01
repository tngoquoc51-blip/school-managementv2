<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use Carbon\Carbon;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;

/**
 * KẾ TOÁN – PHIẾU CHI (prefix v1/accountant/vouchers → /api/v1/accountant/vouchers/...).
 *
 * Bảng riêng: pv_vouchers, pv_items, pv_events, pv_payees, pv_categories, pv_budgets, pv_settings (file PV01).
 * Liên kết: đọc fee_receipts / sm_payments (thu) để đối chiếu thu – chi; liên kết sm_rf_requests (hoàn trả học phí):
 *   phiếu chi lập từ 1 đề nghị hoàn trả đã duyệt → khi CHI, đề nghị hoàn trả tự chuyển sang "đã chi" (cùng 1 giao dịch).
 * KHÔNG sửa bảng cũ ngoài việc đánh dấu đã chi cho đề nghị hoàn trả.
 *
 * Quy trình: draft → pending → approved → paid | pending → rejected → (mở lại) draft | draft/pending/approved → cancelled.
 * Chuyển trạng thái là "UPDATE ... WHERE status = ?" nguyên tử (409 nếu có người xử lý trước).
 */
class VoucherController extends Controller
{
    private const TZ = 'Asia/Ho_Chi_Minh';
    public const METHODS = ['cash' => 'Tiền mặt', 'bank_transfer' => 'Chuyển khoản', 'ewallet' => 'Ví điện tử'];
    public const STATUSES = ['draft' => 'Nháp', 'pending' => 'Chờ duyệt', 'approved' => 'Đã duyệt – chờ chi', 'paid' => 'Đã chi', 'rejected' => 'Từ chối', 'cancelled' => 'Đã hủy'];
    public const KINDS = ['company' => 'Nhà cung cấp / doanh nghiệp', 'person' => 'Cá nhân', 'staff' => 'Cán bộ, giáo viên, nhân viên', 'parent' => 'Phụ huynh / học sinh'];
    public const GROUPS = ['operation' => 'Vận hành', 'salary' => 'Lương & thu nhập', 'utility' => 'Điện nước', 'repair' => 'Sửa chữa', 'equipment' => 'Thiết bị', 'activity' => 'Hoạt động', 'refund' => 'Hoàn trả', 'tax' => 'Thuế & bảo hiểm', 'other' => 'Khác'];
    private const COMMITTED = "('approved','paid')";
    private const DEFAULTS = ['high_amount' => 10000000, 'allow_self_approve' => 1, 'sla_days' => 5, 'default_method' => 'bank_transfer', 'require_ref' => 1, 'budget_warn_percent' => 80, 'block_over_budget' => 0];
    private const MAX_TOTAL = 10000000000;

    /** Chặn tài khoản học sinh / phụ huynh / giáo viên */
    public function callAction($method, $parameters)
    {
        $u = null; try { $u = request()->user(); } catch (\Throwable $e) { }
        if ($u) {
            $roles = [strtolower((string) ($u->role ?? '')), strtolower((string) ($u->current_role ?? ''))];
            if (array_intersect($roles, ['student', 'parent', 'teacher', 'homeroom_teacher'])) return response()->json(['message' => 'Tài khoản này không được dùng chức năng phiếu chi.'], 403);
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
    private function lc(string $col): string { return "DATE(CONVERT_TZ($col, '+00:00', '+07:00'))"; }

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
        try { foreach (DB::select('SELECT k, v FROM pv_settings') as $x) if (array_key_exists($x->k, $o)) $o[$x->k] = is_int($o[$x->k]) ? (int) $x->v : (string) $x->v; } catch (\Throwable $e) { }
        return $o;
    }

    private function yid(Request $r): int
    {
        try {
            $y = (int) $r->query('year_id', 0);
            if ($y > 0 && DB::table('sm_school_years')->where('id', $y)->exists()) return $y;
            return (int) (DB::table('sm_school_years')->where('is_current', 1)->value('id') ?: DB::table('sm_school_years')->max('id'));
        } catch (\Throwable $e) { return 0; }
    }

    private function event(int $vid, string $action, ?string $from, ?string $to, string $actor, ?string $note = null): void
    {
        DB::table('pv_events')->insert(['voucher_id' => $vid, 'action' => $action, 'from_status' => $from, 'to_status' => $to, 'actor' => $actor, 'note' => $note !== null && $note !== '' ? mb_substr($note, 0, 600) : null, 'created_at' => $this->now()]);
    }

    private function audit(Request $r, string $action, int $id, string $detail): void
    {
        try { [$u, $n] = $this->actor($r); DB::table('sm_fin_audit')->insert(['actor_id' => null, 'actor' => $n, 'action' => 'voucher.' . $action, 'entity' => 'voucher', 'entity_id' => $id, 'detail' => mb_substr($detail, 0, 500), 'ip' => $r->ip(), 'created_at' => $this->now()]); } catch (\Throwable $e) { /* chưa có bảng nhật ký thì bỏ qua */ }
    }

    private function pg(Request $r): array
    {
        $per = $r->boolean('export') ? min(5000, max(1, (int) $r->query('per', 5000))) : min(100, max(5, (int) $r->query('per', 20)));
        $page = max(1, (int) $r->query('page', 1));
        return [$page, $per, ($page - 1) * $per];
    }
    private function pm(int $total, int $page, int $per): array { return ['total' => $total, 'page' => $page, 'per' => $per, 'pages' => max(1, (int) ceil($total / max(1, $per)))]; }

    private function nextCode(): string
    {
        $y = Carbon::now(self::TZ)->format('Y'); $prefix = "PC-$y-";
        $max = DB::selectOne('SELECT MAX(code) m FROM pv_vouchers WHERE code LIKE ?', [$prefix . '%'])->m;
        $n = $max ? (int) substr($max, strlen($prefix)) + 1 : 1;
        return $prefix . str_pad((string) $n, 5, '0', STR_PAD_LEFT);
    }

    /* ---------- ngân sách ---------- */
    private function budgetOf(int $year, ?int $cat): array
    {
        if (!$year || !$cat) return [0, 0, 0];
        $b = (int) (DB::table('pv_budgets')->where('school_year_id', $year)->where('category_id', $cat)->value('amount') ?: 0);
        $c = (int) DB::selectOne('SELECT COALESCE(SUM(total_amount),0) n FROM pv_vouchers WHERE school_year_id = ? AND category_id = ? AND status IN ' . self::COMMITTED, [$year, $cat])->n;
        $p = (int) DB::selectOne("SELECT COALESCE(SUM(total_amount),0) n FROM pv_vouchers WHERE school_year_id = ? AND category_id = ? AND status = 'pending'", [$year, $cat])->n;
        return [$b, $c, $p];
    }

    /* ---------- định dạng ---------- */
    private const BASE = 'FROM pv_vouchers v LEFT JOIN pv_categories c ON c.id = v.category_id';
    private const COLS = 'v.*, c.name AS cat_name, c.color AS cat_color, c.code AS cat_code';

    private function fmt(object $x, string $me = '', ?array $cfg = null): array
    {
        $cfg = $cfg ?? $this->cfg(); $today = $this->today(); $open = in_array($x->status, ['pending', 'approved'], true);
        $due = $x->due_date; $overdue = $open && $due && $due < $today;
        return ['id' => (int) $x->id, 'code' => $x->code, 'status' => $x->status, 'status_label' => self::STATUSES[$x->status] ?? $x->status,
            'voucher_date' => $x->voucher_date, 'category_id' => $x->category_id ? (int) $x->category_id : null, 'cat_name' => $x->cat_name, 'cat_color' => $x->cat_color, 'cat_code' => $x->cat_code,
            'payee_id' => $x->payee_id ? (int) $x->payee_id : null, 'payee_name' => $x->payee_name, 'payee_phone' => $x->payee_phone, 'bank_name' => $x->bank_name, 'bank_account' => $x->bank_account, 'bank_holder' => $x->bank_holder,
            'method' => $x->method, 'method_label' => self::METHODS[$x->method] ?? $x->method, 'purpose' => $x->purpose, 'description' => $x->description, 'doc_no' => $x->doc_no,
            'total_amount' => (int) $x->total_amount, 'due_date' => $due, 'overdue' => $overdue, 'overdue_days' => $overdue ? (int) ((strtotime($today) - strtotime($due)) / 86400) : 0, 'high' => (int) $x->total_amount >= (int) $cfg['high_amount'],
            'ref_type' => $x->ref_type, 'ref_id' => $x->ref_id ? (int) $x->ref_id : null, 'ref_code' => $x->ref_code,
            'requested_by' => $x->requested_by, 'requested_name' => $x->requested_name, 'mine' => $me !== '' && $x->requested_by === $me, 'created_at' => $this->iso($x->created_at), 'submitted_at' => $this->iso($x->submitted_at),
            'decided_name' => $x->decided_name, 'decided_at' => $this->iso($x->decided_at), 'decide_note' => $x->decide_note,
            'paid_at' => $this->iso($x->paid_at), 'paid_by' => $x->paid_by, 'paid_ref' => $x->paid_ref, 'paid_note' => $x->paid_note, 'cancelled_at' => $this->iso($x->cancelled_at), 'cancel_note' => $x->cancel_note];
    }

    private function can(array $f, array $cfg, string $me): array
    {
        $s = $f['status']; $self = $f['requested_by'] === $me;
        $selfBlock = !$cfg['allow_self_approve'] && $self;
        return ['edit' => $s === 'draft', 'submit' => $s === 'draft', 'approve' => $s === 'pending' && !$selfBlock, 'reject' => $s === 'pending' && !$selfBlock, 'pay' => $s === 'approved',
            'cancel' => in_array($s, ['draft', 'pending', 'approved'], true), 'reopen' => $s === 'rejected', 'delete' => $s === 'draft', 'self_blocked' => $s === 'pending' && $selfBlock, 'print' => true];
    }

    /* ================== DANH MỤC DÙNG CHUNG ================== */
    public function meta(Request $r)
    {
        $a = $this->actor($r); $years = [];
        try { $years = DB::table('sm_school_years')->orderByDesc('id')->get()->map(fn ($y) => ['id' => (int) $y->id, 'label' => $y->label, 'is_current' => (int) $y->is_current === 1])->all(); } catch (\Throwable $e) { }
        $cats = DB::table('pv_categories')->orderBy('sort_order')->orderBy('id')->get()->map(fn ($c) => ['id' => (int) $c->id, 'code' => $c->code, 'name' => $c->name, 'grp' => $c->grp, 'color' => $c->color, 'is_active' => (int) $c->is_active === 1])->all();
        return response()->json(['statuses' => self::STATUSES, 'methods' => self::METHODS, 'kinds' => self::KINDS, 'groups' => self::GROUPS, 'categories' => $cats, 'years' => $years, 'year_id' => $this->yid($r), 'settings' => $this->cfg(), 'me' => ['username' => $a[0], 'name' => $a[1]], 'today' => $this->today()]);
    }

    public function badges(Request $r)
    {
        $today = $this->today(); $a = $this->actor($r);
        $c = DB::selectOne("SELECT SUM(status='pending') pending, SUM(status='approved') approved, SUM(status='draft' AND requested_by = ?) drafts, SUM(status IN ('pending','approved') AND due_date < ?) overdue FROM pv_vouchers", [$a[0], $today]);
        $ref = 0; try { $ref = count($this->refundRows()); } catch (\Throwable $e) { }
        return response()->json(['pending' => (int) $c->pending, 'approved' => (int) $c->approved, 'drafts' => (int) $c->drafts, 'overdue' => (int) $c->overdue, 'refundables' => $ref]);
    }

    public function settings(Request $r) { return response()->json($this->cfg()); }

    public function settingsSave(Request $r)
    {
        $in = (array) $r->input('settings', $r->query()); $cfg = $this->cfg(); $put = [];
        if (isset($in['high_amount'])) { $v = (int) $in['high_amount']; abort_if($v < 0 || $v > self::MAX_TOTAL, 422, 'Mức giá trị lớn không hợp lệ.'); $put['high_amount'] = $v; }
        if (isset($in['sla_days'])) { $v = (int) $in['sla_days']; abort_if($v < 1 || $v > 60, 422, 'Hạn xử lý từ 1 đến 60 ngày.'); $put['sla_days'] = $v; }
        if (isset($in['default_method'])) { abort_unless(isset(self::METHODS[$in['default_method']]), 422, 'Hình thức chi mặc định không hợp lệ.'); $put['default_method'] = $in['default_method']; }
        if (isset($in['budget_warn_percent'])) { $v = (int) $in['budget_warn_percent']; abort_if($v < 10 || $v > 100, 422, 'Ngưỡng cảnh báo ngân sách từ 10 đến 100%.'); $put['budget_warn_percent'] = $v; }
        foreach (['allow_self_approve', 'require_ref', 'block_over_budget'] as $k) if (isset($in[$k])) $put[$k] = in_array($in[$k], [1, '1', true, 'true'], true) ? 1 : 0;
        foreach ($put as $k => $v) DB::statement('INSERT INTO pv_settings (k, v) VALUES (?, ?) ON DUPLICATE KEY UPDATE v = VALUES(v)', [$k, (string) $v]);
        $this->audit($r, 'settings', 0, 'Đổi cấu hình phiếu chi: ' . json_encode($put, JSON_UNESCAPED_UNICODE));
        return response()->json(['message' => 'Đã lưu cấu hình.', 'settings' => $this->cfg()]);
    }

    /* ================== DANH SÁCH / CHI TIẾT ================== */
    public function index(Request $r)
    {
        [$page, $per, $off] = $this->pg($r); $cfg = $this->cfg(); $a = $this->actor($r); $today = $this->today();
        $w = []; $b = [];
        $st = (string) $r->query('status', '');
        if ($st === 'open') $w[] = "v.status IN ('pending','approved')";
        elseif ($st !== '') { $l = array_values(array_intersect(array_keys(self::STATUSES), explode(',', $st))); if ($l) { $w[] = 'v.status IN (' . implode(',', array_fill(0, count($l), '?')) . ')'; $b = array_merge($b, $l); } }
        if (($y = (int) $r->query('year_id', 0)) > 0) { $w[] = 'v.school_year_id = ?'; $b[] = $y; }
        if (($cid = (int) $r->query('category_id', 0)) > 0) { $w[] = 'v.category_id = ?'; $b[] = $cid; }
        if (($pid = (int) $r->query('payee_id', 0)) > 0) { $w[] = 'v.payee_id = ?'; $b[] = $pid; }
        if (isset(self::METHODS[(string) $r->query('method', '')])) { $w[] = 'v.method = ?'; $b[] = $r->query('method'); }
        if ($this->okDate((string) $r->query('from', ''))) { $w[] = 'v.voucher_date >= ?'; $b[] = $r->query('from'); }
        if ($this->okDate((string) $r->query('to', ''))) { $w[] = 'v.voucher_date <= ?'; $b[] = $r->query('to'); }
        if (($mn = (int) $r->query('min', 0)) > 0) { $w[] = 'v.total_amount >= ?'; $b[] = $mn; }
        if (($mx = (int) $r->query('max', 0)) > 0) { $w[] = 'v.total_amount <= ?'; $b[] = $mx; }
        if ($r->boolean('overdue')) { $w[] = "v.status IN ('pending','approved') AND v.due_date < ?"; $b[] = $today; }
        if ($r->boolean('mine')) { $w[] = 'v.requested_by = ?'; $b[] = $a[0]; }
        if ($r->query('ref') === 'refund') $w[] = "v.ref_type = 'refund'";
        if (($q = trim((string) $r->query('q', ''))) !== '') { $w[] = '(v.code LIKE ? OR v.payee_name LIKE ? OR v.purpose LIKE ? OR v.doc_no LIKE ? OR v.paid_ref LIKE ?)'; $l = $this->like($q); array_push($b, $l, $l, $l, $l, $l); }
        $where = $w ? ' WHERE ' . implode(' AND ', $w) : '';
        $sorts = ['new' => 'v.id DESC', 'old' => 'v.id ASC', 'amount' => 'v.total_amount DESC', 'due' => 'v.due_date IS NULL, v.due_date ASC', 'date' => 'v.voucher_date DESC, v.id DESC'];
        $ord = $sorts[(string) $r->query('sort', 'new')] ?? $sorts['new'];
        $tot = DB::selectOne('SELECT COUNT(*) n, COALESCE(SUM(v.total_amount),0) s ' . self::BASE . $where, $b);
        $rows = DB::select('SELECT ' . self::COLS . ' ' . self::BASE . $where . " ORDER BY $ord LIMIT $per OFFSET $off", $b);
        $cnt = DB::select('SELECT status, COUNT(*) n, COALESCE(SUM(total_amount),0) s FROM pv_vouchers' . ((int) $r->query('year_id', 0) > 0 ? ' WHERE school_year_id = ' . (int) $r->query('year_id') : '') . ' GROUP BY status');
        $counts = array_fill_keys(array_keys(self::STATUSES), 0); $sums = array_fill_keys(array_keys(self::STATUSES), 0);
        foreach ($cnt as $c) { $counts[$c->status] = (int) $c->n; $sums[$c->status] = (int) $c->s; }
        return response()->json(['data' => array_map(function ($x) use ($a, $cfg) { $f = $this->fmt($x, $a[0], $cfg); $f['can'] = $this->can($f, $cfg, $a[0]); return $f; }, $rows), 'meta' => $this->pm((int) $tot->n, $page, $per), 'sum_filtered' => (int) $tot->s, 'counts' => $counts, 'sums' => $sums]);
    }

    private function one(int $id): object
    {
        $v = DB::selectOne('SELECT ' . self::COLS . ' ' . self::BASE . ' WHERE v.id = ?', [$id]); abort_unless($v, 404, 'Không tìm thấy phiếu chi.'); return $v;
    }

    private function warnings(object $v, array $cfg): array
    {
        $w = [];
        if ((int) $v->total_amount >= (int) $cfg['high_amount']) $w[] = ['level' => 'warn', 'code' => 'high', 'text' => 'Phiếu giá trị lớn (từ ' . $this->vnd((int) $cfg['high_amount']) . '): người duyệt phải ghi chú căn cứ.'];
        $dup = DB::select("SELECT code FROM pv_vouchers WHERE id <> ? AND status NOT IN ('cancelled','rejected') AND total_amount = ? AND payee_name = ? AND ABS(DATEDIFF(voucher_date, ?)) <= 3 LIMIT 3", [$v->id, $v->total_amount, $v->payee_name, $v->voucher_date]);
        if ($dup) $w[] = ['level' => 'warn', 'code' => 'duplicate', 'text' => 'Có thể trùng với phiếu: ' . implode(', ', array_map(fn ($d) => $d->code, $dup)) . ' (cùng người nhận, cùng số tiền, ngày gần nhau).'];
        if ($v->category_id && $v->school_year_id) {
            [$b, $c, $p] = $this->budgetOf((int) $v->school_year_id, (int) $v->category_id);
            if ($b > 0) {
                $after = $c + ($v->status === 'pending' || $v->status === 'draft' ? (int) $v->total_amount : 0);
                if ($after > $b) $w[] = ['level' => 'danger', 'code' => 'over_budget', 'text' => 'Vượt ngân sách danh mục: đã cam kết ' . $this->vnd($c) . ' + phiếu này = ' . $this->vnd($after) . ' / ngân sách ' . $this->vnd($b) . '.'];
                elseif ($after * 100 >= $b * (int) $cfg['budget_warn_percent']) $w[] = ['level' => 'warn', 'code' => 'near_budget', 'text' => 'Danh mục đã dùng ' . round($after * 100 / $b) . '% ngân sách (' . $this->vnd($after) . ' / ' . $this->vnd($b) . ').'];
            }
        }
        if ($v->method === 'bank_transfer' && (!$v->bank_account || !$v->bank_name)) $w[] = ['level' => 'warn', 'code' => 'bank', 'text' => 'Chưa đủ thông tin ngân hàng của người nhận.'];
        if ($v->ref_type === 'refund') $w[] = ['level' => 'info', 'code' => 'refund', 'text' => 'Phiếu chi hoàn trả học phí – khi chi, đề nghị ' . $v->ref_code . ' tự chuyển sang "Đã chi".'];
        return $w;
    }

    public function show(Request $r, $id)
    {
        $cfg = $this->cfg(); $a = $this->actor($r); $v = $this->one((int) $id); $f = $this->fmt($v, $a[0], $cfg);
        $items = DB::table('pv_items')->where('voucher_id', $v->id)->orderBy('line_no')->get()->map(fn ($i) => ['id' => (int) $i->id, 'line_no' => (int) $i->line_no, 'description' => $i->description, 'qty' => (float) $i->qty, 'unit' => $i->unit, 'unit_price' => (int) $i->unit_price, 'amount' => (int) $i->amount, 'note' => $i->note])->all();
        $ev = DB::table('pv_events')->where('voucher_id', $v->id)->orderByDesc('id')->get()->map(fn ($e) => ['id' => (int) $e->id, 'action' => $e->action, 'from' => $e->from_status, 'to' => $e->to_status, 'actor' => $e->actor, 'note' => $e->note, 'at' => $this->iso($e->created_at)])->all();
        $f['items'] = $items; $f['events'] = $ev; $f['warnings'] = $this->warnings($v, $cfg); $f['can'] = $this->can($f, $cfg, $a[0]);
        [$b, $c, $p] = $this->budgetOf((int) $v->school_year_id, $v->category_id ? (int) $v->category_id : null); $f['budget'] = ['amount' => $b, 'committed' => $c, 'pending' => $p];
        $f['refund'] = null;
        if ($v->ref_type === 'refund' && $v->ref_id) { try { $q = DB::selectOne('SELECT r.code, r.status, r.amount, r.reason, s.full_name AS sname, s.code AS scode FROM sm_rf_requests r LEFT JOIN sm_students s ON s.id = r.student_id WHERE r.id = ?', [$v->ref_id]); if ($q) $f['refund'] = ['code' => $q->code, 'status' => $q->status, 'amount' => (int) $q->amount, 'reason' => $q->reason, 'student' => trim(($q->scode ? $q->scode . ' – ' : '') . $q->sname)]; } catch (\Throwable $e) { } }
        $f['payee'] = null; if ($v->payee_id) { $p2 = DB::table('pv_payees')->where('id', $v->payee_id)->first(); if ($p2) $f['payee'] = ['id' => (int) $p2->id, 'kind' => $p2->kind, 'tax_code' => $p2->tax_code, 'email' => $p2->email, 'address' => $p2->address]; }
        return response()->json($f);
    }

    /* ================== TẠO / SỬA ================== */
    private function readPayload(Request $r, ?object $cur = null): array
    {
        $cfg = $this->cfg();
        $purpose = trim((string) $r->input('purpose', '')); abort_if(mb_strlen($purpose) < 5 || mb_strlen($purpose) > 255, 422, 'Nội dung chi phải từ 5 đến 255 ký tự.');
        $desc = trim((string) $r->input('description', '')); abort_if(mb_strlen($desc) > 2000, 422, 'Mô tả tối đa 2000 ký tự.');
        $vd = (string) $r->input('voucher_date', $this->today()); abort_unless($this->okDate($vd), 422, 'Ngày lập phiếu không hợp lệ (YYYY-MM-DD).');
        abort_if($vd > date('Y-m-d', strtotime($this->today() . ' +1 day')), 422, 'Ngày lập phiếu không được ở tương lai.');
        $cat = (int) $r->input('category_id', 0); abort_unless($cat > 0 && DB::table('pv_categories')->where('id', $cat)->where('is_active', 1)->exists(), 422, 'Hãy chọn danh mục chi hợp lệ.');
        $method = (string) $r->input('method', $cfg['default_method']); abort_unless(isset(self::METHODS[$method]), 422, 'Hình thức chi không hợp lệ.');
        $payee = null; $pid = (int) $r->input('payee_id', 0);
        if ($pid > 0) { $payee = DB::table('pv_payees')->where('id', $pid)->first(); abort_unless($payee, 422, 'Không tìm thấy đối tượng nhận tiền.'); }
        $name = trim((string) $r->input('payee_name', $payee->name ?? '')); abort_if(mb_strlen($name) < 2 || mb_strlen($name) > 160, 422, 'Hãy nhập tên người / đơn vị nhận tiền.');
        $g = fn ($k, $m) => ($t = trim((string) $r->input($k, $payee->$k ?? ''))) === '' ? null : mb_substr($t, 0, $m);
        $phone = $g('phone', 20); if ($r->input('payee_phone') !== null) { $t = trim((string) $r->input('payee_phone')); $phone = $t === '' ? null : mb_substr($t, 0, 20); }
        if ($phone !== null) abort_unless(preg_match('/^[0-9+\s().-]{6,20}$/', $phone), 422, 'Số điện thoại không hợp lệ.');
        $bn = $r->input('bank_name') !== null ? trim((string) $r->input('bank_name')) : trim((string) ($payee->bank_name ?? ''));
        $ba = $r->input('bank_account') !== null ? trim((string) $r->input('bank_account')) : trim((string) ($payee->bank_account ?? ''));
        $bh = $r->input('bank_holder') !== null ? trim((string) $r->input('bank_holder')) : trim((string) ($payee->bank_holder ?? ''));
        if ($ba !== '') abort_unless(preg_match('/^[0-9A-Za-z\s-]{5,40}$/', $ba), 422, 'Số tài khoản không hợp lệ.');
        $due = $r->input('due_date'); if ($due !== null && $due !== '') abort_unless($this->okDate((string) $due), 422, 'Hạn xử lý không hợp lệ.'); else $due = null;
        $docNo = trim((string) $r->input('doc_no', '')); abort_if(mb_strlen($docNo) > 60, 422, 'Số chứng từ tối đa 60 ký tự.');
        // dòng chi tiết
        $raw = $r->input('items', []); abort_unless(is_array($raw) && count($raw) >= 1, 422, 'Phiếu chi cần ít nhất 1 dòng chi tiết.'); abort_if(count($raw) > 60, 422, 'Tối đa 60 dòng chi tiết.');
        $items = []; $total = 0; $n = 0;
        foreach ($raw as $it) {
            $it = (array) $it; $n++; $ds = trim((string) ($it['description'] ?? '')); abort_if(mb_strlen($ds) < 2 || mb_strlen($ds) > 255, 422, "Dòng $n: hãy nhập nội dung (2–255 ký tự).");
            $qty = (float) ($it['qty'] ?? 1); abort_if($qty <= 0 || $qty > 1000000, 422, "Dòng $n: số lượng phải lớn hơn 0.");
            $price = (int) round((float) ($it['unit_price'] ?? 0)); abort_if($price < 0 || $price > self::MAX_TOTAL, 422, "Dòng $n: đơn giá không hợp lệ.");
            $amt = (int) round($qty * $price); $total += $amt;
            $items[] = ['line_no' => $n, 'description' => $ds, 'qty' => round($qty, 2), 'unit' => ($u = trim((string) ($it['unit'] ?? ''))) === '' ? null : mb_substr($u, 0, 20), 'unit_price' => $price, 'amount' => $amt, 'note' => ($nt = trim((string) ($it['note'] ?? ''))) === '' ? null : mb_substr($nt, 0, 200)];
        }
        abort_if($total <= 0, 422, 'Tổng tiền phải lớn hơn 0.'); abort_if($total > self::MAX_TOTAL, 422, 'Tổng tiền vượt giới hạn cho phép.');
        // liên kết hoàn trả học phí
        $refType = null; $refId = null; $refCode = null;
        if ($r->input('ref_type') === 'refund') {
            $rid = (int) $r->input('ref_id', 0); $q = null; try { $q = DB::table('sm_rf_requests')->where('id', $rid)->first(); } catch (\Throwable $e) { }
            abort_unless($q, 422, 'Không tìm thấy đề nghị hoàn trả học phí để liên kết.');
            abort_unless($q->status === 'approved', 422, 'Chỉ lập phiếu chi cho đề nghị hoàn trả đã được duyệt (đang chờ chi).');
            abort_if($total !== (int) $q->amount, 422, 'Tổng tiền phiếu chi (' . $this->vnd($total) . ') phải bằng số tiền đề nghị hoàn trả ' . $q->code . ' (' . $this->vnd((int) $q->amount) . ').');
            $dupq = DB::table('pv_vouchers')->where('ref_type', 'refund')->where('ref_id', $rid)->whereIn('status', ['draft', 'pending', 'approved', 'paid']); if ($cur) $dupq->where('id', '<>', $cur->id);
            $dp = $dupq->first(); if ($dp) abort(422, 'Đề nghị hoàn trả ' . $q->code . ' đã có phiếu chi ' . $dp->code . '.');
            $refType = 'refund'; $refId = $rid; $refCode = $q->code;
        } elseif ($cur && $cur->ref_type) { $refType = $cur->ref_type; $refId = $cur->ref_id; $refCode = $cur->ref_code; abort_if($total !== (int) DB::table('sm_rf_requests')->where('id', $refId)->value('amount'), 422, 'Phiếu chi hoàn trả phải giữ đúng số tiền của đề nghị ' . $refCode . '.'); }
        $year = $r->input('school_year_id') ? (int) $r->input('school_year_id') : $this->yid($r);
        return [[ 'school_year_id' => $year ?: null, 'voucher_date' => $vd, 'category_id' => $cat, 'payee_id' => $payee ? (int) $payee->id : null, 'payee_name' => $name, 'payee_phone' => $phone, 'bank_name' => $bn === '' ? null : mb_substr($bn, 0, 80), 'bank_account' => $ba === '' ? null : mb_substr($ba, 0, 40), 'bank_holder' => $bh === '' ? null : mb_substr(mb_strtoupper($bh), 0, 120),
            'method' => $method, 'purpose' => $purpose, 'description' => $desc === '' ? null : $desc, 'doc_no' => $docNo === '' ? null : $docNo, 'total_amount' => $total, 'due_date' => $due, 'ref_type' => $refType, 'ref_id' => $refId, 'ref_code' => $refCode], $items];
    }

    private function saveItems(int $vid, array $items): void
    {
        DB::table('pv_items')->where('voucher_id', $vid)->delete();
        foreach ($items as $it) DB::table('pv_items')->insert($it + ['voucher_id' => $vid]);
    }

    public function store(Request $r)
    {
        $a = $this->actor($r); [$d, $items] = $this->readPayload($r); $id = 0; $now = $this->now();
        DB::transaction(function () use ($d, $items, $a, $now, &$id) {
            for ($try = 0; $try < 5; $try++) {
                try { $id = DB::table('pv_vouchers')->insertGetId($d + ['code' => $this->nextCode(), 'status' => 'draft', 'requested_by' => $a[0], 'requested_name' => $a[1], 'created_at' => $now, 'updated_at' => $now]); break; }
                catch (\Throwable $e) { if ($try === 4 || stripos($e->getMessage(), 'uq_pv_code') === false) throw $e; }
            }
            $this->saveItems($id, $items); $this->event($id, 'create', null, 'draft', $a[1], 'Lập phiếu chi ' . $this->vnd($d['total_amount']));
        });
        if ($r->boolean('submit')) $this->toPending($id, $a, $r);
        $x = DB::table('pv_vouchers')->where('id', $id)->first(); $this->audit($r, 'create', $id, "Lập phiếu chi {$x->code} – " . $this->vnd($d['total_amount']));
        return response()->json(['id' => $id, 'code' => $x->code, 'status' => $x->status, 'message' => $r->boolean('submit') ? 'Đã gửi phiếu chi chờ duyệt.' : 'Đã lưu nháp phiếu chi.'], 201);
    }

    public function update(Request $r, $id)
    {
        $a = $this->actor($r); $cur = $this->one((int) $id); abort_unless($cur->status === 'draft', 422, 'Chỉ sửa được phiếu chi đang ở trạng thái nháp.');
        [$d, $items] = $this->readPayload($r, $cur);
        DB::transaction(function () use ($cur, $d, $items, $a) {
            $n = DB::table('pv_vouchers')->where('id', $cur->id)->where('status', 'draft')->update($d + ['updated_at' => $this->now()]); abort_if($n < 1, 409, 'Phiếu vừa được xử lý ở nơi khác, hãy tải lại.');
            $this->saveItems((int) $cur->id, $items); $this->event((int) $cur->id, 'update', 'draft', 'draft', $a[1], 'Chỉnh sửa: ' . $this->vnd($d['total_amount']));
        });
        if ($r->boolean('submit')) $this->toPending((int) $cur->id, $a, $r);
        $this->audit($r, 'update', (int) $cur->id, "Sửa phiếu chi {$cur->code}");
        return response()->json(['id' => (int) $cur->id, 'message' => $r->boolean('submit') ? 'Đã gửi phiếu chi chờ duyệt.' : 'Đã lưu thay đổi.']);
    }

    public function destroy(Request $r, $id)
    {
        $a = $this->actor($r); $v = $this->one((int) $id); abort_unless($v->status === 'draft', 422, 'Chỉ xóa được phiếu nháp. Phiếu đã gửi hãy dùng "Hủy phiếu".');
        DB::transaction(function () use ($v) { $n = DB::table('pv_vouchers')->where('id', $v->id)->where('status', 'draft')->delete(); abort_if($n < 1, 409, 'Phiếu vừa được xử lý ở nơi khác, hãy tải lại.'); DB::table('pv_items')->where('voucher_id', $v->id)->delete(); DB::table('pv_events')->where('voucher_id', $v->id)->delete(); });
        $this->audit($r, 'delete', (int) $v->id, "Xóa nháp {$v->code}");
        return response()->json(['message' => 'Đã xóa phiếu nháp ' . $v->code . '.']);
    }

    /* ================== CHUYỂN TRẠNG THÁI ================== */
    private function toPending(int $id, array $a, Request $r): void
    {
        $cfg = $this->cfg(); $v = $this->one($id); abort_unless($v->status === 'draft', 422, 'Chỉ gửi duyệt được phiếu đang nháp.');
        abort_if($v->method === 'bank_transfer' && (!$v->bank_name || !$v->bank_account), 422, 'Chuyển khoản cần đủ ngân hàng và số tài khoản người nhận.');
        abort_if($v->method === 'bank_transfer' && !$v->bank_holder, 422, 'Chuyển khoản cần tên chủ tài khoản.');
        $due = date('Y-m-d', strtotime($this->today() . ' +' . (int) $cfg['sla_days'] . ' day'));
        $n = DB::table('pv_vouchers')->where('id', $id)->where('status', 'draft')->update(['status' => 'pending', 'submitted_at' => $this->now(), 'due_date' => $v->due_date && $v->due_date >= $this->today() ? $v->due_date : $due, 'updated_at' => $this->now()]);
        abort_if($n < 1, 409, 'Phiếu vừa được xử lý ở nơi khác, hãy tải lại.'); $this->event($id, 'submit', 'draft', 'pending', $a[1], 'Gửi duyệt'); $this->audit($r, 'submit', $id, "Gửi duyệt {$v->code}");
    }

    public function submit(Request $r, $id) { $this->toPending((int) $id, $this->actor($r), $r); return response()->json(['message' => 'Đã gửi duyệt.']); }

    private function decide(Request $r, int $id, string $to): void
    {
        $a = $this->actor($r); $cfg = $this->cfg(); $v = $this->one($id); abort_unless($v->status === 'pending', 422, 'Chỉ xử lý được phiếu đang chờ duyệt.');
        abort_if(!$cfg['allow_self_approve'] && $v->requested_by === $a[0], 403, 'Quy định của trường: người lập phiếu không được tự duyệt/từ chối.');
        $note = trim((string) $r->input('note', '')); abort_if(mb_strlen($note) > 500, 422, 'Ghi chú tối đa 500 ký tự.');
        if ($to === 'rejected') abort_if(mb_strlen($note) < 5, 422, 'Hãy nhập lý do từ chối (ít nhất 5 ký tự).');
        if ($to === 'approved') {
            abort_if((int) $v->total_amount >= (int) $cfg['high_amount'] && mb_strlen($note) < 5, 422, 'Phiếu giá trị lớn: hãy ghi chú căn cứ duyệt (ít nhất 5 ký tự).');
            if ($cfg['block_over_budget'] && $v->category_id && $v->school_year_id) { [$b, $c, $p] = $this->budgetOf((int) $v->school_year_id, (int) $v->category_id); abort_if($b > 0 && $c + (int) $v->total_amount > $b, 422, 'Duyệt phiếu này sẽ vượt ngân sách danh mục (' . $this->vnd($c + (int) $v->total_amount) . ' / ' . $this->vnd($b) . '). Hãy điều chỉnh ngân sách hoặc số tiền.'); }
            if ($v->ref_type === 'refund') { $q = DB::table('sm_rf_requests')->where('id', $v->ref_id)->first(); abort_if(!$q || $q->status !== 'approved', 422, 'Đề nghị hoàn trả liên kết không còn ở trạng thái "đã duyệt – chờ chi".'); }
        }
        $n = DB::table('pv_vouchers')->where('id', $id)->where('status', 'pending')->update(['status' => $to, 'decided_by' => $a[0], 'decided_name' => $a[1], 'decided_at' => $this->now(), 'decide_note' => $note ?: null, 'updated_at' => $this->now()]);
        abort_if($n < 1, 409, 'Phiếu vừa được xử lý ở nơi khác, hãy tải lại.');
        $this->event($id, $to === 'approved' ? 'approve' : 'reject', 'pending', $to, $a[1], $note);
        $this->audit($r, $to === 'approved' ? 'approve' : 'reject', $id, ($to === 'approved' ? 'Duyệt ' : 'Từ chối ') . $v->code);
    }
    public function approve(Request $r, $id) { $this->decide($r, (int) $id, 'approved'); return response()->json(['message' => 'Đã duyệt phiếu chi – chuyển sang chờ chi tiền.']); }
    public function reject(Request $r, $id) { $this->decide($r, (int) $id, 'rejected'); return response()->json(['message' => 'Đã từ chối phiếu chi.']); }

    public function reopen(Request $r, $id)
    {
        $a = $this->actor($r); $v = $this->one((int) $id); abort_unless($v->status === 'rejected', 422, 'Chỉ mở lại được phiếu đã bị từ chối.');
        $n = DB::table('pv_vouchers')->where('id', $v->id)->where('status', 'rejected')->update(['status' => 'draft', 'decided_by' => null, 'decided_name' => null, 'decided_at' => null, 'decide_note' => null, 'updated_at' => $this->now()]); abort_if($n < 1, 409, 'Phiếu vừa được xử lý ở nơi khác, hãy tải lại.');
        $this->event((int) $v->id, 'reopen', 'rejected', 'draft', $a[1], 'Mở lại để chỉnh sửa'); $this->audit($r, 'reopen', (int) $v->id, "Mở lại {$v->code}");
        return response()->json(['message' => 'Đã mở lại phiếu thành nháp để chỉnh sửa.']);
    }

    public function cancel(Request $r, $id)
    {
        $a = $this->actor($r); $v = $this->one((int) $id); abort_unless(in_array($v->status, ['draft', 'pending', 'approved'], true), 422, 'Phiếu này không thể hủy (đã chi hoặc đã hủy/từ chối).');
        $note = trim((string) $r->input('note', '')); abort_if(mb_strlen($note) < 3 || mb_strlen($note) > 300, 422, 'Hãy nhập lý do hủy (3–300 ký tự).');
        $n = DB::table('pv_vouchers')->where('id', $v->id)->whereIn('status', ['draft', 'pending', 'approved'])->update(['status' => 'cancelled', 'cancelled_at' => $this->now(), 'cancel_note' => $note, 'updated_at' => $this->now()]); abort_if($n < 1, 409, 'Phiếu vừa được xử lý ở nơi khác, hãy tải lại.');
        $this->event((int) $v->id, 'cancel', $v->status, 'cancelled', $a[1], $note); $this->audit($r, 'cancel', (int) $v->id, "Hủy {$v->code}: $note");
        return response()->json(['message' => 'Đã hủy phiếu chi.']);
    }

    private function doPay(Request $r, int $id, array $a, array $cfg, array $in): void
    {
        $v = $this->one($id); abort_unless($v->status === 'approved', 422, 'Chỉ chi tiền được phiếu đã duyệt.');
        $method = (string) ($in['method'] ?? $v->method); abort_unless(isset(self::METHODS[$method]), 422, 'Hình thức chi không hợp lệ.');
        $ref = trim((string) ($in['ref'] ?? '')); abort_if(mb_strlen($ref) > 80, 422, 'Mã giao dịch tối đa 80 ký tự.');
        abort_if($method !== 'cash' && $cfg['require_ref'] && mb_strlen($ref) < 4, 422, 'Chuyển khoản / ví điện tử cần nhập mã giao dịch ngân hàng (ít nhất 4 ký tự).');
        if ($ref !== '') abort_if(DB::table('pv_vouchers')->where('status', 'paid')->where('paid_ref', $ref)->where('id', '<>', $id)->exists(), 422, 'Mã giao dịch "' . $ref . '" đã được dùng cho phiếu chi khác.');
        $date = (string) ($in['date'] ?? ''); $paidAt = $this->now();
        if ($date !== '') { abort_unless($this->okDate($date), 422, 'Ngày chi không hợp lệ.'); abort_if($date > $this->today(), 422, 'Ngày chi không được ở tương lai.'); abort_if($date < $v->voucher_date, 422, 'Ngày chi không được trước ngày lập phiếu.'); if ($date !== $this->today()) $paidAt = Carbon::parse($date . ' 12:00:00', self::TZ)->setTimezone('UTC')->format('Y-m-d H:i:s'); }
        $note = trim((string) ($in['note'] ?? '')); abort_if(mb_strlen($note) > 300, 422, 'Ghi chú tối đa 300 ký tự.');
        DB::transaction(function () use ($v, $id, $a, $method, $ref, $paidAt, $note) {
            $n = DB::table('pv_vouchers')->where('id', $id)->where('status', 'approved')->update(['status' => 'paid', 'method' => $method, 'paid_at' => $paidAt, 'paid_by' => $a[1], 'paid_ref' => $ref === '' ? null : $ref, 'paid_note' => $note === '' ? null : $note, 'updated_at' => $this->now()]);
            abort_if($n < 1, 409, 'Phiếu vừa được xử lý ở nơi khác, hãy tải lại.');
            if ($v->ref_type === 'refund' && $v->ref_id) {
                $m = DB::table('sm_rf_requests')->where('id', $v->ref_id)->where('status', 'approved')->update(['status' => 'paid', 'paid_at' => $paidAt, 'paid_by' => $a[1], 'paid_ref' => $ref === '' ? $v->code : $ref, 'paid_note' => 'Chi theo phiếu ' . $v->code, 'updated_at' => $this->now()]);
                abort_if($m < 1, 422, 'Đề nghị hoàn trả ' . $v->ref_code . ' không còn ở trạng thái "đã duyệt – chờ chi" nên không thể chi.');
                DB::table('sm_rf_events')->insert(['request_id' => $v->ref_id, 'action' => 'pay', 'from_status' => 'approved', 'to_status' => 'paid', 'actor' => $a[1], 'note' => 'Chi theo phiếu chi ' . $v->code, 'created_at' => $this->now()]);
            }
            $this->event($id, 'pay', 'approved', 'paid', $a[1], self::METHODS[$method] . ($ref !== '' ? " – mã GD $ref" : '') . ($note !== '' ? " – $note" : ''));
        });
        $this->audit($r, 'pay', $id, "Chi {$v->code} – " . $this->vnd((int) $v->total_amount));
    }

    public function pay(Request $r, $id)
    {
        $this->doPay($r, (int) $id, $this->actor($r), $this->cfg(), ['method' => $r->input('method'), 'ref' => $r->input('ref'), 'date' => $r->input('date'), 'note' => $r->input('note')]);
        return response()->json(['message' => 'Đã ghi nhận chi tiền.']);
    }

    public function comment(Request $r, $id)
    {
        $a = $this->actor($r); $v = $this->one((int) $id); $body = trim((string) $r->input('body', '')); abort_if(mb_strlen($body) < 2 || mb_strlen($body) > 600, 422, 'Nội dung trao đổi từ 2 đến 600 ký tự.');
        $this->event((int) $v->id, 'comment', $v->status, $v->status, $a[1], $body);
        return response()->json(['message' => 'Đã thêm trao đổi.'], 201);
    }

    public function bulk(Request $r)
    {
        $act = (string) $r->input('action', ''); abort_unless(in_array($act, ['approve', 'pay'], true), 422, 'Thao tác hàng loạt không hợp lệ.');
        $ids = array_values(array_unique(array_filter(array_map('intval', (array) $r->input('ids', [])), fn ($x) => $x > 0))); abort_if(count($ids) < 1 || count($ids) > 100, 422, 'Chọn từ 1 đến 100 phiếu.');
        $a = $this->actor($r); $cfg = $this->cfg(); $ok = []; $fail = [];
        foreach ($ids as $id) {
            try {
                if ($act === 'approve') $this->decide($r, $id, 'approved');
                else $this->doPay($r, $id, $a, $cfg, ['method' => $r->input('method'), 'ref' => $r->input('ref') ? $r->input('ref') . '-' . $id : null, 'date' => $r->input('date'), 'note' => $r->input('note')]);
                $ok[] = $id;
            } catch (\Throwable $e) { $c = DB::table('pv_vouchers')->where('id', $id)->value('code'); $fail[] = ['id' => $id, 'code' => $c, 'message' => $e instanceof \Symfony\Component\HttpKernel\Exception\HttpException || $e instanceof \RuntimeException ? preg_replace('/^\d{3} /', '', $e->getMessage()) : 'Lỗi hệ thống']; }
        }
        return response()->json(['ok' => $ok, 'failed' => $fail, 'message' => count($ok) . ' phiếu thành công' . ($fail ? ', ' . count($fail) . ' phiếu không xử lý được.' : '.')]);
    }

    /* ================== ĐỐI TƯỢNG NHẬN TIỀN ================== */
    private function fmtPayee(object $p, ?object $st = null): array
    {
        return ['id' => (int) $p->id, 'kind' => $p->kind, 'kind_label' => self::KINDS[$p->kind] ?? $p->kind, 'name' => $p->name, 'tax_code' => $p->tax_code, 'phone' => $p->phone, 'email' => $p->email, 'address' => $p->address, 'bank_name' => $p->bank_name, 'bank_account' => $p->bank_account, 'bank_holder' => $p->bank_holder, 'note' => $p->note, 'is_active' => (int) $p->is_active === 1,
            'vouchers' => $st ? (int) $st->n : null, 'paid_total' => $st ? (int) $st->paid : null, 'last_date' => $st->last ?? null];
    }

    public function payees(Request $r)
    {
        [$page, $per, $off] = $this->pg($r); $w = []; $b = [];
        if (($q = trim((string) $r->query('q', ''))) !== '') { $w[] = '(p.name LIKE ? OR p.tax_code LIKE ? OR p.phone LIKE ? OR p.bank_account LIKE ?)'; $l = $this->like($q); array_push($b, $l, $l, $l, $l); }
        if (isset(self::KINDS[(string) $r->query('kind', '')])) { $w[] = 'p.kind = ?'; $b[] = $r->query('kind'); }
        if ($r->query('active') !== null && $r->query('active') !== '') { $w[] = 'p.is_active = ?'; $b[] = (int) $r->query('active') ? 1 : 0; }
        $where = $w ? ' WHERE ' . implode(' AND ', $w) : '';
        $t = (int) DB::selectOne('SELECT COUNT(*) n FROM pv_payees p' . $where, $b)->n;
        $rows = DB::select("SELECT p.*, (SELECT COUNT(*) FROM pv_vouchers v WHERE v.payee_id = p.id AND v.status NOT IN ('cancelled','rejected','draft')) AS n,
            (SELECT COALESCE(SUM(v.total_amount),0) FROM pv_vouchers v WHERE v.payee_id = p.id AND v.status = 'paid') AS paid, (SELECT MAX(v.voucher_date) FROM pv_vouchers v WHERE v.payee_id = p.id AND v.status <> 'cancelled') AS last
            FROM pv_payees p $where ORDER BY p.is_active DESC, p.name ASC LIMIT $per OFFSET $off", $b);
        return response()->json(['data' => array_map(fn ($p) => $this->fmtPayee($p, $p), $rows), 'meta' => $this->pm($t, $page, $per)]);
    }

    private function payeeData(Request $r, ?object $cur = null): array
    {
        $name = trim((string) $r->input('name', '')); abort_if(mb_strlen($name) < 2 || mb_strlen($name) > 160, 422, 'Hãy nhập tên đối tượng (2–160 ký tự).');
        $kind = (string) $r->input('kind', 'company'); abort_unless(isset(self::KINDS[$kind]), 422, 'Loại đối tượng không hợp lệ.');
        $g = fn ($k, $m) => ($t = trim((string) $r->input($k, ''))) === '' ? null : mb_substr($t, 0, $m);
        $tax = $g('tax_code', 20); if ($tax !== null) abort_unless(preg_match('/^[0-9-]{8,20}$/', $tax), 422, 'Mã số thuế không hợp lệ (8–20 chữ số).');
        $phone = $g('phone', 20); if ($phone !== null) abort_unless(preg_match('/^[0-9+\s().-]{6,20}$/', $phone), 422, 'Số điện thoại không hợp lệ.');
        $email = $g('email', 120); if ($email !== null) abort_unless(preg_match('/^[^@\s]+@[^@\s]+\.[^@\s]+$/', $email), 422, 'Email không hợp lệ.');
        $acc = $g('bank_account', 40); if ($acc !== null) abort_unless(preg_match('/^[0-9A-Za-z\s-]{5,40}$/', $acc), 422, 'Số tài khoản không hợp lệ.');
        $dq = DB::table('pv_payees')->where('name', $name)->where('kind', $kind); if ($cur) $dq->where('id', '<>', $cur->id); abort_if($dq->exists(), 422, 'Đã có đối tượng cùng tên và loại này.');
        return ['kind' => $kind, 'name' => $name, 'tax_code' => $tax, 'phone' => $phone, 'email' => $email, 'address' => $g('address', 255), 'bank_name' => $g('bank_name', 80), 'bank_account' => $acc, 'bank_holder' => ($h = $g('bank_holder', 120)) === null ? null : mb_strtoupper($h), 'note' => $g('note', 300)];
    }

    public function payeeStore(Request $r)
    {
        $d = $this->payeeData($r); $id = DB::table('pv_payees')->insertGetId($d + ['is_active' => 1, 'created_at' => $this->now(), 'updated_at' => $this->now()]);
        $this->audit($r, 'payee.create', $id, 'Thêm đối tượng nhận tiền ' . $d['name']);
        return response()->json(['id' => $id, 'message' => 'Đã thêm đối tượng nhận tiền.'], 201);
    }

    public function payeeUpdate(Request $r, $id)
    {
        $cur = DB::table('pv_payees')->where('id', (int) $id)->first(); abort_unless($cur, 404, 'Không tìm thấy đối tượng.');
        $d = $this->payeeData($r, $cur); if ($r->input('is_active') !== null) $d['is_active'] = in_array($r->input('is_active'), [1, '1', true, 'true'], true) ? 1 : 0;
        DB::table('pv_payees')->where('id', $cur->id)->update($d + ['updated_at' => $this->now()]);
        $this->audit($r, 'payee.update', (int) $cur->id, 'Sửa đối tượng ' . $d['name']);
        return response()->json(['message' => 'Đã lưu đối tượng.']);
    }

    /* ================== DANH MỤC CHI ================== */
    public function categories(Request $r)
    {
        $y = $this->yid($r);
        $rows = DB::select("SELECT c.*, (SELECT COUNT(*) FROM pv_vouchers v WHERE v.category_id = c.id AND v.status NOT IN ('cancelled','rejected','draft')) AS n,
            (SELECT COALESCE(SUM(v.total_amount),0) FROM pv_vouchers v WHERE v.category_id = c.id AND v.status = 'paid' AND v.school_year_id <=> ?) AS paid FROM pv_categories c ORDER BY c.sort_order, c.id", [$y ?: null]);
        return response()->json(['data' => array_map(fn ($c) => ['id' => (int) $c->id, 'code' => $c->code, 'name' => $c->name, 'grp' => $c->grp, 'grp_label' => self::GROUPS[$c->grp] ?? $c->grp, 'color' => $c->color, 'is_active' => (int) $c->is_active === 1, 'sort_order' => (int) $c->sort_order, 'vouchers' => (int) $c->n, 'paid_total' => (int) $c->paid], $rows), 'year_id' => $y]);
    }

    private function catData(Request $r, ?object $cur = null): array
    {
        $code = strtoupper(trim((string) $r->input('code', ''))); abort_unless(preg_match('/^[A-Z0-9_]{2,20}$/', $code), 422, 'Mã danh mục gồm 2–20 ký tự chữ HOA, số hoặc gạch dưới.');
        $name = trim((string) $r->input('name', '')); abort_if(mb_strlen($name) < 2 || mb_strlen($name) > 120, 422, 'Tên danh mục 2–120 ký tự.');
        $grp = (string) $r->input('grp', 'other'); abort_unless(isset(self::GROUPS[$grp]), 422, 'Nhóm danh mục không hợp lệ.');
        $color = (string) $r->input('color', '#4f46e5'); abort_unless(preg_match('/^#[0-9a-fA-F]{6}$/', $color), 422, 'Màu phải dạng #RRGGBB.');
        $q = DB::table('pv_categories')->where('code', $code); if ($cur) $q->where('id', '<>', $cur->id); abort_if($q->exists(), 422, 'Mã danh mục đã tồn tại.');
        return ['code' => $code, 'name' => $name, 'grp' => $grp, 'color' => $color, 'sort_order' => max(0, min(999, (int) $r->input('sort_order', 50)))];
    }

    public function categoryStore(Request $r)
    {
        $d = $this->catData($r); $id = DB::table('pv_categories')->insertGetId($d + ['is_active' => 1, 'created_at' => $this->now(), 'updated_at' => $this->now()]);
        $this->audit($r, 'category.create', $id, 'Thêm danh mục chi ' . $d['code']); return response()->json(['id' => $id, 'message' => 'Đã thêm danh mục chi.'], 201);
    }

    public function categoryUpdate(Request $r, $id)
    {
        $cur = DB::table('pv_categories')->where('id', (int) $id)->first(); abort_unless($cur, 404, 'Không tìm thấy danh mục.');
        $d = $this->catData($r, $cur);
        if ($r->input('is_active') !== null) { $d['is_active'] = in_array($r->input('is_active'), [1, '1', true, 'true'], true) ? 1 : 0; if (!$d['is_active']) abort_if(DB::table('pv_categories')->where('is_active', 1)->where('id', '<>', $cur->id)->count() < 1, 422, 'Phải còn ít nhất 1 danh mục đang dùng.'); }
        DB::table('pv_categories')->where('id', $cur->id)->update($d + ['updated_at' => $this->now()]);
        $this->audit($r, 'category.update', (int) $cur->id, 'Sửa danh mục ' . $d['code']); return response()->json(['message' => 'Đã lưu danh mục.']);
    }

    /* ================== NGÂN SÁCH ================== */
    public function budgets(Request $r)
    {
        $y = $this->yid($r); $cfg = $this->cfg(); $out = []; $tb = 0; $tc = 0; $tp = 0;
        $cats = DB::table('pv_categories')->where('is_active', 1)->orderBy('sort_order')->orderBy('id')->get();
        foreach ($cats as $c) {
            [$b, $cm, $p] = $this->budgetOf($y, (int) $c->id); $paid = (int) DB::selectOne("SELECT COALESCE(SUM(total_amount),0) n FROM pv_vouchers WHERE school_year_id <=> ? AND category_id = ? AND status = 'paid'", [$y ?: null, $c->id])->n;
            $pct = $b > 0 ? round($cm * 100 / $b, 1) : null; $note = DB::table('pv_budgets')->where('school_year_id', $y)->where('category_id', $c->id)->value('note');
            $out[] = ['category_id' => (int) $c->id, 'code' => $c->code, 'name' => $c->name, 'color' => $c->color, 'amount' => $b, 'committed' => $cm, 'paid' => $paid, 'pending' => $p, 'remain' => $b - $cm, 'pct' => $pct, 'level' => $b <= 0 ? 'none' : ($cm > $b ? 'over' : ($cm * 100 >= $b * (int) $cfg['budget_warn_percent'] ? 'warn' : 'ok')), 'note' => $note];
            $tb += $b; $tc += $cm; $tp += $p;
        }
        return response()->json(['year_id' => $y, 'data' => $out, 'total' => ['amount' => $tb, 'committed' => $tc, 'pending' => $tp, 'remain' => $tb - $tc, 'pct' => $tb > 0 ? round($tc * 100 / $tb, 1) : null], 'warn_percent' => (int) $cfg['budget_warn_percent']]);
    }

    public function budgetsSave(Request $r)
    {
        $y = (int) $r->input('year_id', 0); abort_unless($y > 0 && DB::table('sm_school_years')->where('id', $y)->exists(), 422, 'Hãy chọn năm học hợp lệ.');
        $items = $r->input('items', []); abort_unless(is_array($items) && count($items) >= 1 && count($items) <= 100, 422, 'Danh sách ngân sách không hợp lệ.');
        DB::transaction(function () use ($items, $y) {
            foreach ($items as $it) {
                $it = (array) $it; $cid = (int) ($it['category_id'] ?? 0); abort_unless($cid > 0 && DB::table('pv_categories')->where('id', $cid)->exists(), 422, 'Danh mục không tồn tại.');
                $amt = (int) round((float) ($it['amount'] ?? 0)); abort_if($amt < 0 || $amt > 100000000000, 422, 'Ngân sách không hợp lệ.');
                $note = trim((string) ($it['note'] ?? '')); DB::statement('INSERT INTO pv_budgets (school_year_id, category_id, amount, note, updated_at) VALUES (?, ?, ?, ?, ?) ON DUPLICATE KEY UPDATE amount = VALUES(amount), note = VALUES(note), updated_at = VALUES(updated_at)', [$y, $cid, $amt, $note === '' ? null : mb_substr($note, 0, 200), $this->now()]);
            }
        });
        $this->audit($r, 'budget', $y, 'Cập nhật ngân sách chi năm học #' . $y);
        return response()->json(['message' => 'Đã lưu ngân sách chi.']);
    }

    /* ================== LIÊN KẾT: HOÀN TRẢ HỌC PHÍ ================== */
    private function refundRows(): array
    {
        return DB::select("SELECT q.id, q.code, q.amount, q.reason, q.method, q.payee_name, q.payee_phone, q.bank_name, q.bank_account, q.bank_holder, q.decided_at, q.school_year_id, s.code AS scode, s.full_name AS sname
            FROM sm_rf_requests q LEFT JOIN sm_students s ON s.id = q.student_id
            WHERE q.status = 'approved' AND NOT EXISTS (SELECT 1 FROM pv_vouchers v WHERE v.ref_type = 'refund' AND v.ref_id = q.id AND v.status IN ('draft','pending','approved','paid')) ORDER BY q.decided_at ASC LIMIT 100");
    }

    public function refundables(Request $r)
    {
        $rows = []; try { $rows = $this->refundRows(); } catch (\Throwable $e) { }
        $reasons = ['overpaid' => 'Nộp thừa tiền', 'duplicate' => 'Nộp trùng', 'cancelled' => 'Hủy khoản thu / hóa đơn', 'withdrawal' => 'Thôi học / chuyển trường', 'waiver' => 'Miễn giảm hồi tố', 'wrong' => 'Thu nhầm / sai số tiền', 'other' => 'Lý do khác'];
        return response()->json(['data' => array_map(fn ($x) => ['id' => (int) $x->id, 'code' => $x->code, 'amount' => (int) $x->amount, 'reason' => $x->reason, 'reason_label' => $reasons[$x->reason] ?? $x->reason, 'method' => $x->method, 'payee_name' => $x->payee_name, 'payee_phone' => $x->payee_phone, 'bank_name' => $x->bank_name, 'bank_account' => $x->bank_account, 'bank_holder' => $x->bank_holder, 'student' => trim(($x->scode ? $x->scode . ' – ' : '') . $x->sname), 'decided_at' => $this->iso($x->decided_at)], $rows)]);
    }

    public function suggestions(Request $r)
    {
        $out = []; $today = $this->today(); $cfg = $this->cfg(); $y = $this->yid($r);
        try { foreach ($this->refundRows() as $x) $out[] = ['type' => 'refund', 'level' => 'info', 'title' => 'Hoàn trả ' . $x->code . ' đã duyệt, chưa có phiếu chi', 'text' => trim(($x->scode ? $x->scode . ' – ' : '') . $x->sname) . ' · ' . $this->vnd((int) $x->amount), 'amount' => (int) $x->amount, 'ref_id' => (int) $x->id, 'action' => 'create_refund']; } catch (\Throwable $e) { }
        foreach (DB::select("SELECT id, code, payee_name, total_amount, due_date FROM pv_vouchers WHERE status IN ('pending','approved') AND due_date < ? ORDER BY due_date ASC LIMIT 20", [$today]) as $v) $out[] = ['type' => 'overdue', 'level' => 'danger', 'title' => 'Phiếu ' . $v->code . ' quá hạn xử lý ' . (int) ((strtotime($today) - strtotime($v->due_date)) / 86400) . ' ngày', 'text' => $v->payee_name . ' · ' . $this->vnd((int) $v->total_amount), 'amount' => (int) $v->total_amount, 'voucher_id' => (int) $v->id, 'action' => 'open'];
        foreach (DB::select("SELECT id, code, payee_name, total_amount, decided_at FROM pv_vouchers WHERE status = 'approved' AND decided_at < DATE_SUB(UTC_TIMESTAMP(), INTERVAL 3 DAY) ORDER BY decided_at ASC LIMIT 20", []) as $v) $out[] = ['type' => 'unpaid', 'level' => 'warn', 'title' => 'Phiếu ' . $v->code . ' đã duyệt hơn 3 ngày chưa chi', 'text' => $v->payee_name . ' · ' . $this->vnd((int) $v->total_amount), 'amount' => (int) $v->total_amount, 'voucher_id' => (int) $v->id, 'action' => 'open'];
        foreach (DB::select("SELECT id, code, purpose, total_amount FROM pv_vouchers WHERE status = 'draft' AND created_at < DATE_SUB(UTC_TIMESTAMP(), INTERVAL 7 DAY) ORDER BY created_at ASC LIMIT 20") as $v) $out[] = ['type' => 'draft', 'level' => 'muted', 'title' => 'Phiếu nháp ' . $v->code . ' để quá 7 ngày', 'text' => $v->purpose, 'amount' => (int) $v->total_amount, 'voucher_id' => (int) $v->id, 'action' => 'open'];
        if ($y) foreach ($this->budgets($r)->getData(true)['data'] ?? [] as $b) if (in_array($b['level'], ['over', 'warn'], true)) $out[] = ['type' => 'budget', 'level' => $b['level'] === 'over' ? 'danger' : 'warn', 'title' => 'Ngân sách "' . $b['name'] . '" ' . ($b['level'] === 'over' ? 'đã vượt' : 'sắp hết') . ' (' . $b['pct'] . '%)', 'text' => 'Đã cam kết ' . $this->vnd($b['committed']) . ' / ' . $this->vnd($b['amount']), 'amount' => $b['committed'], 'action' => 'budget'];
        return response()->json(['data' => $out, 'count' => count($out)]);
    }

    /* ================== TỔNG QUAN / SỔ CHI / BÁO CÁO ================== */
    private function thuByMonth(string $from, string $to): array
    {
        $o = [];
        try { foreach (DB::select('SELECT DATE_FORMAT(paid_at, "%Y-%m") m, COALESCE(SUM(total_amount),0) s FROM fee_receipts WHERE paid_at BETWEEN ? AND ? GROUP BY m', [$from, $to]) as $x) $o[$x->m] = ($o[$x->m] ?? 0) + (int) $x->s; } catch (\Throwable $e) { }
        try { foreach (DB::select("SELECT DATE_FORMAT(CONVERT_TZ(paid_at,'+00:00','+07:00'), '%Y-%m') m, COALESCE(SUM(amount),0) s FROM sm_payments WHERE status = 'confirmed' AND paid_at IS NOT NULL AND " . $this->lc('paid_at') . ' BETWEEN ? AND ? GROUP BY m', [$from, $to]) as $x) $o[$x->m] = ($o[$x->m] ?? 0) + (int) $x->s; } catch (\Throwable $e) { }
        return $o;
    }

    private function chiByMonth(string $from, string $to): array
    {
        $o = []; foreach (DB::select("SELECT DATE_FORMAT(CONVERT_TZ(paid_at,'+00:00','+07:00'), '%Y-%m') m, COALESCE(SUM(total_amount),0) s, COUNT(*) n FROM pv_vouchers WHERE status = 'paid' AND " . $this->lc('paid_at') . ' BETWEEN ? AND ? GROUP BY m', [$from, $to]) as $x) $o[$x->m] = ['sum' => (int) $x->s, 'n' => (int) $x->n];
        return $o;
    }

    private function months(int $n, ?string $endMonth = null): array
    {
        $base = $endMonth ? Carbon::parse($endMonth . '-01', self::TZ) : Carbon::now(self::TZ)->startOfMonth(); $o = [];
        for ($i = $n - 1; $i >= 0; $i--) $o[] = $base->subMonths($i)->format('Y-m'); return $o;
    }

    public function overview(Request $r)
    {
        $cfg = $this->cfg(); $a = $this->actor($r); $today = $this->today(); $y = $this->yid($r); $month = substr($today, 0, 7);
        $k = DB::selectOne("SELECT SUM(status='draft') draft, SUM(status='pending') pending, COALESCE(SUM(CASE WHEN status='pending' THEN total_amount END),0) pending_sum, SUM(status='approved') approved, COALESCE(SUM(CASE WHEN status='approved' THEN total_amount END),0) approved_sum,
            SUM(status IN ('pending','approved') AND due_date < ?) overdue FROM pv_vouchers", [$today]);
        $paidM = DB::selectOne("SELECT COUNT(*) n, COALESCE(SUM(total_amount),0) s FROM pv_vouchers WHERE status = 'paid' AND DATE_FORMAT(CONVERT_TZ(paid_at,'+00:00','+07:00'), '%Y-%m') = ?", [$month]);
        $paidY = DB::selectOne("SELECT COUNT(*) n, COALESCE(SUM(total_amount),0) s FROM pv_vouchers WHERE status = 'paid' AND school_year_id <=> ?", [$y ?: null]);
        $ms = $this->months(6); $chi = $this->chiByMonth($ms[0] . '-01', $today); $thu = $this->thuByMonth($ms[0] . '-01', $today);
        $series = array_map(fn ($m) => ['month' => $m, 'chi' => $chi[$m]['sum'] ?? 0, 'thu' => $thu[$m] ?? 0], $ms);
        $cat = DB::select("SELECT c.name, c.color, COALESCE(SUM(v.total_amount),0) s FROM pv_vouchers v JOIN pv_categories c ON c.id = v.category_id WHERE v.status = 'paid' AND v.school_year_id <=> ? GROUP BY c.id, c.name, c.color ORDER BY s DESC LIMIT 6", [$y ?: null]);
        $pend = DB::select('SELECT ' . self::COLS . ' ' . self::BASE . " WHERE v.status IN ('pending','approved') ORDER BY (v.due_date IS NULL), v.due_date ASC, v.id ASC LIMIT 8");
        $act = DB::select('SELECT e.id, e.action, e.to_status, e.actor, e.note, e.created_at, v.code, v.payee_name, v.total_amount, v.id AS vid FROM pv_events e JOIN pv_vouchers v ON v.id = e.voucher_id WHERE e.action <> "comment" ORDER BY e.id DESC LIMIT 10');
        $bud = $this->budgets($r)->getData(true);
        return response()->json(['kpi' => ['draft' => (int) $k->draft, 'pending' => (int) $k->pending, 'pending_sum' => (int) $k->pending_sum, 'approved' => (int) $k->approved, 'approved_sum' => (int) $k->approved_sum, 'overdue' => (int) $k->overdue, 'paid_month' => (int) $paidM->s, 'paid_month_n' => (int) $paidM->n, 'paid_year' => (int) $paidY->s, 'paid_year_n' => (int) $paidY->n, 'thu_month' => (int) ($thu[$month] ?? 0), 'budget_total' => $bud['total']['amount'] ?? 0, 'budget_used' => $bud['total']['committed'] ?? 0, 'budget_pct' => $bud['total']['pct'] ?? null],
            'series' => $series, 'by_category' => array_map(fn ($c) => ['name' => $c->name, 'color' => $c->color, 'sum' => (int) $c->s], $cat),
            'queue' => array_map(function ($x) use ($a, $cfg) { $f = $this->fmt($x, $a[0], $cfg); $f['can'] = $this->can($f, $cfg, $a[0]); return $f; }, $pend),
            'activity' => array_map(fn ($e) => ['id' => (int) $e->id, 'action' => $e->action, 'to' => $e->to_status, 'actor' => $e->actor, 'note' => $e->note, 'at' => $this->iso($e->created_at), 'code' => $e->code, 'payee' => $e->payee_name, 'amount' => (int) $e->total_amount, 'voucher_id' => (int) $e->vid], $act),
            'budget_alerts' => array_values(array_filter($bud['data'] ?? [], fn ($b) => in_array($b['level'], ['over', 'warn'], true))), 'year_id' => $y]);
    }

    public function ledger(Request $r)
    {
        [$page, $per, $off] = $this->pg($r); $w = ["v.status = 'paid'"]; $b = [];
        $from = $this->okDate((string) $r->query('from', '')) ? $r->query('from') : substr($this->today(), 0, 8) . '01'; $to = $this->okDate((string) $r->query('to', '')) ? $r->query('to') : $this->today();
        $w[] = $this->lc('v.paid_at') . ' BETWEEN ? AND ?'; array_push($b, $from, $to);
        if (($cid = (int) $r->query('category_id', 0)) > 0) { $w[] = 'v.category_id = ?'; $b[] = $cid; }
        if (isset(self::METHODS[(string) $r->query('method', '')])) { $w[] = 'v.method = ?'; $b[] = $r->query('method'); }
        if (($q = trim((string) $r->query('q', ''))) !== '') { $w[] = '(v.code LIKE ? OR v.payee_name LIKE ? OR v.purpose LIKE ? OR v.paid_ref LIKE ?)'; $l = $this->like($q); array_push($b, $l, $l, $l, $l); }
        $where = ' WHERE ' . implode(' AND ', $w);
        $t = DB::selectOne('SELECT COUNT(*) n, COALESCE(SUM(v.total_amount),0) s ' . self::BASE . $where, $b);
        $rows = DB::select('SELECT ' . self::COLS . ', ' . $this->lc('v.paid_at') . ' AS paid_day ' . self::BASE . $where . " ORDER BY v.paid_at ASC, v.id ASC LIMIT $per OFFSET $off", $b);
        $by = DB::select('SELECT v.method, COUNT(*) n, COALESCE(SUM(v.total_amount),0) s ' . self::BASE . $where . ' GROUP BY v.method', $b);
        $run = 0; if ($off > 0) $run = (int) DB::selectOne('SELECT COALESCE(SUM(x.total_amount),0) s FROM (SELECT v.total_amount ' . self::BASE . $where . " ORDER BY v.paid_at ASC, v.id ASC LIMIT $off) x", $b)->s;
        $data = []; foreach ($rows as $x) { $run += (int) $x->total_amount; $f = $this->fmt($x); $f['paid_day'] = $x->paid_day; $f['running'] = $run; $data[] = $f; }
        $thu = array_sum($this->thuByMonth($from, $to));
        return response()->json(['data' => $data, 'meta' => $this->pm((int) $t->n, $page, $per), 'total' => (int) $t->s, 'thu_total' => (int) $thu, 'net' => (int) $thu - (int) $t->s, 'from' => $from, 'to' => $to, 'by_method' => array_map(fn ($m) => ['method' => $m->method, 'label' => self::METHODS[$m->method] ?? $m->method, 'n' => (int) $m->n, 'sum' => (int) $m->s], $by)]);
    }

    public function report(Request $r)
    {
        $y = $this->yid($r); $today = $this->today(); $yr = $y ? DB::table('sm_school_years')->where('id', $y)->first() : null;
        $from = $yr && $yr->start_date ? substr($yr->start_date, 0, 7) : substr($today, 0, 4) . '-01'; $to = $yr && $yr->end_date ? substr($yr->end_date, 0, 7) : substr($today, 0, 4) . '-12';
        $ms = []; for ($m = $from, $i = 0; $m <= $to && $i < 24; $i++, $m = date('Y-m', strtotime($m . '-01 +1 month'))) $ms[] = $m;
        $chi = $this->chiByMonth($from . '-01', date('Y-m-t', strtotime($to . '-01'))); $thu = $this->thuByMonth($from . '-01', date('Y-m-t', strtotime($to . '-01')));
        $months = array_map(fn ($m) => ['month' => $m, 'chi' => $chi[$m]['sum'] ?? 0, 'n' => $chi[$m]['n'] ?? 0, 'thu' => $thu[$m] ?? 0, 'net' => ($thu[$m] ?? 0) - ($chi[$m]['sum'] ?? 0)], $ms);
        $cat = DB::select("SELECT c.id, c.name, c.color, COUNT(v.id) n, COALESCE(SUM(v.total_amount),0) s FROM pv_categories c LEFT JOIN pv_vouchers v ON v.category_id = c.id AND v.status = 'paid' AND v.school_year_id <=> ? GROUP BY c.id, c.name, c.color, c.sort_order ORDER BY s DESC, c.sort_order", [$y ?: null]);
        $bud = []; foreach ($this->budgets($r)->getData(true)['data'] ?? [] as $b) $bud[$b['category_id']] = $b['amount'];
        $top = DB::select("SELECT payee_name, COUNT(*) n, COALESCE(SUM(total_amount),0) s FROM pv_vouchers WHERE status = 'paid' AND school_year_id <=> ? GROUP BY payee_name ORDER BY s DESC LIMIT 10", [$y ?: null]);
        $meth = DB::select("SELECT method, COUNT(*) n, COALESCE(SUM(total_amount),0) s FROM pv_vouchers WHERE status = 'paid' AND school_year_id <=> ? GROUP BY method", [$y ?: null]);
        $st = DB::select('SELECT status, COUNT(*) n, COALESCE(SUM(total_amount),0) s FROM pv_vouchers WHERE school_year_id <=> ? GROUP BY status', [$y ?: null]);
        $sla = DB::selectOne("SELECT AVG(TIMESTAMPDIFF(HOUR, submitted_at, decided_at)) a, COUNT(*) n FROM pv_vouchers WHERE submitted_at IS NOT NULL AND decided_at IS NOT NULL AND school_year_id <=> ?", [$y ?: null]);
        $pay = DB::selectOne("SELECT AVG(TIMESTAMPDIFF(HOUR, decided_at, paid_at)) a FROM pv_vouchers WHERE status = 'paid' AND decided_at IS NOT NULL AND school_year_id <=> ?", [$y ?: null]);
        $tc = array_sum(array_column($months, 'chi')); $tt = array_sum(array_column($months, 'thu'));
        return response()->json(['year_id' => $y, 'months' => $months, 'total_chi' => $tc, 'total_thu' => $tt, 'net' => $tt - $tc,
            'by_category' => array_map(fn ($c) => ['id' => (int) $c->id, 'name' => $c->name, 'color' => $c->color, 'n' => (int) $c->n, 'sum' => (int) $c->s, 'budget' => $bud[(int) $c->id] ?? 0, 'pct' => ($bud[(int) $c->id] ?? 0) > 0 ? round((int) $c->s * 100 / $bud[(int) $c->id], 1) : null, 'share' => $tc > 0 ? round((int) $c->s * 100 / $tc, 1) : 0], $cat),
            'top_payees' => array_map(fn ($p) => ['name' => $p->payee_name, 'n' => (int) $p->n, 'sum' => (int) $p->s], $top), 'by_method' => array_map(fn ($m) => ['method' => $m->method, 'label' => self::METHODS[$m->method] ?? $m->method, 'n' => (int) $m->n, 'sum' => (int) $m->s], $meth),
            'by_status' => array_map(fn ($s) => ['status' => $s->status, 'label' => self::STATUSES[$s->status] ?? $s->status, 'n' => (int) $s->n, 'sum' => (int) $s->s], $st), 'avg_approval_hours' => $sla->n ? round((float) $sla->a, 1) : null, 'avg_pay_hours' => $pay->a !== null ? round((float) $pay->a, 1) : null]);
    }
}
