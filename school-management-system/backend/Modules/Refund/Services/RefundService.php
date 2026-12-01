<?php

namespace Modules\Refund\Services;

use Illuminate\Support\Facades\DB;
use Modules\Refund\Exceptions\RefundException;

/**
 * Nghiệp vụ Hoàn trả của Kế toán.
 * Quy trình: Nháp → Chờ duyệt → Đã duyệt → Đã chi (hoặc Từ chối / Hủy).
 * Nguyên tắc kiểm soát: người lập ≠ người duyệt; từ mức ngưỡng phải Hiệu trưởng/Phó HT duyệt;
 * số tiền hoàn không vượt quá phần nộp thừa (hoặc số dư ví) còn lại.
 */
class RefundService
{
    public const APPROVER_ROLES = ['principal', 'vice_principal', 'super_admin'];
    public const ACTIVE = ['draft', 'pending', 'approved', 'paid'];

    public const REASONS = [
        'overpaid' => 'Nộp thừa', 'duplicate' => 'Thanh toán trùng', 'invoice_cancelled' => 'Hóa đơn bị hủy',
        'waiver' => 'Được miễn giảm sau khi nộp', 'withdrawal' => 'Thôi học / chuyển trường', 'wallet' => 'Rút số dư ví', 'other' => 'Lý do khác',
    ];
    public const METHODS = [
        'cash' => 'Tiền mặt', 'bank_transfer' => 'Chuyển khoản', 'wallet' => 'Cộng vào ví học sinh', 'offset' => 'Bù trừ vào hóa đơn khác',
    ];
    public const STATUSES = [
        'draft' => 'Nháp', 'pending' => 'Chờ duyệt', 'approved' => 'Đã duyệt', 'paid' => 'Đã chi', 'rejected' => 'Từ chối', 'cancelled' => 'Đã hủy',
    ];
    public const DEFAULTS = ['approval_threshold' => 2000000, 'evidence_required_over' => 1000000, 'max_single_refund' => 50000000, 'sla_days' => 5];

    /* ------------------------------------------------------------------ */
    /* Cấu hình, quyền                                                     */
    /* ------------------------------------------------------------------ */

    public function settings(): array
    {
        $s = self::DEFAULTS;
        foreach (DB::table('sm_rf_settings')->pluck('v', 'k') as $k => $v) {
            if (array_key_exists($k, $s)) {
                $s[$k] = (int) $v;
            }
        }

        return $s;
    }

    public function saveSettings(array $actor, array $d): array
    {
        if (! in_array($actor['role'], self::APPROVER_ROLES, true)) {
            throw new RefundException('Chỉ Hiệu trưởng / Phó hiệu trưởng / Quản trị mới được đổi cấu hình hoàn trả.', 403);
        }
        foreach (self::DEFAULTS as $k => $_) {
            if (isset($d[$k])) {
                DB::table('sm_rf_settings')->updateOrInsert(['k' => $k], ['v' => (string) (int) $d[$k], 'updated_at' => now()]);
            }
        }

        return $this->settings();
    }

    private function canApprove(array $actor, int $amount, array $set): bool
    {
        if (in_array($actor['role'], self::APPROVER_ROLES, true)) {
            return true;
        }

        return $actor['role'] === 'accountant' && $amount < $set['approval_threshold'];
    }

    public function meta(array $actor): array
    {
        $y = DB::table('sm_school_years')->where('is_current', 1)->first();

        return [
            'actor' => $actor + ['is_approver' => in_array($actor['role'], self::APPROVER_ROLES, true)],
            'reasons' => self::REASONS, 'methods' => self::METHODS, 'statuses' => self::STATUSES,
            'settings' => $this->settings(), 'school_year' => $y ? ['id' => (int) $y->id, 'label' => $y->label] : null,
            'today' => date('Y-m-d'),
        ];
    }

    private function log(int $id, string $action, array $actor, ?string $detail = null): void
    {
        DB::table('sm_rf_events')->insert(['request_id' => $id, 'action' => $action, 'actor' => $actor['name'], 'detail' => $detail ? mb_substr($detail, 0, 500) : null, 'created_at' => now()]);
    }

    /* ------------------------------------------------------------------ */
    /* Số tiền có thể hoàn                                                 */
    /* ------------------------------------------------------------------ */

    /** Tình trạng một hóa đơn: đã nộp, đã/đang hoàn, phần nộp thừa còn hoàn được */
    private function invoiceState(int $invoiceId, ?int $excludeRequest = null): array
    {
        $inv = DB::table('sm_invoices')->where('id', $invoiceId)->first();
        if (! $inv) {
            throw new RefundException('Không tìm thấy hóa đơn.', 404);
        }
        $paid = (int) DB::table('sm_payments')->where('invoice_id', $invoiceId)->where('status', 'confirmed')->sum('amount');
        $refunded = (int) DB::table('sm_rf_requests')->where('invoice_id', $invoiceId)->whereIn('status', self::ACTIVE)
            ->when($excludeRequest, fn ($q) => $q->where('id', '<>', $excludeRequest))->sum('amount');
        $need = $inv->status === 'cancelled' ? 0 : (int) $inv->total;

        return [
            'id' => (int) $inv->id, 'code' => $inv->code, 'title' => $inv->title, 'status' => $inv->status, 'student_id' => (int) $inv->student_id,
            'school_year_id' => (int) $inv->school_year_id, 'total' => (int) $inv->total, 'paid' => $paid, 'refunded' => $refunded,
            'outstanding' => $inv->status === 'issued' ? max(0, (int) $inv->total - $paid) : 0,
            'excess' => max(0, $paid - $need - $refunded),
        ];
    }

    private function walletState(string $studentCode, ?int $excludeRequest = null): array
    {
        $balance = (int) DB::table('sm_wallets')->where('student_code', $studentCode)->value('balance');
        $reserved = (int) DB::table('sm_rf_requests as r')->join('sm_students as s', 's.id', '=', 'r.student_id')->where('s.code', $studentCode)
            ->where('r.source', 'wallet')->whereIn('r.status', ['draft', 'pending', 'approved'])
            ->when($excludeRequest, fn ($q) => $q->where('r.id', '<>', $excludeRequest))->sum('r.amount');

        return ['balance' => $balance, 'reserved' => $reserved, 'available' => max(0, $balance - $reserved)];
    }

    public function studentSearch(string $q): array
    {
        $kw = '%' . str_replace(['%', '_'], ['\%', '\_'], trim($q)) . '%';

        return DB::table('sm_students as s')->where(fn ($w) => $w->where('s.code', 'like', $kw)->orWhere('s.full_name', 'like', $kw))
            ->selectRaw("s.id, s.code, s.full_name, (SELECT c.name FROM sm_enrollments e JOIN sm_classes c ON c.id = e.class_id WHERE e.student_id = s.id ORDER BY e.school_year_id DESC LIMIT 1) AS class_name")
            ->orderBy('s.full_name')->limit(12)->get()->all();
    }

    public function refundable(int $studentId): array
    {
        $s = DB::table('sm_students')->where('id', $studentId)->first(['id', 'code', 'full_name']);
        if (! $s) {
            throw new RefundException('Không tìm thấy học sinh.', 404);
        }
        $invoices = [];
        foreach (DB::table('sm_invoices')->where('student_id', $studentId)->orderByDesc('id')->limit(12)->pluck('id') as $id) {
            $invoices[] = $this->invoiceState((int) $id);
        }

        return [
            'student' => $s, 'wallet' => $this->walletState($s->code), 'invoices' => $invoices,
            'recent' => DB::table('sm_rf_requests')->where('student_id', $studentId)->orderByDesc('id')->limit(5)->get(['id', 'code', 'amount', 'status', 'reason', 'created_at']),
        ];
    }

    /** Hóa đơn đang nộp thừa nhưng chưa có phiếu hoàn: gợi ý lập đề nghị */
    public function suggestions(): array
    {
        $rows = DB::select("
            SELECT i.id AS invoice_id, i.code AS invoice_code, i.title, i.status AS invoice_status, i.total, i.student_id, s.code AS student_code, s.full_name,
                   COALESCE(p.paid, 0) AS paid, COALESCE(r.refunded, 0) AS refunded,
                   COALESCE(p.paid, 0) - IF(i.status = 'cancelled', 0, i.total) - COALESCE(r.refunded, 0) AS excess
            FROM sm_invoices i
            JOIN sm_students s ON s.id = i.student_id
            LEFT JOIN (SELECT invoice_id, SUM(amount) AS paid FROM sm_payments WHERE status = 'confirmed' GROUP BY invoice_id) p ON p.invoice_id = i.id
            LEFT JOIN (SELECT invoice_id, SUM(amount) AS refunded FROM sm_rf_requests WHERE invoice_id IS NOT NULL AND status IN ('draft','pending','approved','paid') GROUP BY invoice_id) r ON r.invoice_id = i.id
            WHERE COALESCE(p.paid, 0) - IF(i.status = 'cancelled', 0, i.total) - COALESCE(r.refunded, 0) > 0
            ORDER BY excess DESC LIMIT 200");

        return array_map(fn ($r) => [
            'invoice_id' => (int) $r->invoice_id, 'invoice_code' => $r->invoice_code, 'title' => $r->title, 'invoice_status' => $r->invoice_status,
            'student_id' => (int) $r->student_id, 'student_code' => $r->student_code, 'full_name' => $r->full_name,
            'total' => (int) $r->total, 'paid' => (int) $r->paid, 'refunded' => (int) $r->refunded, 'excess' => (int) $r->excess,
            'reason' => $r->invoice_status === 'cancelled' ? 'invoice_cancelled' : 'overpaid',
        ], $rows);
    }

    /* ------------------------------------------------------------------ */
    /* Danh sách / chi tiết                                                */
    /* ------------------------------------------------------------------ */

    private function baseQuery()
    {
        return DB::table('sm_rf_requests as r')->join('sm_students as s', 's.id', '=', 'r.student_id')
            ->leftJoin('sm_invoices as i', 'i.id', '=', 'r.invoice_id')
            ->selectRaw("r.*, s.code AS student_code, s.full_name AS student_name, i.code AS invoice_code, i.title AS invoice_title,
                (SELECT c.name FROM sm_enrollments e JOIN sm_classes c ON c.id = e.class_id WHERE e.student_id = r.student_id ORDER BY e.school_year_id DESC LIMIT 1) AS class_name");
    }

    private function fmt(object $r): array
    {
        $set = null;

        return [
            'id' => (int) $r->id, 'code' => $r->code, 'student_id' => (int) $r->student_id, 'student_code' => $r->student_code, 'student_name' => $r->student_name,
            'class_name' => $r->class_name, 'source' => $r->source, 'invoice_id' => $r->invoice_id ? (int) $r->invoice_id : null, 'invoice_code' => $r->invoice_code,
            'invoice_title' => $r->invoice_title, 'reason' => $r->reason, 'amount' => (int) $r->amount, 'payout_method' => $r->payout_method,
            'bank_name' => $r->bank_name, 'bank_account_no' => $r->bank_account_no, 'bank_account_name' => $r->bank_account_name,
            'offset_invoice_id' => $r->offset_invoice_id ? (int) $r->offset_invoice_id : null, 'status' => $r->status, 'note' => $r->note, 'evidence' => $r->evidence,
            'requested_by' => $r->requested_by, 'requested_by_id' => $r->requested_by_id ? (int) $r->requested_by_id : null, 'submitted_at' => $r->submitted_at,
            'approved_by' => $r->approved_by, 'approved_at' => $r->approved_at, 'decision_note' => $r->decision_note,
            'paid_by' => $r->paid_by, 'paid_at' => $r->paid_at, 'payout_ref' => $r->payout_ref, 'voucher_no' => $r->voucher_no, 'created_at' => $r->created_at,
        ];
    }

    public function index(array $f): array
    {
        $page = max((int) ($f['page'] ?? 1), 1);
        $per = min(max((int) ($f['per_page'] ?? 15), 1), 200);
        $q = $this->baseQuery();
        foreach (['status' => 'r.status', 'reason' => 'r.reason', 'payout_method' => 'r.payout_method', 'student_id' => 'r.student_id'] as $k => $col) {
            if (! empty($f[$k])) {
                $q->where($col, $f[$k]);
            }
        }
        if (! empty($f['statuses'])) {
            $q->whereIn('r.status', explode(',', $f['statuses']));
        }
        if (! empty($f['from'])) {
            $q->whereDate('r.created_at', '>=', $f['from']);
        }
        if (! empty($f['to'])) {
            $q->whereDate('r.created_at', '<=', $f['to']);
        }
        if (! empty($f['q'])) {
            $kw = '%' . str_replace(['%', '_'], ['\%', '\_'], trim($f['q'])) . '%';
            $q->where(fn ($w) => $w->where('r.code', 'like', $kw)->orWhere('s.full_name', 'like', $kw)->orWhere('s.code', 'like', $kw)->orWhere('r.voucher_no', 'like', $kw));
        }
        $total = (clone $q)->count();
        $sum = (int) (clone $q)->sum('r.amount');
        $items = $q->orderByDesc('r.id')->forPage($page, $per)->get()->map(fn ($r) => $this->fmt($r))->all();

        return ['items' => $items, 'total' => $total, 'sum_amount' => $sum, 'page' => $page, 'per_page' => $per];
    }

    public function show(int $id): array
    {
        $r = $this->baseQuery()->where('r.id', $id)->first();
        if (! $r) {
            throw new RefundException('Không tìm thấy phiếu hoàn trả.', 404);
        }
        $out = $this->fmt($r);
        $out['events'] = DB::table('sm_rf_events')->where('request_id', $id)->orderBy('id')->get(['id', 'action', 'actor', 'detail', 'created_at'])->all();
        $out['invoice'] = $r->invoice_id ? $this->invoiceState((int) $r->invoice_id, $id) : null;
        $out['offset_invoice'] = $r->offset_invoice_id ? $this->invoiceState((int) $r->offset_invoice_id) : null;
        $out['wallet'] = $r->source === 'wallet' || $r->payout_method === 'wallet' ? $this->walletState($r->student_code, $id) : null;

        return $out;
    }

    private function find(int $id): object
    {
        $r = DB::table('sm_rf_requests')->where('id', $id)->first();
        if (! $r) {
            throw new RefundException('Không tìm thấy phiếu hoàn trả.', 404);
        }

        return $r;
    }

    /* ------------------------------------------------------------------ */
    /* Tạo / sửa                                                           */
    /* ------------------------------------------------------------------ */

    private function validateData(array $d, ?int $excludeId): array
    {
        $set = $this->settings();
        $student = DB::table('sm_students')->where('id', $d['student_id'])->first(['id', 'code']);
        if (! $student) {
            throw new RefundException('Không tìm thấy học sinh.', 404);
        }
        $amount = (int) $d['amount'];
        if ($amount <= 0) {
            throw new RefundException('Số tiền hoàn phải lớn hơn 0.', 422);
        }
        if ($amount > $set['max_single_refund']) {
            throw new RefundException('Số tiền vượt trần một phiếu (' . number_format($set['max_single_refund'], 0, ',', '.') . 'đ). Hãy tách thành nhiều phiếu.', 422);
        }
        if (! isset(self::REASONS[$d['reason']]) || ! isset(self::METHODS[$d['payout_method']])) {
            throw new RefundException('Lý do hoặc hình thức chi không hợp lệ.', 422);
        }
        $row = [
            'student_id' => $student->id, 'source' => $d['source'], 'reason' => $d['reason'], 'amount' => $amount, 'payout_method' => $d['payout_method'],
            'note' => $d['note'] ?? null, 'evidence' => $d['evidence'] ?? null, 'invoice_id' => null, 'offset_invoice_id' => null, 'school_year_id' => null,
            'bank_name' => null, 'bank_account_no' => null, 'bank_account_name' => null,
        ];

        if ($d['source'] === 'invoice') {
            if (empty($d['invoice_id'])) {
                throw new RefundException('Hãy chọn hóa đơn cần hoàn.', 422);
            }
            $st = $this->invoiceState((int) $d['invoice_id'], $excludeId);
            if ($st['student_id'] !== (int) $student->id) {
                throw new RefundException('Hóa đơn không thuộc học sinh đã chọn.', 422);
            }
            if ($amount > $st['excess']) {
                throw new RefundException('Số tiền hoàn (' . number_format($amount, 0, ',', '.') . 'đ) vượt phần nộp thừa còn hoàn được (' . number_format($st['excess'], 0, ',', '.') . 'đ).', 422);
            }
            $row['invoice_id'] = $st['id'];
            $row['school_year_id'] = $st['school_year_id'];
        } else {
            if ($d['payout_method'] === 'wallet') {
                throw new RefundException('Không thể hoàn số dư ví về lại ví. Hãy chọn tiền mặt hoặc chuyển khoản.', 422);
            }
            $w = $this->walletState($student->code, $excludeId);
            if ($amount > $w['available']) {
                throw new RefundException('Số dư ví khả dụng chỉ còn ' . number_format($w['available'], 0, ',', '.') . 'đ.', 422);
            }
        }

        if ($d['payout_method'] === 'bank_transfer') {
            foreach (['bank_name' => 'ngân hàng', 'bank_account_no' => 'số tài khoản', 'bank_account_name' => 'tên chủ tài khoản'] as $k => $label) {
                if (empty(trim((string) ($d[$k] ?? '')))) {
                    throw new RefundException("Chuyển khoản cần nhập {$label}.", 422);
                }
                $row[$k] = trim($d[$k]);
            }
        }
        if ($d['payout_method'] === 'offset') {
            if (empty($d['offset_invoice_id'])) {
                throw new RefundException('Hãy chọn hóa đơn nhận khoản bù trừ.', 422);
            }
            $o = $this->invoiceState((int) $d['offset_invoice_id']);
            if ($o['student_id'] !== (int) $student->id || $o['status'] !== 'issued') {
                throw new RefundException('Hóa đơn bù trừ không hợp lệ.', 422);
            }
            if ($row['invoice_id'] && $o['id'] === $row['invoice_id']) {
                throw new RefundException('Hóa đơn bù trừ phải khác hóa đơn đang hoàn.', 422);
            }
            if ($amount > $o['outstanding']) {
                throw new RefundException('Số tiền bù trừ vượt công nợ còn lại của hóa đơn (' . number_format($o['outstanding'], 0, ',', '.') . 'đ).', 422);
            }
            $row['offset_invoice_id'] = $o['id'];
        }
        if ($amount >= $set['evidence_required_over'] && empty(trim((string) $row['evidence']))) {
            throw new RefundException('Phiếu từ ' . number_format($set['evidence_required_over'], 0, ',', '.') . 'đ trở lên bắt buộc ghi minh chứng.', 422);
        }

        return $row;
    }

    public function create(array $actor, array $d, bool $submit): array
    {
        $row = $this->validateData($d, null);
        $id = DB::transaction(function () use ($row, $actor, $submit) {
            $id = DB::table('sm_rf_requests')->insertGetId($row + [
                'code' => 'TMP' . substr(md5(uniqid('', true)), 0, 12), 'status' => $submit ? 'pending' : 'draft',
                'requested_by' => $actor['name'], 'requested_by_id' => $actor['id'], 'submitted_at' => $submit ? now() : null,
                'created_at' => now(), 'updated_at' => now(),
            ]);
            DB::table('sm_rf_requests')->where('id', $id)->update(['code' => sprintf('HT%s-%06d', date('y'), $id)]);
            $this->log($id, 'create', $actor, 'Lập đề nghị hoàn trả ' . number_format($row['amount'], 0, ',', '.') . 'đ');
            if ($submit) {
                $this->log($id, 'submit', $actor, 'Gửi duyệt');
            }

            return $id;
        });

        return ['id' => $id];
    }

    public function update(array $actor, int $id, array $d): void
    {
        $r = $this->find($id);
        if (! in_array($r->status, ['draft', 'rejected'], true)) {
            throw new RefundException('Chỉ sửa được phiếu ở trạng thái Nháp hoặc Bị từ chối.', 409);
        }
        $row = $this->validateData($d + ['student_id' => $r->student_id], $id);
        unset($row['student_id']);
        DB::table('sm_rf_requests')->where('id', $id)->update($row + ['updated_at' => now()]);
        $this->log($id, 'edit', $actor, 'Chỉnh sửa phiếu');
    }

    /* ------------------------------------------------------------------ */
    /* Chuyển trạng thái                                                   */
    /* ------------------------------------------------------------------ */

    public function submit(array $actor, int $id): void
    {
        $r = $this->find($id);
        if (! in_array($r->status, ['draft', 'rejected'], true)) {
            throw new RefundException('Phiếu không ở trạng thái có thể gửi duyệt.', 409);
        }
        // kiểm tra lại số tiền còn hợp lệ
        $this->validateData([
            'student_id' => $r->student_id, 'source' => $r->source, 'invoice_id' => $r->invoice_id, 'reason' => $r->reason, 'amount' => $r->amount,
            'payout_method' => $r->payout_method, 'bank_name' => $r->bank_name, 'bank_account_no' => $r->bank_account_no,
            'bank_account_name' => $r->bank_account_name, 'offset_invoice_id' => $r->offset_invoice_id, 'note' => $r->note, 'evidence' => $r->evidence,
        ], $id);
        DB::table('sm_rf_requests')->where('id', $id)->update(['status' => 'pending', 'submitted_at' => now(), 'decision_note' => null, 'updated_at' => now()]);
        $this->log($id, 'submit', $actor, 'Gửi duyệt');
    }

    public function approve(array $actor, int $id, ?string $note): void
    {
        $r = $this->find($id);
        if ($r->status !== 'pending') {
            throw new RefundException('Phiếu chưa ở trạng thái chờ duyệt.', 409);
        }
        $set = $this->settings();
        if (! $this->canApprove($actor, (int) $r->amount, $set)) {
            throw new RefundException('Phiếu từ ' . number_format($set['approval_threshold'], 0, ',', '.') . 'đ trở lên cần Hiệu trưởng / Phó hiệu trưởng duyệt.', 403);
        }
        if ($actor['id'] && (int) $r->requested_by_id === (int) $actor['id'] && $actor['role'] !== 'super_admin') {
            throw new RefundException('Người lập phiếu không được tự duyệt phiếu của mình.', 403);
        }
        DB::table('sm_rf_requests')->where('id', $id)->update([
            'status' => 'approved', 'approved_by' => $actor['name'], 'approved_by_id' => $actor['id'], 'approved_at' => now(), 'decision_note' => $note, 'updated_at' => now(),
        ]);
        $this->log($id, 'approve', $actor, $note ?: 'Duyệt chi');
    }

    public function reject(array $actor, int $id, string $note): void
    {
        $r = $this->find($id);
        if ($r->status !== 'pending') {
            throw new RefundException('Phiếu chưa ở trạng thái chờ duyệt.', 409);
        }
        if (! $this->canApprove($actor, (int) $r->amount, $this->settings())) {
            throw new RefundException('Bạn không có quyền xử lý phiếu này.', 403);
        }
        if (trim($note) === '') {
            throw new RefundException('Vui lòng nhập lý do từ chối.', 422);
        }
        DB::table('sm_rf_requests')->where('id', $id)->update(['status' => 'rejected', 'approved_by' => $actor['name'], 'approved_by_id' => $actor['id'], 'approved_at' => now(), 'decision_note' => $note, 'updated_at' => now()]);
        $this->log($id, 'reject', $actor, $note);
    }

    public function cancel(array $actor, int $id): void
    {
        $r = $this->find($id);
        if (! in_array($r->status, ['draft', 'pending', 'approved'], true)) {
            throw new RefundException('Không thể hủy phiếu ở trạng thái hiện tại.', 409);
        }
        DB::table('sm_rf_requests')->where('id', $id)->update(['status' => 'cancelled', 'updated_at' => now()]);
        $this->log($id, 'cancel', $actor, 'Hủy phiếu');
    }

    /** Chi tiền: ghi sổ theo hình thức chi (ví / bù trừ hóa đơn / tiền mặt / chuyển khoản) */
    public function pay(array $actor, int $id, ?string $ref): array
    {
        return DB::transaction(function () use ($actor, $id, $ref) {
            $r = DB::table('sm_rf_requests')->where('id', $id)->lockForUpdate()->first();
            if (! $r) {
                throw new RefundException('Không tìm thấy phiếu hoàn trả.', 404);
            }
            if ($r->status !== 'approved') {
                throw new RefundException('Chỉ chi được phiếu đã duyệt.', 409);
            }
            if ($r->payout_method === 'bank_transfer' && trim((string) $ref) === '') {
                throw new RefundException('Chuyển khoản cần nhập mã giao dịch ngân hàng.', 422);
            }
            $amount = (int) $r->amount;
            $student = DB::table('sm_students')->where('id', $r->student_id)->first(['id', 'code']);

            // kiểm tra lại nguồn tiền tại thời điểm chi
            if ($r->source === 'invoice') {
                if ($amount > $this->invoiceState((int) $r->invoice_id, $id)['excess']) {
                    throw new RefundException('Hóa đơn không còn đủ phần nộp thừa để hoàn.', 409);
                }
            } else {
                $bal = (int) DB::table('sm_wallets')->where('student_code', $student->code)->lockForUpdate()->value('balance');
                if ($amount > $bal) {
                    throw new RefundException('Số dư ví hiện không đủ để chi.', 409);
                }
                DB::table('sm_wallets')->where('student_code', $student->code)->update(['balance' => $bal - $amount, 'updated_at' => now()]);
                DB::table('sm_wallet_tx')->insert(['student_code' => $student->code, 'type' => 'refund', 'amount' => -$amount, 'method' => 'wallet', 'status' => 'success', 'gateway_ref' => $r->code, 'title' => "Hoàn trả số dư ví ({$r->code})", 'created_at' => now()]);
            }

            if ($r->payout_method === 'wallet') {
                $row = DB::table('sm_wallets')->where('student_code', $student->code)->lockForUpdate()->first();
                if ($row) {
                    DB::table('sm_wallets')->where('student_code', $student->code)->update(['balance' => (int) $row->balance + $amount, 'updated_at' => now()]);
                } else {
                    DB::table('sm_wallets')->insert(['student_code' => $student->code, 'balance' => $amount, 'updated_at' => now()]);
                }
                DB::table('sm_wallet_tx')->insert(['student_code' => $student->code, 'type' => 'refund', 'amount' => $amount, 'method' => 'wallet', 'status' => 'success', 'gateway_ref' => $r->code, 'title' => "Nhận hoàn trả ({$r->code})", 'created_at' => now()]);
            } elseif ($r->payout_method === 'offset') {
                $o = $this->invoiceState((int) $r->offset_invoice_id);
                if ($amount > $o['outstanding']) {
                    throw new RefundException('Công nợ hóa đơn bù trừ đã thay đổi, không đủ để bù trừ.', 409);
                }
                $prefix = 'PT' . date('y');
                $next = (int) DB::table('sm_payments')->where('receipt_code', 'like', $prefix . '%')->lockForUpdate()->max(DB::raw('CAST(SUBSTRING(receipt_code, 5) AS UNSIGNED)')) + 1;
                $pid = DB::table('sm_payments')->insertGetId([
                    'receipt_code' => sprintf('%s%06d', $prefix, $next), 'invoice_id' => $o['id'], 'student_id' => $r->student_id, 'amount' => $amount,
                    'method' => 'cash', 'reference' => $r->code, 'payer_note' => "Bù trừ từ phiếu hoàn trả {$r->code}", 'status' => 'confirmed',
                    'paid_at' => now(), 'created_at' => now(), 'confirmed_by' => $actor['name'], 'confirmed_at' => now(),
                ]);
                DB::table('sm_payment_log')->insert(['payment_id' => $pid, 'action' => 'collect', 'detail' => "Bù trừ từ {$r->code}", 'actor' => $actor['name'], 'created_at' => now()]);
            }

            $voucher = sprintf('PC%s-%06d', date('y'), $id);
            DB::table('sm_rf_requests')->where('id', $id)->update([
                'status' => 'paid', 'paid_by' => $actor['name'], 'paid_at' => now(), 'payout_ref' => $ref, 'voucher_no' => $voucher, 'updated_at' => now(),
            ]);
            $this->log($id, 'pay', $actor, 'Chi ' . number_format($amount, 0, ',', '.') . 'đ qua ' . (self::METHODS[$r->payout_method] ?? $r->payout_method) . ($ref ? " · mã {$ref}" : ''));

            return ['voucher_no' => $voucher];
        });
    }

    /** Duyệt / từ chối hàng loạt: trả về kết quả từng phiếu */
    public function bulk(array $actor, string $action, array $ids, ?string $note): array
    {
        $ok = 0;
        $errors = [];
        foreach ($ids as $id) {
            try {
                $action === 'approve' ? $this->approve($actor, (int) $id, $note) : $this->reject($actor, (int) $id, (string) $note);
                $ok++;
            } catch (RefundException $e) {
                $errors[] = ['id' => (int) $id, 'message' => $e->getMessage()];
            }
        }

        return ['ok' => $ok, 'errors' => $errors];
    }

    /* ------------------------------------------------------------------ */
    /* Tổng quan + báo cáo                                                 */
    /* ------------------------------------------------------------------ */

    public function overview(): array
    {
        $set = $this->settings();
        $byStatus = DB::table('sm_rf_requests')->groupBy('status')->selectRaw('status, COUNT(*) AS n, COALESCE(SUM(amount),0) AS amt')->get()->keyBy('status');
        $g = fn ($s, $f) => (int) ($byStatus[$s]->$f ?? 0);
        $monthStart = date('Y-m-01');

        $byReason = DB::table('sm_rf_requests')->whereIn('status', self::ACTIVE)->groupBy('reason')->selectRaw('reason, COUNT(*) AS n, SUM(amount) AS amt')->get()
            ->map(fn ($x) => ['key' => $x->reason, 'label' => self::REASONS[$x->reason] ?? $x->reason, 'count' => (int) $x->n, 'amount' => (int) $x->amt])->all();
        $byMethod = DB::table('sm_rf_requests')->where('status', 'paid')->groupBy('payout_method')->selectRaw('payout_method, COUNT(*) AS n, SUM(amount) AS amt')->get()
            ->map(fn ($x) => ['key' => $x->payout_method, 'label' => self::METHODS[$x->payout_method] ?? $x->payout_method, 'count' => (int) $x->n, 'amount' => (int) $x->amt])->all();

        $trend = DB::select("SELECT DATE_FORMAT(created_at, '%Y-%m') AS ym, COUNT(*) AS n, COALESCE(SUM(amount),0) AS requested,
                COALESCE(SUM(CASE WHEN status = 'paid' THEN amount ELSE 0 END),0) AS paid
            FROM sm_rf_requests WHERE created_at >= DATE_SUB(?, INTERVAL 11 MONTH) GROUP BY DATE_FORMAT(created_at, '%Y-%m') ORDER BY ym", [$monthStart]);

        $overdue = DB::table('sm_rf_requests')->where('status', 'pending')->where('submitted_at', '<', now()->subDays($set['sla_days']))->count();
        $needBgh = DB::table('sm_rf_requests')->where('status', 'pending')->where('amount', '>=', $set['approval_threshold'])->count();

        return [
            'counts' => ['draft' => $g('draft', 'n'), 'pending' => $g('pending', 'n'), 'approved' => $g('approved', 'n'), 'paid' => $g('paid', 'n'), 'rejected' => $g('rejected', 'n'), 'cancelled' => $g('cancelled', 'n')],
            'amounts' => ['pending' => $g('pending', 'amt'), 'approved' => $g('approved', 'amt'), 'paid' => $g('paid', 'amt')],
            'paid_this_month' => (int) DB::table('sm_rf_requests')->where('status', 'paid')->where('paid_at', '>=', $monthStart)->sum('amount'),
            'overdue' => $overdue, 'need_bgh' => $needBgh, 'suggestions' => count($this->suggestions()),
            'by_reason' => $byReason, 'by_method' => $byMethod,
            'trend' => array_map(fn ($t) => ['month' => $t->ym, 'count' => (int) $t->n, 'requested' => (int) $t->requested, 'paid' => (int) $t->paid], $trend),
            'recent' => $this->index(['per_page' => 6])['items'], 'settings' => $set,
        ];
    }

    public function report(string $from, string $to): array
    {
        $rows = $this->baseQuery()->where('r.status', 'paid')->whereDate('r.paid_at', '>=', $from)->whereDate('r.paid_at', '<=', $to)->orderBy('r.paid_at')->get()->map(fn ($r) => $this->fmt($r))->all();
        $sum = fn (string $key) => collect($rows)->groupBy($key)->map(fn ($g, $k) => ['key' => (string) $k, 'count' => $g->count(), 'amount' => (int) $g->sum('amount')])->values()->all();
        $monthly = collect($rows)->groupBy(fn ($r) => substr($r['paid_at'], 0, 7))->map(fn ($g, $k) => ['key' => $k, 'count' => $g->count(), 'amount' => (int) $g->sum('amount')])->values()->all();

        return [
            'from' => $from, 'to' => $to, 'total_count' => count($rows), 'total_amount' => (int) array_sum(array_column($rows, 'amount')),
            'by_reason' => array_map(fn ($x) => $x + ['label' => self::REASONS[$x['key']] ?? $x['key']], $sum('reason')),
            'by_method' => array_map(fn ($x) => $x + ['label' => self::METHODS[$x['key']] ?? $x['key']], $sum('payout_method')),
            'monthly' => $monthly, 'rows' => $rows,
        ];
    }
}
