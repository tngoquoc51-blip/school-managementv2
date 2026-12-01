<?php

namespace Modules\ExamSched\Controllers;

use Illuminate\Http\Request;

class RoomController extends BaseController
{
    public function rooms(Request $r)
    {
        return $this->success($this->repo->rooms($r->query('period_id') ? (int) $r->query('period_id') : null));
    }

    public function store(Request $r)
    {
        return $this->run(fn () => ['id' => $this->repo->saveRoom(null, $r->all(), $this->name($r))], 'Đã thêm phòng thi', 201);
    }

    public function update(Request $r, int $id)
    {
        return $this->run(fn () => ['id' => $this->repo->saveRoom($id, $r->all(), $this->name($r))], 'Đã lưu phòng thi');
    }

    public function destroy(Request $r, int $id)
    {
        return $this->run(function () use ($r, $id) { $this->repo->deleteRoom($id, $this->name($r)); return ['id' => $id]; }, 'Đã xóa phòng thi');
    }

    public function board(int $id)
    {
        return $this->run(fn () => ['rooms' => $this->repo->roomBoard($id), 'classes' => $this->repo->classesOf($id)]);
    }

    public function candidates(Request $r, int $id)
    {
        return $this->run(fn () => $this->repo->candidates($id, $r->only(['grade', 'class_id', 'room_id', 'q']), (int) $r->query('page', 1), (int) $r->query('per_page', 30)));
    }

    public function allocate(Request $r, int $id)
    {
        return $this->run(fn () => $this->repo->allocate($id, $r->all(), $this->name($r)), 'Đã xếp phòng thi');
    }

    public function clear(Request $r, int $id)
    {
        return $this->run(function () use ($r, $id) { $this->repo->clearAllocation($id, (array) $r->input('grades', []), $this->name($r)); return ['id' => $id]; }, 'Đã xóa danh sách thí sinh');
    }

    public function move(Request $r, int $id, int $cid)
    {
        if ($e = $this->check($r->all(), ['room_id' => 'required|integer'], ['room_id' => 'Phòng thi'])) return $e;
        return $this->run(function () use ($r, $id, $cid) { $this->repo->moveCandidate($id, $cid, (int) $r->input('room_id'), $this->name($r)); return ['id' => $cid]; }, 'Đã chuyển phòng cho thí sinh');
    }
}
