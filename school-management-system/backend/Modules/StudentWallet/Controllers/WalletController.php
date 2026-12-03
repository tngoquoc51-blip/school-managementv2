<?php

namespace Modules\StudentWallet\Controllers;

use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Routing\Controller;
use Modules\StudentWallet\Services\LedgerService;
use Modules\StudentWallet\Services\PayService;
use Modules\StudentWallet\Services\TopupService;
use Modules\StudentWallet\Support\Student;
use Modules\StudentWallet\Support\WalletException;

/** API ví học phí cho học sinh (nằm trong nhóm route /hs đã có middleware đăng nhập học sinh). */
class WalletController extends Controller
{
    public function __construct(private LedgerService $ledger, private TopupService $topup, private PayService $pay) {}

    private function run(callable $fn, string $message = 'OK', int $status = 200): JsonResponse
    {
        try {
            return response()->json(['success' => true, 'message' => $message, 'data' => $fn()], $status);
        } catch (WalletException $e) {
            return response()->json(['success' => false, 'message' => $e->getMessage(), 'errors' => $e->errors], $e->status);
        }
    }

    public function summary(Request $r): JsonResponse
    {
        return $this->run(function () use ($r) {
            $stu = Student::of($r);
            $s = $this->ledger->summary($stu);
            $p = $this->pay->payable($stu);
            $s['fees'] = ['count' => count($p['items']), 'balance' => $p['total_balance'], 'overdue' => $p['overdue_count']];
            return $s;
        });
    }

    public function ledger(Request $r): JsonResponse
    {
        return $this->run(fn () => $this->ledger->ledger(Student::of($r), $r->query()));
    }

    public function receipt(Request $r, int $id): JsonResponse
    {
        return $this->run(fn () => $this->ledger->receipt(Student::of($r), $id));
    }

    public function topup(Request $r): JsonResponse
    {
        $d = $r->validate(['amount' => 'required|integer|min:1', 'method' => 'required|in:momo,vnpay']);
        return $this->run(fn () => $this->topup->create(Student::of($r), (int) $d['amount'], $d['method'], (string) $r->ip()), 'Đã tạo giao dịch nạp tiền.');
    }

    public function checkOrder(Request $r, string $ref): JsonResponse
    {
        return $this->run(fn () => $this->topup->check(Student::of($r), $ref));
    }

    public function cancelOrder(Request $r, string $ref): JsonResponse
    {
        return $this->run(fn () => $this->topup->cancel(Student::of($r), $ref), 'Đã hủy giao dịch.');
    }

    public function invoices(Request $r): JsonResponse
    {
        return $this->run(fn () => $this->pay->payable(Student::of($r)));
    }

    public function payInvoice(Request $r): JsonResponse
    {
        $d = $r->validate(['invoice_id' => 'required|integer', 'amount' => 'required|integer|min:1']);
        return $this->run(fn () => $this->pay->pay(Student::of($r), (int) $d['invoice_id'], (int) $d['amount']), 'Đã đóng học phí bằng ví.');
    }
}
