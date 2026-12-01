<?php

namespace Modules\Cashbook\Controllers;

use App\Core\Traits\ApiResponse;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Routing\Controller;
use Modules\Cashbook\Services\VoucherService;
use Modules\Cashbook\Support\PagedResponse;

class VoucherController extends Controller
{
    use ApiResponse, PagedResponse;

    private const FILTERS = ['status', 'direction', 'account_id', 'category_id', 'from', 'to', 'search', 'sort', 'dir'];

    public function __construct(private VoucherService $service) {}

    public function index(Request $r): JsonResponse
    {
        return $this->success($this->paged($this->service->paginate($r->only(self::FILTERS), $this->per($r)), ['counts' => $this->service->counts()]));
    }

    public function show(int $id): JsonResponse
    {
        return $this->success($this->service->show($id));
    }

    private function rules(): array
    {
        return ['direction' => 'required|in:in,out,transfer', 'account_id' => 'required|integer|exists:cb_accounts,id', 'to_account_id' => 'nullable|integer|exists:cb_accounts,id',
            'category_id' => 'nullable|integer|exists:cb_categories,id', 'amount' => 'required|integer|min:1|max:100000000000', 'voucher_at' => 'required|date',
            'counterparty' => 'nullable|string|max:150', 'student_id' => 'nullable|integer', 'description' => 'required|string|max:500', 'reference' => 'nullable|string|max:80',
            'mode' => 'nullable|in:draft,submit,post'];
    }

    public function store(Request $r): JsonResponse
    {
        $d = $r->validate($this->rules());
        $res = $this->service->save(null, $d, $d['mode'] ?? 'draft');

        return $this->success($res, ($d['mode'] ?? 'draft') === 'post' ? 'Đã ghi sổ phiếu' : 'Đã lưu phiếu', 201);
    }

    public function update(Request $r, int $id): JsonResponse
    {
        $d = $r->validate($this->rules());

        return $this->success($this->service->save($id, $d, $d['mode'] ?? 'draft'), 'Đã cập nhật phiếu');
    }

    public function destroy(int $id): JsonResponse
    {
        $this->service->delete($id);

        return $this->success(null, 'Đã xóa phiếu');
    }

    public function submit(int $id): JsonResponse
    {
        return $this->success($this->service->submit($id), 'Đã gửi duyệt');
    }

    public function approve(int $id): JsonResponse
    {
        return $this->success($this->service->approve($id), 'Đã duyệt và ghi sổ');
    }

    public function reject(Request $r, int $id): JsonResponse
    {
        return $this->success($this->service->reject($id, $r->validate(['reason' => 'required|string|max:255'])['reason']), 'Đã từ chối phiếu');
    }

    public function void(Request $r, int $id): JsonResponse
    {
        return $this->success($this->service->void($id, $r->validate(['reason' => 'required|string|max:255'])['reason']), 'Đã hủy phiếu');
    }

    public function duplicate(int $id): JsonResponse
    {
        return $this->success($this->service->duplicate($id), 'Đã nhân bản thành bản nháp', 201);
    }

    public function export(Request $r)
    {
        return $this->service->export($r->only(['status', 'direction', 'from', 'to']));
    }
}
