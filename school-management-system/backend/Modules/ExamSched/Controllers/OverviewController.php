<?php

namespace Modules\ExamSched\Controllers;

use Illuminate\Http\Request;

class OverviewController extends BaseController
{
    public function profile(Request $r)
    {
        return $this->success($this->me($r));
    }

    public function lookups()
    {
        return $this->success($this->repo->lookups());
    }

    public function overview(Request $r)
    {
        return $this->success($this->repo->overview($this->repo->yearId($r->query('year_id'))));
    }

    public function logs(Request $r)
    {
        return $this->success($this->repo->logs($r->query('period_id') ? (int) $r->query('period_id') : null, (int) $r->query('limit', 80)));
    }
}
