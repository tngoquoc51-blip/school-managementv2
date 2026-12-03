<?php

namespace Modules\StudentLedger\Controllers;

use App\Http\Controllers\Controller;
use DomainException;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Modules\StudentLedger\Services\LedgerService;

/**
 * API Lịch sử giao dịch của học sinh – /api/v1/hs/ledger/...  (middleware StudentToken).
 * Mọi dữ liệu đều lọc theo học sinh đang đăng nhập, không thể xem giao dịch của học sinh khác.
 */
class LedgerController extends Controller
{
    private function svc(): LedgerService
    {
        return app(LedgerService::class);
    }

    private function me(Request $r): array
    {
        $a = (array) $r->attributes->get('sm_account');
        abort_unless(!empty($a['student_id']) && !empty($a['username']), 401, 'Phiên đăng nhập không hợp lệ. Vui lòng đăng nhập lại.');

        return [(int) $a['student_id'], (string) $a['username']];
    }

    private function ok($data, string $message = 'OK', array $extra = []): JsonResponse
    {
        return response()->json(array_merge(['data' => $data, 'message' => $message], $extra));
    }

    public function overview(Request $r): JsonResponse
    {
        [$sid, $code] = $this->me($r);
        $d = $r->validate(['end' => 'nullable|date_format:Y-m']);

        return $this->ok($this->svc()->overview($sid, $code, $d['end'] ?? null));
    }

    public function index(Request $r): JsonResponse
    {
        [$sid, $code] = $this->me($r);
        $f = $r->validate([
            'kind' => 'nullable|in:fee,topup,wallet_pay,refund,other', 'status' => 'nullable|in:success,pending,failed,cancelled', 'method' => 'nullable|string|max:20', 'q' => 'nullable|string|max:80',
            'from' => 'nullable|date_format:Y-m-d', 'to' => 'nullable|date_format:Y-m-d', 'min' => 'nullable|integer|min:0', 'max' => 'nullable|integer|min:0', 'starred' => 'nullable|boolean',
            'sort' => 'nullable|in:new,old,amount_desc,amount_asc', 'page' => 'nullable|integer|min:1', 'per_page' => 'nullable|integer|min:1|max:100', 'all' => 'nullable|boolean',
        ]);
        $res = $this->svc()->list($sid, $code, $f);

        return $this->ok($res['rows'], 'OK', ['meta' => $res['meta'], 'totals' => $res['totals']]);
    }

    public function pulse(Request $r): JsonResponse
    {
        [$sid, $code] = $this->me($r);

        return $this->ok($this->svc()->pulse($sid, $code));
    }

    public function show(Request $r, string $source, int $id): JsonResponse
    {
        [$sid, $code] = $this->me($r);
        abort_unless(in_array($source, ['payment', 'wallet'], true), 404, 'Loại giao dịch không hợp lệ.');
        $d = $this->svc()->detail($sid, $code, $source, $id);
        abort_unless($d, 404, 'Không tìm thấy giao dịch của em.');

        return $this->ok($d);
    }

    public function note(Request $r, string $source, int $id): JsonResponse
    {
        [$sid, $code] = $this->me($r);
        abort_unless(in_array($source, ['payment', 'wallet'], true), 404, 'Loại giao dịch không hợp lệ.');
        $d = $r->validate(['note' => 'nullable|string|max:500', 'starred' => 'nullable|boolean']);
        try {
            $res = $this->svc()->setNote($sid, $code, $source, $id, array_key_exists('note', $d) ? (string) $d['note'] : null, array_key_exists('starred', $d) ? (bool) $d['starred'] : null);
        } catch (DomainException $e) {
            abort(404, $e->getMessage());
        }

        return $this->ok($res, 'Đã lưu ghi chú.');
    }

    public function statement(Request $r): JsonResponse
    {
        [$sid, $code] = $this->me($r);
        $d = $r->validate(['from' => 'nullable|date_format:Y-m-d', 'to' => 'nullable|date_format:Y-m-d']);

        return $this->ok($this->svc()->statement($sid, $code, $d['from'] ?? null, $d['to'] ?? null));
    }
}
