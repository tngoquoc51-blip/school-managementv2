<?php

use Illuminate\Support\Facades\Route;
use Modules\ExamSched\Controllers\OverviewController;
use Modules\ExamSched\Controllers\PeriodController;
use Modules\ExamSched\Controllers\ReportController;
use Modules\ExamSched\Controllers\RoomController;
use Modules\ExamSched\Controllers\SupervisionController;
use Modules\ExamSched\Middleware\ExamAccess;

/*
 | Lịch thi (Giáo vụ) — /api/v1/examsched/...  (ModuleLoaderServiceProvider tự nạp với prefix api/v1/examsched)
 | Đọc + ghi: giáo vụ, hiệu trưởng, phó hiệu trưởng, quản trị.
 */
Route::middleware(ExamAccess::class)->group(function () {
    Route::get('me', [OverviewController::class, 'profile']);
    Route::get('lookups', [OverviewController::class, 'lookups']);
    Route::get('overview', [OverviewController::class, 'overview']);
    Route::get('logs', [OverviewController::class, 'logs']);

    Route::get('rooms', [RoomController::class, 'rooms']);
    Route::post('rooms', [RoomController::class, 'store']);
    Route::put('rooms/{id}', [RoomController::class, 'update'])->whereNumber('id');
    Route::delete('rooms/{id}', [RoomController::class, 'destroy'])->whereNumber('id');

    Route::get('periods', [PeriodController::class, 'index']);
    Route::post('periods', [PeriodController::class, 'store']);
    Route::get('periods/{id}', [PeriodController::class, 'show'])->whereNumber('id');
    Route::put('periods/{id}', [PeriodController::class, 'update'])->whereNumber('id');
    Route::delete('periods/{id}', [PeriodController::class, 'destroy'])->whereNumber('id');
    Route::post('periods/{id}/clone', [PeriodController::class, 'clone'])->whereNumber('id');
    Route::post('periods/{id}/status', [PeriodController::class, 'status'])->whereNumber('id');
    Route::post('periods/{id}/notify', [PeriodController::class, 'notify'])->whereNumber('id');
    Route::post('periods/{id}/shift', [PeriodController::class, 'shift'])->whereNumber('id');

    Route::get('periods/{id}/schedules', [PeriodController::class, 'schedules'])->whereNumber('id');
    Route::post('periods/{id}/schedules', [PeriodController::class, 'scheduleStore'])->whereNumber('id');
    Route::post('periods/{id}/schedules/auto', [PeriodController::class, 'auto'])->whereNumber('id');
    Route::put('periods/{id}/schedules/{sid}', [PeriodController::class, 'scheduleUpdate'])->whereNumber(['id', 'sid']);
    Route::delete('periods/{id}/schedules/{sid}', [PeriodController::class, 'scheduleDestroy'])->whereNumber(['id', 'sid']);

    Route::get('periods/{id}/rooms', [RoomController::class, 'board'])->whereNumber('id');
    Route::get('periods/{id}/candidates', [RoomController::class, 'candidates'])->whereNumber('id');
    Route::post('periods/{id}/allocate', [RoomController::class, 'allocate'])->whereNumber('id');
    Route::post('periods/{id}/allocate/clear', [RoomController::class, 'clear'])->whereNumber('id');
    Route::put('periods/{id}/candidates/{cid}/room', [RoomController::class, 'move'])->whereNumber(['id', 'cid']);

    Route::get('periods/{id}/supervision/load', [SupervisionController::class, 'load'])->whereNumber('id');
    Route::get('periods/{id}/supervision/teacher/{tid}', [SupervisionController::class, 'duty'])->whereNumber(['id', 'tid']);
    Route::get('periods/{id}/supervision/{sid}', [SupervisionController::class, 'grid'])->whereNumber(['id', 'sid']);
    Route::post('periods/{id}/supervision', [SupervisionController::class, 'assign'])->whereNumber('id');
    Route::post('periods/{id}/supervision/auto', [SupervisionController::class, 'auto'])->whereNumber('id');
    Route::delete('periods/{id}/supervision/{xid}', [SupervisionController::class, 'remove'])->whereNumber(['id', 'xid']);

    Route::get('periods/{id}/print', [ReportController::class, 'printData'])->whereNumber('id');
    Route::get('periods/{id}/export', [ReportController::class, 'export'])->whereNumber('id');
});
