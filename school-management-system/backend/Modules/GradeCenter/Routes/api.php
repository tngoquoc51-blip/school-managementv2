<?php

use Illuminate\Support\Facades\Route;
use Modules\GradeCenter\Controllers\ControlController;
use Modules\GradeCenter\Controllers\GradeController;
use Modules\GradeCenter\Middleware\GradeAccess;

// Prefix do routes/api.php chính gắn: v1/academic/grade-center
Route::middleware(GradeAccess::class)->group(function () {
    // --- Dữ liệu điểm ---
    Route::get('meta', [GradeController::class, 'meta']);
    Route::get('overview', [GradeController::class, 'overview']);
    Route::get('book', [GradeController::class, 'book']);
    Route::get('sheet', [GradeController::class, 'sheet']);
    Route::put('sheet', [GradeController::class, 'saveSheet']);
    Route::post('recompute', [GradeController::class, 'recompute']);
    Route::get('students', [GradeController::class, 'students']);
    Route::get('student/{id}', [GradeController::class, 'student']);
    Route::get('ranking', [GradeController::class, 'ranking']);
    Route::get('export', [GradeController::class, 'export']);

    // --- Điều hành ---
    Route::get('progress', [ControlController::class, 'progress']);
    Route::post('remind', [ControlController::class, 'remind']);
    Route::get('reminders', [ControlController::class, 'reminders']);
    Route::get('windows', [ControlController::class, 'windows']);
    Route::post('windows/open', [ControlController::class, 'openWindow']);
    Route::post('windows/close', [ControlController::class, 'closeWindow']);
    Route::post('windows/exception', [ControlController::class, 'addException']);
    Route::delete('windows/exception/{id}', [ControlController::class, 'delException']);
    Route::get('quality', [ControlController::class, 'quality']);
    Route::post('quality/fix', [ControlController::class, 'fix']);
    Route::get('history', [ControlController::class, 'history']);
    Route::get('requests', [ControlController::class, 'requests']);
    Route::post('requests', [ControlController::class, 'createRequest']);
    Route::post('requests/{id}/decide', [ControlController::class, 'decideRequest']);
    Route::get('settings', [ControlController::class, 'settings']);
    Route::put('settings', [ControlController::class, 'saveSettings']);
});
