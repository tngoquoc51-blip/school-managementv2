<?php

namespace Modules\Payroll\Controllers;

use Illuminate\Http\Request;

class StaffController extends BaseController
{
    public function index(Request $r)
    {
        [$page, $per] = $this->page($r);
        return $this->success($this->repo->staffList($this->year($r), ['q' => trim((string) $r->query('q', '')), 'subject_id' => $r->query('subject_id'), 'state' => (string) $r->query('state', '')], $page, $per));
    }

    public function show(Request $r, int $id)
    {
        $t = $this->repo->staff($id, $this->year($r));
        return $t ? $this->success($t) : $this->error('Không tìm thấy giáo viên', 404);
    }

    public function update(Request $r, int $id)
    {
        if ($d = $this->denyWrite($r)) return $d;
        $in = $r->all();
        if ($e = $this->check($in, [
            'rank_code' => 'required|max:40', 'step' => 'required|integer|min:1|max:12', 'coefficient' => 'required|numeric|min:1|max:10', 'seniority_years' => 'required|integer|min:0|max:45',
            'position_coef' => 'nullable|numeric|min:0|max:3', 'dependents' => 'nullable|integer|min:0|max:10', 'employment' => 'required|in:official,contract', 'bank_name' => 'nullable|max:60',
            'bank_no' => 'nullable|regex:/^[0-9 ]{6,30}$/', 'note' => 'nullable|max:250', 'allowances' => 'nullable|array',
        ], ['rank_code' => 'Hạng chức danh', 'step' => 'Bậc lương', 'coefficient' => 'Hệ số lương', 'seniority_years' => 'Thâm niên', 'position_coef' => 'Hệ số chức vụ', 'dependents' => 'Người phụ thuộc', 'bank_no' => 'Số tài khoản'])) return $e;
        try { $this->repo->saveStaff($id, $in, $this->name($r)); } catch (\RuntimeException $e) { return $this->error($e->getMessage(), 422); }
        return $this->success($this->repo->staff($id, $this->year($r)), 'Đã lưu hồ sơ lương');
    }

    public function sync(Request $r)
    {
        if ($d = $this->denyWrite($r)) return $d;
        return $this->success(['added' => $this->repo->syncProfiles()], 'Đã đồng bộ hồ sơ lương với danh sách giáo viên');
    }

    public function verify(Request $r)
    {
        if ($d = $this->denyWrite($r)) return $d;
        try { $n = $this->repo->verifyStaff((array) $r->input('ids', []), $this->name($r)); } catch (\RuntimeException $e) { return $this->error($e->getMessage(), 422); }
        return $this->success(['verified' => $n], "Đã đánh dấu đối chiếu $n hồ sơ");
    }

    public function teaching(Request $r)
    {
        return $this->success($this->repo->teaching($this->year($r)));
    }

    // ---- loại phụ cấp
    public function types()
    {
        return $this->success($this->repo->allowanceTypes());
    }

    private function typeRules(): array
    {
        return ['code' => 'required|alpha_dash|max:20', 'name' => 'required|max:100', 'kind' => 'required|in:fixed,coef,percent', 'amount' => 'required|numeric|min:0|max:1000000000', 'note' => 'nullable|max:250'];
    }

    public function storeType(Request $r)
    {
        if ($d = $this->denyWrite($r)) return $d;
        if ($e = $this->check($r->all(), $this->typeRules(), ['code' => 'Mã', 'name' => 'Tên phụ cấp', 'kind' => 'Cách tính', 'amount' => 'Giá trị mặc định'])) return $e;
        try { $id = $this->repo->saveType(null, $r->all(), $this->name($r)); } catch (\RuntimeException $e) { return $this->error($e->getMessage(), 422); }
        return $this->success(['id' => $id], 'Đã thêm loại phụ cấp', 201);
    }

    public function updateType(Request $r, int $id)
    {
        if ($d = $this->denyWrite($r)) return $d;
        if ($e = $this->check($r->all(), $this->typeRules(), ['code' => 'Mã', 'name' => 'Tên phụ cấp', 'kind' => 'Cách tính', 'amount' => 'Giá trị mặc định'])) return $e;
        try { $this->repo->saveType($id, $r->all(), $this->name($r)); } catch (\RuntimeException $e) { return $this->error($e->getMessage(), 422); }
        return $this->success(['id' => $id], 'Đã cập nhật loại phụ cấp');
    }

    public function destroyType(Request $r, int $id)
    {
        if ($d = $this->denyWrite($r)) return $d;
        try { $this->repo->deleteType($id, $this->name($r)); } catch (\RuntimeException $e) { return $this->error($e->getMessage(), 422); }
        return $this->success(['id' => $id], 'Đã xóa loại phụ cấp');
    }
}
