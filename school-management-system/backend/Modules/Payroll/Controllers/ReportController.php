<?php

namespace Modules\Payroll\Controllers;

use Illuminate\Http\Request;

class ReportController extends BaseController
{
    public function report(Request $r)
    {
        return $this->success($this->repo->report($this->month($r)));
    }

    public function export(Request $r)
    {
        [$body, $name] = $this->repo->exportReport($this->month($r));
        return $this->csv($name, $body);
    }
}
