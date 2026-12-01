<?php

use Illuminate\Support\Facades\Route;
use Modules\AcademicTimetable\Controllers\TimetableController;

/*
 * THỜI KHÓA BIỂU (Giáo vụ) – /api/gv/ttm/...
 * Dòng cần dán vào backend/routes/api.php (trước dòng Route::any('{aliasPath}', ...)):
 *
 *     Route::prefix('gv/ttm')->middleware(StaffToken::class)->group(base_path('Modules/AcademicTimetable/Routes/api.php'));
 */
Route::controller(TimetableController::class)->group(function () {
    Route::get('meta', 'meta');
    Route::get('view', 'view');
    Route::get('school', 'school');
    Route::get('all', 'all');
    Route::get('options', 'options');
    Route::put('cell', 'setCell')->middleware('throttle:240,1');
    Route::post('move', 'move')->middleware('throttle:240,1');
    Route::get('free', 'free');
    Route::get('check', 'check');
    Route::post('autofill', 'autofill')->middleware('throttle:60,1');
    Route::get('requests', 'requests');
    Route::post('requests/{id}/review', 'review')->whereNumber('id')->middleware('throttle:60,1');
    Route::get('audit', 'audit');
    Route::post('publish', 'publish')->middleware('throttle:20,1');
    Route::get('settings', 'settings');
    Route::put('settings', 'saveSettings');
});
