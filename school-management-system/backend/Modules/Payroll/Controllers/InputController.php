<?php

namespace Modules\Payroll\Controllers;

use Illuminate\Http\Request;

class InputController extends BaseController
{
    public function adjustments(Request $r)
    {
        return $this->success($this->repo->adjustments($this->month($r)));
    }

    public function storeAdjustment(Request $r)
    {
        if ($d = $this->denyWrite($r)) return $d;
        $in = $r->all();
        if ($e = $this->check($in, ['month' => ['required', 'regex:/^\d{4}-(0[1-9]|1[0-2])$/'], 'teacher_id' => 'required|integer', 'kind' => 'required|in:bonus,deduct', 'name' => 'required|min:3|max:120', 'amount' => 'required|integer|min:1|max:500000000', 'note' => 'nullable|max:250'],
            ['month' => 'Tháng', 'teacher_id' => 'Giáo viên', 'kind' => 'Loại', 'name' => 'Nội dung', 'amount' => 'Số tiền'])) return $e;
        try { $id = $this->repo->addAdjustment($in, $this->name($r)); } catch (\RuntimeException $e) { return $this->error($e->getMessage(), 422); }
        return $this->success(['id' => $id], 'Đã ghi nhận khoản điều chỉnh. Hãy tính lại bảng lương để cập nhật.', 201);
    }

    public function destroyAdjustment(Request $r, int $id)
    {
        if ($d = $this->denyWrite($r)) return $d;
        try { $this->repo->deleteAdjustment($id, $this->name($r)); } catch (\RuntimeException $e) { return $this->error($e->getMessage(), 422); }
        return $this->success(['id' => $id], 'Đã xóa khoản điều chỉnh');
    }

    public function timekeeping(Request $r)
    {
        return $this->success($this->repo->timekeeping($this->month($r)));
    }

    public function saveTimekeeping(Request $r)
    {
        if ($d = $this->denyWrite($r)) return $d;
        if ($e = $this->check($r->all(), ['month' => ['required', 'regex:/^\d{4}-(0[1-9]|1[0-2])$/'], 'items' => 'required|array|min:1|max:200'], ['month' => 'Tháng', 'items' => 'Danh sách chấm công'])) return $e;
        try { $n = $this->repo->saveTimekeeping($r->input('month'), $r->input('items'), $this->name($r)); } catch (\RuntimeException $e) { return $this->error($e->getMessage(), 422); }
        return $this->success(['saved' => $n], 'Đã lưu chấm công. Hãy tính lại bảng lương để cập nhật.');
    }
}
