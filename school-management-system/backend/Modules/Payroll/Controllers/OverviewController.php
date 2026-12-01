<?php

namespace Modules\Payroll\Controllers;

use Illuminate\Http\Request;

class OverviewController extends BaseController
{
    public function profile(Request $r)
    {
        $m = $this->me($r);
        return $this->success(['user' => ['id' => $m['id'], 'full_name' => $m['full_name'], 'role' => $m['role']], 'can_write' => (bool) $m['can_admin'], 'can_approve' => (bool) ($m['can_approve'] ?? false)]);
    }

    public function lookups(Request $r)
    {
        $months = [];
        for ($i = -1; $i <= 13; $i++) { $ym = (new \DateTime('first day of this month'))->modify(sprintf('%+d month', -$i))->format('Y-m'); $months[] = ['value' => $ym, 'label' => $this->repo->monthLabel($ym)]; }
        return $this->success([
            'years' => array_map(fn ($y) => ['id' => (int) $y['id'], 'label' => $y['label'], 'is_current' => (bool) $y['is_current']], $this->repo->years()),
            'default_year' => $this->year($r), 'months' => $months, 'default_month' => $this->month($r),
            'subjects' => array_map(fn ($s) => ['id' => (int) $s['id'], 'name' => $s['name']], $this->repo->rows('SELECT id, name FROM sm_subjects ORDER BY sort_order, name')),
            'allowance_types' => $this->repo->allowanceTypes(), 'methods' => \Modules\Payroll\Support\PayRepo::METHODS, 'kinds' => \Modules\Payroll\Support\PayRepo::KINDS,
            'teachers' => array_map(fn ($t) => ['id' => (int) $t['id'], 'code' => $t['code'], 'full_name' => $t['full_name']], $this->repo->rows('SELECT id, code, full_name FROM sm_teachers ORDER BY full_name')),
        ]);
    }

    public function overview(Request $r)
    {
        return $this->success($this->repo->overview($this->month($r)));
    }

    public function logs()
    {
        return $this->success($this->repo->logs());
    }

    public function settings()
    {
        return $this->success($this->repo->settings());
    }

    public function saveSettings(Request $r)
    {
        if ($d = $this->denyWrite($r)) return $d;
        $in = $r->input('values');
        if (! is_array($in) || ! $in) return $this->error('Không có giá trị nào để lưu', 422);
        if ($this->repo->val('SELECT COUNT(*) FROM sm_pay_periods WHERE status IN (\'approved\',\'paid\')') > 0 && ! ($this->me($r)['can_approve'] ?? false)) return $this->error('Đã có bảng lương được duyệt. Chỉ Hiệu trưởng hoặc Quản trị mới được đổi cấu hình lương.', 403);
        try { return $this->success($this->repo->saveSettings($in, $this->name($r)), 'Đã lưu cấu hình lương'); } catch (\RuntimeException $e) { return $this->error($e->getMessage(), 422); }
    }
}
