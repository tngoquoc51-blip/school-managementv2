<?php

namespace Modules\AccountantBilling\Services;

use Illuminate\Support\Facades\DB;
use Modules\AccountantBilling\Middleware\FinanceStaffAuth;

class RefundService
{
    public const REASONS = [
        'overpaid'      => 'Nộp thừa tiền',
        'duplicate'     => 'Nộp trùng / chuyển khoản hai lần',
        'transfer_out'  => 'Học sinh chuyển trường',
        'drop_out'      => 'Học sinh thôi học',
        'waiver'        => 'Được miễn giảm sau khi đã nộp',
        'cancelled_fee' => 'Hủy khoản thu tự nguyện (bảo hiểm, quỹ…)',
        'wrong_amount'  => 'Thu sai số tiền',
        'other'         => 'Lý do khác',
    ];

    public const METHODS = [
        'cash'          => 'Tiền mặt',
        'bank_transfer' => 'Chuyển khoản',
        'wallet'        => 'Cộng vào ví học sinh',
    ];

    public const STATUSES = ['pending', 'approved', 'paid', 'rejected', 'cancelled'];

    /** Các trạng thái làm "khóa" số tiền có thể hoàn của phiếu thu gốc. */
    public const ACTIVE = ['pending', 'approved', 'paid'];

    public static function selfApproveLimit(): int
    {
        return (int) (DB::table('sm_fee_settings')->where('skey', 'refund_self_approve_limit')->value('svalue') ?? 0);
    }

    public static function canApprove(object $staff, int $amount): bool
    {
        if (in_array($staff->role, FinanceStaffAuth::APPROVE_ROLES, true)) {
            return true;
        }
        return $staff->role === 'accountant' && $amount <= self::selfApproveLimit();
    }

    public static function canWrite(object $staff): bool
    {
        return in_array($staff->role, FinanceStaffAuth::WRITE_ROLES, true);
    }

    /** Số tiền còn hoàn được của 1 phiếu thu (trừ các yêu cầu đang hoạt động, có thể bỏ qua 1 yêu cầu). */
    public static function refundable(int $paymentId, ?int $exceptRefundId = null): int
    {
        $amount = (int) DB::table('sm_payments')->where('id', $paymentId)->where('status', 'confirmed')->value('amount');
        $used = (int) DB::table('sm_refunds')->where('payment_id', $paymentId)->whereIn('status', self::ACTIVE)
            ->when($exceptRefundId, fn ($q) => $q->where('id', '!=', $exceptRefundId))->sum('amount');
        return max($amount - $used, 0);
    }

    public static function log(int $refundId, string $action, ?string $detail, string $actor): void
    {
        DB::table('sm_refund_logs')->insert([
            'refund_id' => $refundId,
            'action' => $action,
            'detail' => $detail ? mb_substr($detail, 0, 500) : null,
            'actor' => $actor,
            'created_at' => now()->format('Y-m-d H:i:s'),
        ]);
    }

    /** Truy vấn nền: yêu cầu hoàn trả kèm học sinh, lớp, hóa đơn, phiếu thu gốc. */
    public static function baseQuery()
    {
        return DB::table('sm_refunds as r')
            ->join('sm_students as s', 's.id', '=', 'r.student_id')
            ->join('sm_invoices as v', 'v.id', '=', 'r.invoice_id')
            ->join('sm_payments as p', 'p.id', '=', 'r.payment_id')
            ->leftJoin('sm_enrollments as e', function ($j) {
                $j->on('e.student_id', '=', 'r.student_id')->on('e.school_year_id', '=', 'r.school_year_id');
            })
            ->leftJoin('sm_classes as c', 'c.id', '=', 'e.class_id')
            ->selectRaw('r.*, s.code AS student_code, s.full_name AS student_name, c.name AS class_name,
                         v.code AS invoice_code, v.title AS invoice_title, p.receipt_code AS receipt_code,
                         p.amount AS payment_amount, p.method AS payment_method');
    }

    public static function cast(object $r): array
    {
        return [
            'id' => (int) $r->id, 'code' => $r->code, 'student_id' => (int) $r->student_id,
            'student_code' => $r->student_code, 'student_name' => $r->student_name, 'class_name' => $r->class_name,
            'school_year_id' => (int) $r->school_year_id,
            'invoice_id' => (int) $r->invoice_id, 'invoice_code' => $r->invoice_code, 'invoice_title' => $r->invoice_title,
            'payment_id' => (int) $r->payment_id, 'receipt_code' => $r->receipt_code,
            'payment_amount' => (int) $r->payment_amount, 'payment_method' => $r->payment_method,
            'amount' => (int) $r->amount, 'reason' => $r->reason, 'reason_label' => self::REASONS[$r->reason] ?? $r->reason,
            'reason_note' => $r->reason_note, 'method' => $r->method, 'method_label' => self::METHODS[$r->method] ?? $r->method,
            'bank_name' => $r->bank_name, 'bank_account' => $r->bank_account, 'account_holder' => $r->account_holder,
            'cancel_invoice' => (bool) $r->cancel_invoice, 'status' => $r->status,
            'requested_by' => $r->requested_by, 'requested_at' => $r->requested_at,
            'decided_by' => $r->decided_by, 'decided_at' => $r->decided_at, 'decision_note' => $r->decision_note,
            'paid_by' => $r->paid_by, 'paid_at' => $r->paid_at, 'paid_reference' => $r->paid_reference,
            'cancelled_by' => $r->cancelled_by, 'cancelled_at' => $r->cancelled_at, 'cancel_reason' => $r->cancel_reason,
        ];
    }

    public static function abilities(object $staff, array $r): array
    {
        $write = self::canWrite($staff);
        return [
            'approve' => $r['status'] === 'pending' && self::canApprove($staff, $r['amount']),
            'reject'  => $r['status'] === 'pending' && self::canApprove($staff, $r['amount']),
            'pay'     => $r['status'] === 'approved' && $write,
            'cancel'  => in_array($r['status'], ['pending', 'approved'], true) && $write,
            'print'   => in_array($r['status'], ['approved', 'paid'], true),
        ];
    }
}
