<?php

namespace Modules\Payroll\Controllers;

use Illuminate\Http\Request;

class PeriodController extends BaseController
{
    public function index()
    {
        return $this->success($this->repo->periods());
    }

    public function store(Request $r)
    {
        if ($d = $this->denyWrite($r)) return $d;
        if ($e = $this->check($r->all(), ['month' => ['required', 'regex:/^\d{4}-(0[1-9]|1[0-2])$/']], ['month' => 'Tháng'])) return $e;
        try { $id = $this->repo->createPeriod($r->input('month'), $this->name($r)); } catch (\RuntimeException $e) { return $this->error($e->getMessage(), 422); }
        return $this->success(['id' => $id], 'Đã tạo bảng lương', 201);
    }

    public function destroy(Request $r, int $id)
    {
        if ($d = $this->denyWrite($r)) return $d;
        try { $this->repo->deletePeriod($id, $this->name($r)); } catch (\RuntimeException $e) { return $this->error($e->getMessage(), 422); }
        return $this->success(['id' => $id], 'Đã xóa bảng lương');
    }

    public function calculate(Request $r, int $id)
    {
        if ($d = $this->denyWrite($r)) return $d;
        try { $res = $this->repo->calculate($id, $this->name($r)); } catch (\RuntimeException $e) { return $this->error($e->getMessage(), 422); }
        return $this->success($res, 'Đã tính lương cho ' . $res['headcount'] . ' giáo viên');
    }

    public function approve(Request $r, int $id)
    {
        if ($d = $this->denyApprove($r)) return $d;
        try { $this->repo->approve($id, $this->name($r)); } catch (\RuntimeException $e) { return $this->error($e->getMessage(), 422); }
        return $this->success(['id' => $id], 'Đã duyệt bảng lương');
    }

    public function reopen(Request $r, int $id)
    {
        if ($d = $this->denyApprove($r)) return $d;
        if ($e = $this->check($r->all(), ['reason' => 'required|min:5|max:200'], ['reason' => 'Lý do'])) return $e;
        try { $this->repo->reopen($id, trim($r->input('reason')), $this->name($r)); } catch (\RuntimeException $e) { return $this->error($e->getMessage(), 422); }
        return $this->success(['id' => $id], 'Đã mở lại bảng lương để điều chỉnh');
    }

    public function payAll(Request $r, int $id)
    {
        if ($d = $this->denyWrite($r)) return $d;
        if ($e = $this->check($r->all(), ['method' => 'required|in:bank_transfer,cash', 'reference' => 'nullable|max:60'], ['method' => 'Hình thức chi'])) return $e;
        try { $n = $this->repo->payAll($id, $r->input('method'), trim((string) $r->input('reference', '')), $this->name($r)); } catch (\RuntimeException $e) { return $this->error($e->getMessage(), 422); }
        return $this->success(['paid' => $n], "Đã ghi nhận chi lương $n phiếu");
    }

    public function slips(Request $r, int $id)
    {
        if (! $this->repo->period($id)) return $this->error('Không tìm thấy bảng lương', 404);
        [$page, $per] = $this->page($r);
        return $this->success($this->repo->slips($id, ['q' => trim((string) $r->query('q', '')), 'subject_id' => $r->query('subject_id'), 'status' => (string) $r->query('status', '')], $page, $per));
    }

    public function slip(int $id)
    {
        $s = $this->repo->slip($id);
        return $s ? $this->success($s) : $this->error('Không tìm thấy phiếu lương', 404);
    }

    public function paySlip(Request $r, int $id)
    {
        if ($d = $this->denyWrite($r)) return $d;
        if ($e = $this->check($r->all(), ['method' => 'required|in:bank_transfer,cash', 'reference' => 'nullable|max:60'], ['method' => 'Hình thức chi'])) return $e;
        try { $this->repo->paySlip($id, $r->input('method'), trim((string) $r->input('reference', '')), $this->name($r)); } catch (\RuntimeException $e) { return $this->error($e->getMessage(), 422); }
        return $this->success(['id' => $id], 'Đã ghi nhận chi lương');
    }

    public function export(int $id)
    {
        try { [$body, $name] = $this->repo->exportSlips($id); } catch (\RuntimeException $e) { return $this->error($e->getMessage(), 404); }
        return $this->csv($name, $body);
    }
}
