<?php

use Illuminate\Support\Facades\Route;
use Modules\Competition\Controllers\AwardController;
use Modules\Competition\Controllers\CriterionController;
use Modules\Competition\Controllers\EntryController;
use Modules\Competition\Controllers\OverviewController;
use Modules\Competition\Controllers\PeriodController;
use Modules\Logs\Middleware\BghAccess;

// Tiền tố tự động: /api/v1/competition  (ModuleLoaderServiceProvider nạp file này — KHÔNG cần sửa routes/api.php)
// Chỉ Ban Giám hiệu / Quản trị (cùng cơ chế xác thực với Nhật ký hệ thống và Dự giờ & Đánh giá).
Route::middleware(BghAccess::class)->group(function () {
    Route::get('me', [OverviewController::class, 'profile']);
    Route::get('lookups', [OverviewController::class, 'lookups']);
    Route::get('overview', [OverviewController::class, 'overview']);
    Route::get('ranking', [OverviewController::class, 'ranking']);
    Route::get('classes/{id}', [OverviewController::class, 'classDetail'])->whereNumber('id');
    Route::get('report', [OverviewController::class, 'report']);
    Route::get('export', [OverviewController::class, 'export']);
    Route::get('logs', [OverviewController::class, 'logs']);
    Route::get('settings', [OverviewController::class, 'settings']);
    Route::put('settings', [OverviewController::class, 'updateSettings']);

    Route::get('periods', [PeriodController::class, 'index']);
    Route::post('periods', [PeriodController::class, 'store']);
    Route::put('periods/{id}', [PeriodController::class, 'update'])->whereNumber('id');
    Route::post('periods/{id}/open', [PeriodController::class, 'open'])->whereNumber('id');
    Route::post('periods/{id}/close', [PeriodController::class, 'close'])->whereNumber('id');
    Route::post('periods/{id}/reopen', [PeriodController::class, 'reopen'])->whereNumber('id');
    Route::post('periods/{id}/publish', [PeriodController::class, 'publish'])->whereNumber('id');
    Route::post('periods/{id}/unpublish', [PeriodController::class, 'unpublish'])->whereNumber('id');
    Route::post('periods/{id}/sync', [PeriodController::class, 'sync'])->whereNumber('id');
    Route::delete('periods/{id}', [PeriodController::class, 'destroy'])->whereNumber('id');

    Route::get('criteria', [CriterionController::class, 'index']);
    Route::post('criteria', [CriterionController::class, 'store']);
    Route::put('criteria/{id}', [CriterionController::class, 'update'])->whereNumber('id');
    Route::post('criteria/{id}/toggle', [CriterionController::class, 'toggle'])->whereNumber('id');
    Route::delete('criteria/{id}', [CriterionController::class, 'destroy'])->whereNumber('id');

    Route::get('entries', [EntryController::class, 'index']);
    Route::post('entries', [EntryController::class, 'store'])->middleware('throttle:120,1');
    Route::post('entries/bulk-approve', [EntryController::class, 'bulkApprove']);
    Route::put('entries/{id}', [EntryController::class, 'update'])->whereNumber('id');
    Route::post('entries/{id}/approve', [EntryController::class, 'approve'])->whereNumber('id');
    Route::post('entries/{id}/reject', [EntryController::class, 'reject'])->whereNumber('id');
    Route::delete('entries/{id}', [EntryController::class, 'destroy'])->whereNumber('id');

    Route::get('awards', [AwardController::class, 'index']);
    Route::post('awards', [AwardController::class, 'store']);
    Route::delete('awards/{id}', [AwardController::class, 'destroy'])->whereNumber('id');
});
