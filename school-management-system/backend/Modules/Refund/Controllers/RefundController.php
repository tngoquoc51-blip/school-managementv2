<?php

namespace Modules\Refund\Controllers;

use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Routing\Controller;
use Modules\Refund\Exceptions\RefundException;
use Modules\Refund\Services\RefundService;

class RefundController extends Controller
{
    public function __construct(private RefundService $svc) {}

    private function run(Request $r, callable $fn, string $message = 'OK', int $code = 200): JsonResponse
    {
        try {
            return response()->json(['success' => true, 'message' => $message, 'data' => $fn($r->attributes->get('rf_actor'))], $code);
        } catch (RefundException $e) {
            return response()->json(['success' => false, 'message' => $e->getMessage()], $e->status);
        }
    }

    private function rules(): array
    {
        return [
            'student_id' => 'required|integer', 'source' => 'required|in:invoice,wallet', 'invoice_id' => 'nullable|integer',
            'reason' => 'required|string|max:20', 'amount' => 'required|integer|min:1', 'payout_method' => 'required|in:cash,bank_transfer,wallet,offset',
            'bank_name' => 'nullable|string|max:80', 'bank_account_no' => 'nullable|string|max:30', 'bank_account_name' => 'nullable|string|max:80',
            'offset_invoice_id' => 'nullable|integer', 'note' => 'nullable|string|max:500', 'evidence' => 'nullable|string|max:500',
        ];
    }

    public function meta(Request $r)
    {
        return $this->run($r, fn ($a) => $this->svc->meta($a));
    }

    public function overview(Request $r)
    {
        return $this->run($r, fn ($a) => $this->svc->overview());
    }

    public function report(Request $r)
    {
        $d = $r->validate(['from' => 'required|date_format:Y-m-d', 'to' => 'required|date_format:Y-m-d|after_or_equal:from']);

        return $this->run($r, fn ($a) => $this->svc->report($d['from'], $d['to']));
    }

    public function suggestions(Request $r)
    {
        return $this->run($r, fn ($a) => $this->svc->suggestions());
    }

    public function studentSearch(Request $r)
    {
        $q = trim((string) $r->query('q', ''));

        return $this->run($r, fn ($a) => mb_strlen($q) < 2 ? [] : $this->svc->studentSearch($q));
    }

    public function refundable(Request $r, int $id)
    {
        return $this->run($r, fn ($a) => $this->svc->refundable($id));
    }

    public function settings(Request $r)
    {
        return $this->run($r, fn ($a) => $this->svc->settings());
    }

    public function saveSettings(Request $r)
    {
        $d = $r->validate([
            'approval_threshold' => 'nullable|integer|min:0', 'evidence_required_over' => 'nullable|integer|min:0',
            'max_single_refund' => 'nullable|integer|min:1', 'sla_days' => 'nullable|integer|between:1,60',
        ]);

        return $this->run($r, fn ($a) => $this->svc->saveSettings($a, $d), 'Đã lưu cấu hình');
    }

    public function index(Request $r)
    {
        return $this->run($r, fn ($a) => $this->svc->index($r->query()));
    }

    public function show(Request $r, int $id)
    {
        return $this->run($r, fn ($a) => $this->svc->show($id));
    }

    public function store(Request $r)
    {
        $d = $r->validate($this->rules() + ['submit' => 'nullable|boolean']);

        return $this->run($r, fn ($a) => $this->svc->create($a, $d, ! empty($d['submit'])), 'Đã lập đề nghị hoàn trả', 201);
    }

    public function update(Request $r, int $id)
    {
        $d = $r->validate($this->rules());
        unset($d['student_id']);

        return $this->run($r, function ($a) use ($id, $d) {
            $this->svc->update($a, $id, $d);

            return null;
        }, 'Đã cập nhật phiếu');
    }

    public function submit(Request $r, int $id)
    {
        return $this->run($r, function ($a) use ($id) {
            $this->svc->submit($a, $id);

            return null;
        }, 'Đã gửi duyệt');
    }

    public function approve(Request $r, int $id)
    {
        $d = $r->validate(['note' => 'nullable|string|max:255']);

        return $this->run($r, function ($a) use ($id, $d) {
            $this->svc->approve($a, $id, $d['note'] ?? null);

            return null;
        }, 'Đã duyệt chi');
    }

    public function reject(Request $r, int $id)
    {
        $d = $r->validate(['note' => 'required|string|max:255']);

        return $this->run($r, function ($a) use ($id, $d) {
            $this->svc->reject($a, $id, $d['note']);

            return null;
        }, 'Đã từ chối phiếu');
    }

    public function pay(Request $r, int $id)
    {
        $d = $r->validate(['payout_ref' => 'nullable|string|max:80']);

        return $this->run($r, fn ($a) => $this->svc->pay($a, $id, $d['payout_ref'] ?? null), 'Đã chi tiền và ghi sổ');
    }

    public function cancel(Request $r, int $id)
    {
        return $this->run($r, function ($a) use ($id) {
            $this->svc->cancel($a, $id);

            return null;
        }, 'Đã hủy phiếu');
    }

    public function bulk(Request $r)
    {
        $d = $r->validate(['action' => 'required|in:approve,reject', 'ids' => 'required|array|min:1|max:100', 'ids.*' => 'integer', 'note' => 'nullable|string|max:255']);

        return $this->run($r, fn ($a) => $this->svc->bulk($a, $d['action'], $d['ids'], $d['note'] ?? null), 'Đã xử lý hàng loạt');
    }
}
