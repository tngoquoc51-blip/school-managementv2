<?php

namespace Modules\Cashbook\Controllers;

use App\Core\Traits\ApiResponse;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Routing\Controller;
use Modules\Cashbook\Services\MasterService;
use Modules\Cashbook\Support\CashMeta;

class MasterController extends Controller
{
    use ApiResponse;

    public function __construct(private MasterService $service) {}

    public function accounts(): JsonResponse
    {
        return $this->success($this->service->accounts());
    }

    private function accountRules(bool $create): array
    {
        return ['code' => $create ? 'required|string|max:20|regex:/^[A-Za-z0-9_\-]+$/' : 'nullable', 'name' => 'required|string|max:120', 'type' => 'required|in:' . implode(',', array_keys(CashMeta::ACCOUNT_TYPES)),
            'bank_name' => 'nullable|string|max:100', 'account_no' => 'nullable|string|max:40', 'account_holder' => 'nullable|string|max:120', 'methods' => 'nullable|array', 'methods.*' => 'in:' . implode(',', array_keys(CashMeta::METHODS)),
            'opening_balance' => 'required|integer', 'opening_date' => 'required|date', 'color' => 'nullable|string|max:9', 'note' => 'nullable|string|max:255', 'sort_order' => 'nullable|integer', 'is_active' => 'nullable|boolean'];
    }

    public function storeAccount(Request $r): JsonResponse
    {
        return $this->success($this->service->saveAccount(null, $r->validate($this->accountRules(true))), 'Đã thêm tài khoản quỹ', 201);
    }

    public function updateAccount(Request $r, int $id): JsonResponse
    {
        return $this->success($this->service->saveAccount($id, $r->validate($this->accountRules(false))), 'Đã cập nhật tài khoản quỹ');
    }

    public function toggleAccount(int $id): JsonResponse
    {
        return $this->success($this->service->toggleAccount($id));
    }

    public function categories(): JsonResponse
    {
        return $this->success($this->service->categories());
    }

    public function storeCategory(Request $r): JsonResponse
    {
        $d = $r->validate(['name' => 'required|string|max:120', 'direction' => 'required|in:in,out', 'color' => 'nullable|string|max:9', 'sort_order' => 'nullable|integer', 'is_active' => 'nullable|boolean']);

        return $this->success($this->service->saveCategory(null, $d), 'Đã thêm hạng mục', 201);
    }

    public function updateCategory(Request $r, int $id): JsonResponse
    {
        $d = $r->validate(['name' => 'required|string|max:120', 'color' => 'nullable|string|max:9', 'sort_order' => 'nullable|integer', 'is_active' => 'nullable|boolean']);

        return $this->success($this->service->saveCategory($id, $d), 'Đã cập nhật hạng mục');
    }

    public function destroyCategory(int $id): JsonResponse
    {
        $this->service->deleteCategory($id);

        return $this->success(null, 'Đã xóa hạng mục');
    }
}
