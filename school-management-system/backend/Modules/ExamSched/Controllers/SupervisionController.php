<?php

namespace Modules\ExamSched\Controllers;

use Illuminate\Http\Request;

class SupervisionController extends BaseController
{
    public function grid(int $id, int $sid)
    {
        return $this->run(fn () => $this->repo->supervisionGrid($id, $sid));
    }

    public function load(int $id)
    {
        return $this->run(fn () => $this->repo->teacherLoad($id));
    }

    public function duty(int $id, int $tid)
    {
        return $this->run(fn () => $this->repo->teacherDuty($id, $tid));
    }

    public function assign(Request $r, int $id)
    {
        if ($e = $this->check($r->all(), ['schedule_id' => 'required|integer', 'room_id' => 'required|integer', 'teacher_id' => 'required|integer'])) return $e;
        return $this->run(fn () => ['id' => $this->repo->assignSupervisor($id, (int) $r->input('schedule_id'), (int) $r->input('room_id'), (int) $r->input('teacher_id'), $this->name($r))], 'Đã phân công giám thị', 201);
    }

    public function remove(Request $r, int $id, int $xid)
    {
        return $this->run(function () use ($r, $id, $xid) { $this->repo->removeSupervisor($id, $xid, $this->name($r)); return ['id' => $xid]; }, 'Đã gỡ phân công');
    }

    public function auto(Request $r, int $id)
    {
        return $this->run(fn () => $this->repo->autoSupervise($id, $r->all(), $this->name($r)), 'Đã phân công giám thị tự động');
    }
}
