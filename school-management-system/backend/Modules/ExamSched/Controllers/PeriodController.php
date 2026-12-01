<?php

namespace Modules\ExamSched\Controllers;

use Illuminate\Http\Request;

class PeriodController extends BaseController
{
    public function index(Request $r)
    {
        return $this->success($this->repo->periods($this->repo->yearId($r->query('year_id'))));
    }

    public function show(int $id)
    {
        return $this->run(fn () => ['period' => $this->repo->period($id), 'conflicts' => $this->repo->conflicts($id)]);
    }

    public function store(Request $r)
    {
        return $this->run(fn () => ['id' => $this->repo->savePeriod(null, $r->all(), $this->name($r))], 'Đã tạo kỳ thi', 201);
    }

    public function update(Request $r, int $id)
    {
        return $this->run(fn () => ['id' => $this->repo->savePeriod($id, $r->all(), $this->name($r))], 'Đã lưu kỳ thi');
    }

    public function destroy(Request $r, int $id)
    {
        return $this->run(function () use ($r, $id) { $this->repo->deletePeriod($id, $this->name($r)); return ['id' => $id]; }, 'Đã xóa kỳ thi');
    }

    public function clone(Request $r, int $id)
    {
        return $this->run(fn () => ['id' => $this->repo->clonePeriod($id, $r->all(), $this->name($r))], 'Đã nhân bản kỳ thi', 201);
    }

    public function status(Request $r, int $id)
    {
        if ($e = $this->check($r->all(), ['status' => 'required|in:draft,published,closed'], ['status' => 'Trạng thái'])) return $e;
        return $this->run(fn () => $this->repo->setStatus($id, (string) $r->input('status'), (bool) $r->input('notify', true), $this->me($r)), 'Đã cập nhật trạng thái kỳ thi');
    }

    public function notify(Request $r, int $id)
    {
        return $this->run(function () use ($r, $id) { $this->repo->notifyPeriod($id, $this->me($r), $r->input('message')); return ['id' => $id]; }, 'Đã gửi thông báo');
    }

    public function shift(Request $r, int $id)
    {
        if ($e = $this->check($r->all(), ['days' => 'required|integer'], ['days' => 'Số ngày'])) return $e;
        return $this->run(function () use ($r, $id) { $this->repo->shiftPeriod($id, (int) $r->input('days'), $this->name($r)); return ['id' => $id]; }, 'Đã dời lịch thi');
    }

    // ----- buổi thi
    public function schedules(Request $r, int $id)
    {
        return $this->run(fn () => $this->repo->schedules($id, $r->query('grade') ? (int) $r->query('grade') : null));
    }

    public function scheduleStore(Request $r, int $id)
    {
        return $this->run(fn () => ['id' => $this->repo->saveSchedule($id, null, $r->all(), $this->name($r))], 'Đã thêm buổi thi', 201);
    }

    public function scheduleUpdate(Request $r, int $id, int $sid)
    {
        return $this->run(fn () => ['id' => $this->repo->saveSchedule($id, $sid, $r->all(), $this->name($r))], 'Đã lưu buổi thi');
    }

    public function scheduleDestroy(Request $r, int $id, int $sid)
    {
        return $this->run(function () use ($r, $id, $sid) { $this->repo->deleteSchedule($id, $sid, $this->name($r)); return ['id' => $sid]; }, 'Đã xóa buổi thi');
    }

    public function auto(Request $r, int $id)
    {
        return $this->run(fn () => $this->repo->autoSchedule($id, $r->all(), $this->name($r)), 'Đã xếp lịch thi');
    }
}
