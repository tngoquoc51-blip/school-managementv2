<?php

namespace Modules\ParentPortal\Services;

use Illuminate\Support\Facades\DB;

/** Học phí của con: hóa đơn, đã nộp, còn nợ, lịch sử giao dịch (đồng bộ với Sổ quỹ kế toán). */
class FinanceService
{
    public const METHOD = ['cash' => 'Tiền mặt', 'bank_transfer' => 'Chuyển khoản', 'card' => 'Thẻ', 'ewallet' => 'Ví điện tử'];
    public const PAY_STATUS = ['confirmed' => 'Đã ghi nhận', 'pending' => 'Chờ kế toán xác nhận', 'rejected' => 'Bị từ chối', 'cancelled' => 'Đã hủy'];

    public function fees(int $sid): array
    {
        $inv = DB::table('sm_invoices as i')->leftJoin('sm_school_years as y', 'y.id', '=', 'i.school_year_id')
            ->where('i.student_id', $sid)->orderByDesc('i.issue_date')->orderByDesc('i.id')
            ->get(['i.id', 'i.code', 'i.title', 'i.term', 'i.issue_date', 'i.due_date', 'i.subtotal', 'i.discount', 'i.total', 'i.status', 'y.label as year']);

        $paid = DB::table('sm_payments')->where('student_id', $sid)->where('status', 'confirmed')->groupBy('invoice_id')
            ->selectRaw('invoice_id, SUM(amount) s')->pluck('s', 'invoice_id');
        $pend = DB::table('sm_payments')->where('student_id', $sid)->where('status', 'pending')->groupBy('invoice_id')
            ->selectRaw('invoice_id, SUM(amount) s')->pluck('s', 'invoice_id');

        $today = now()->toDateString();
        $totalAll = $paidAll = $pendAll = $debt = $overdue = 0;
        $nextDue = null;
        $invoices = [];
        foreach ($inv as $i) {
            $p = (int) ($paid[$i->id] ?? 0);
            $w = (int) ($pend[$i->id] ?? 0);
            $total = (int) $i->total;
            $remain = $i->status === 'cancelled' ? 0 : max(0, $total - $p);
            $state = $i->status === 'cancelled' ? 'cancelled' : ($remain === 0 ? 'paid' : ($p > 0 ? 'partial' : 'unpaid'));
            $isOverdue = $remain > 0 && $i->due_date && $i->due_date < $today;
            if ($i->status !== 'cancelled') {
                $totalAll += $total; $paidAll += min($p, $total); $debt += $remain; $pendAll += $w;
                if ($isOverdue) $overdue += $remain;
                if ($remain > 0 && $i->due_date && ($nextDue === null || $i->due_date < $nextDue['due_date'])) {
                    $nextDue = ['code' => $i->code, 'title' => $i->title, 'due_date' => $i->due_date, 'remain' => $remain];
                }
            }
            $invoices[] = [
                'id' => (int) $i->id, 'code' => $i->code, 'title' => $i->title, 'term' => $i->term, 'year' => $i->year,
                'issue_date' => $i->issue_date, 'due_date' => $i->due_date, 'subtotal' => (int) $i->subtotal, 'discount' => (int) $i->discount,
                'total' => $total, 'paid' => min($p, $total), 'pending' => $w, 'remain' => $remain, 'state' => $state, 'overdue' => $isOverdue,
            ];
        }

        $payments = DB::table('sm_payments as p')->leftJoin('sm_invoices as i', 'i.id', '=', 'p.invoice_id')
            ->where('p.student_id', $sid)->orderByDesc('p.paid_at')->orderByDesc('p.id')->limit(60)
            ->get(['p.id', 'p.receipt_code', 'p.amount', 'p.method', 'p.status', 'p.paid_at', 'p.reject_reason', 'i.code as invoice_code', 'i.title'])
            ->map(fn ($p) => [
                'id' => (int) $p->id, 'receipt_code' => $p->receipt_code, 'amount' => (int) $p->amount,
                'method' => $p->method, 'method_label' => self::METHOD[$p->method] ?? $p->method,
                'status' => $p->status, 'status_label' => self::PAY_STATUS[$p->status] ?? $p->status,
                'paid_at' => $p->paid_at, 'reject_reason' => $p->reject_reason, 'invoice_code' => $p->invoice_code, 'title' => $p->title,
            ])->all();

        return [
            'summary' => ['total' => $totalAll, 'paid' => $paidAll, 'pending' => $pendAll, 'debt' => $debt, 'overdue' => $overdue,
                'percent' => $totalAll ? round($paidAll * 100 / $totalAll, 1) : 100, 'next_due' => $nextDue],
            'invoices' => $invoices,
            'payments' => $payments,
        ];
    }
}
