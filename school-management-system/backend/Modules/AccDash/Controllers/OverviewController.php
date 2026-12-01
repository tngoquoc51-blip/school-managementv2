<?php

namespace Modules\AccDash\Controllers;

use Illuminate\Http\Request;
use Modules\AccDash\Support\AccRepo;

class OverviewController extends BaseController
{
    public function profile(Request $r)
    {
        $m = $this->me($r);
        return $this->success(['user' => ['id' => $m['id'], 'full_name' => $m['full_name'], 'role' => $m['role']], 'can_write' => (bool) $m['can_admin']]);
    }

    public function lookups(Request $r)
    {
        $year = $this->year($r);
        return $this->success([
            'years' => array_map(fn ($y) => ['id' => (int) $y['id'], 'label' => $y['label'], 'is_current' => (bool) $y['is_current']], $this->repo->years()),
            'default_year' => $year,
            'classes' => $this->repo->rows('SELECT c.id, c.name, c.grade FROM sm_classes c WHERE c.school_year_id = ? ORDER BY c.grade, c.name', [$year]),
            'periods' => $this->repo->rows('SELECT id, code, name, term, status FROM sm_fee_periods WHERE school_year_id = ? ORDER BY open_date', [$year]),
            'methods' => AccRepo::METHODS, 'terms' => AccRepo::TERMS, 'categories' => AccRepo::CATS,
            'settings' => $this->repo->settings(), 'today' => AccRepo::today(),
        ]);
    }

    public function overview(Request $r)
    {
        return $this->success($this->repo->overview($this->year($r)));
    }

    public function classes(Request $r)
    {
        $year = $this->year($r);
        return $this->success(['items' => $this->repo->classStats($year, ['term' => $r->query('term')]), 'by_grade' => $this->repo->byGrade($year, ['term' => $r->query('term')])]);
    }

    public function logs(Request $r)
    {
        return $this->success($this->repo->logs(100));
    }

    public function settings(Request $r)
    {
        return $this->success($this->repo->settings());
    }

    public function saveSettings(Request $r)
    {
        if ($d = $this->denyWrite($r)) return $d;
        $in = (array) $r->input('values', []);
        $rate = $in['target_rate'] ?? null; $days = $in['alert_due_days'] ?? null; $tpl = $in['remind_template'] ?? null;
        if ($rate !== null && (! is_numeric($rate) || $rate < 50 || $rate > 100)) return $this->error('Mục tiêu thu phải từ 50 đến 100%', 422);
        if ($days !== null && (! is_numeric($days) || $days < 1 || $days > 60)) return $this->error('Số ngày cảnh báo phải từ 1 đến 60', 422);
        if ($tpl !== null && (mb_strlen((string) $tpl) < 10 || mb_strlen((string) $tpl) > 500)) return $this->error('Mẫu nhắc nợ dài 10–500 ký tự', 422);
        foreach (['target_rate' => $rate, 'alert_due_days' => $days, 'remind_template' => $tpl] as $k => $v) {
            if ($v !== null) \Illuminate\Support\Facades\DB::insert('INSERT INTO sm_acc_settings (k, v) VALUES (?, ?) ON DUPLICATE KEY UPDATE v = VALUES(v)', [$k, (string) $v]);
        }
        $this->repo->log($this->name($r), 'settings', 'Cập nhật cài đặt Kế toán');
        return $this->success($this->repo->settings(), 'Đã lưu cài đặt');
    }
}
