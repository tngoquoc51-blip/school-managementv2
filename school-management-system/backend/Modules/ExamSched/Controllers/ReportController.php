<?php

namespace Modules\ExamSched\Controllers;

use Illuminate\Http\Request;

class ReportController extends BaseController
{
    public function printData(Request $r, int $id)
    {
        return $this->run(fn () => $this->repo->printData($id, (string) $r->query('type', 'schedule'), $r->only(['grade', 'class_id', 'room_id', 'student_id', 'teacher_id'])));
    }

    public function export(Request $r, int $id)
    {
        try {
            [$name, $body] = $this->repo->export($id, (string) $r->query('type', 'schedule'));
        } catch (\RuntimeException $e) {
            return $this->error($e->getMessage(), 422);
        }
        return $this->csv($name, $body);
    }
}
