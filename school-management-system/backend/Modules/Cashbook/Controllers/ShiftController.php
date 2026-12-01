<?php

namespace Modules\Cashbook\Controllers;

use App\Core\Traits\ApiResponse;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Routing\Controller;
use Modules\Cashbook\Services\PaymentDeskService;
use Modules\Cashbook\Services\ShiftService;
use Modules\Cashbook\Services\VoucherService;
use Modules\Cashbook\Support\PagedResponse;

/** Ca thu quỹ, kiểm kê, đối soát và xác nhận phiếu nộp học phí. */
class ShiftController extends Controller
{
    use ApiResponse, PagedResponse;

    public function __construct(private ShiftService $shifts, private PaymentDeskService $desk, private VoucherService $vouchers) {}

    public function index(Request $r): JsonResponse
    {
        return $this->success($this->paged($this->shifts->shifts($r->only(['account_id', 'status', 'from', 'to']), $this->per($r, 10)), ['current' => $this->shifts->current()]));
    }

    public function open(Request $r): JsonResponse
    {
        $d = $r->validate(['account_id' => 'required|integer|exists:cb_accounts,id', 'note' => 'nullable|string|max:500']);

        return $this->success($this->shifts->open($d['account_id'], $d['note'] ?? null), 'Đã mở ca thu', 201);
    }

    public function close(Request $r, int $id): JsonResponse
    {
        $d = $r->validate(['counted_amount' => 'required|integer|min:0', 'denominations' => 'nullable|array', 'note' => 'nullable|string|max:500']);

        return $this->success($this->shifts->close($id, $d['counted_amount'], $d['denominations'] ?? null, $d['note'] ?? null), 'Đã chốt ca');
    }

    public function counts(Request $r): JsonResponse
    {
        return $this->success($this->paged($this->shifts->counts($r->only(['account_id', 'only_diff', 'from', 'to']), $this->per($r, 10))));
    }

    public function storeCount(Request $r): JsonResponse
    {
        $d = $r->validate(['account_id' => 'required|integer|exists:cb_accounts,id', 'counted_amount' => 'required|integer|min:0', 'denominations' => 'nullable|array', 'note' => 'nullable|string|max:500']);

        return $this->success($this->shifts->createCount($d['account_id'], $d['counted_amount'], $d['denominations'] ?? null, $d['note'] ?? null), 'Đã lưu biên bản kiểm kê', 201);
    }

    public function adjust(int $id): JsonResponse
    {
        return $this->success($this->shifts->adjustFromCount($id, $this->vouchers), 'Đã tạo phiếu điều chỉnh chờ duyệt', 201);
    }

    public function reconcile(Request $r): JsonResponse
    {
        $d = $r->validate(['from' => 'required|date', 'to' => 'required|date|after_or_equal:from', 'account_id' => 'nullable|integer']);

        return $this->success($this->shifts->reconcile($d['from'], $d['to'], $d['account_id'] ?? null));
    }

    // Phiếu nộp học phí chờ xác nhận
    public function pendingPayments(Request $r): JsonResponse
    {
        return $this->success($this->paged($this->desk->pending($r->only(['method', 'search']), $this->per($r))));
    }

    public function confirmPayment(int $id): JsonResponse
    {
        return $this->success($this->desk->confirm($id), 'Đã xác nhận thu và ghi sổ quỹ');
    }

    public function rejectPayment(Request $r, int $id): JsonResponse
    {
        return $this->success($this->desk->reject($id, $r->validate(['reason' => 'required|string|max:255'])['reason']), 'Đã từ chối phiếu nộp');
    }

    public function confirmPayments(Request $r): JsonResponse
    {
        $d = $r->validate(['ids' => 'required|array|min:1|max:200', 'ids.*' => 'integer']);

        return $this->success($this->desk->confirmMany($d['ids']), 'Đã xử lý xác nhận hàng loạt');
    }
}
