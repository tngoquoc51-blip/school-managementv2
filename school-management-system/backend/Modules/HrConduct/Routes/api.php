<?php

use Illuminate\Support\Facades\Route;
use Modules\HrConduct\Controllers\{ConductController, SupportController};
use Modules\HrConduct\Middleware\HomeroomAccess;

// URL: /api/v1/homeroom/conduct/...  — HomeroomAccess tự xác thực (token giáo viên hoặc Sanctum), KHÔNG cần thêm middleware auth khác
Route::middleware(HomeroomAccess::class)->group(function () {
    Route::get('meta', [ConductController::class, 'meta']);
    Route::get('overview', [ConductController::class, 'overview']);
    Route::get('roster', [ConductController::class, 'roster']);
    Route::put('reviews/{studentId}', [ConductController::class, 'saveReview'])->whereNumber('studentId');
    Route::post('reviews/bulk', [ConductController::class, 'bulk']);
    Route::get('student/{studentId}', [ConductController::class, 'student'])->whereNumber('studentId');
    Route::get('export', [ConductController::class, 'export']);

    Route::post('submit', [ConductController::class, 'submit']);
    Route::post('review', [ConductController::class, 'review']);
    Route::get('board', [ConductController::class, 'board']);
    Route::get('logs', [ConductController::class, 'logs']);
    Route::put('settings', [ConductController::class, 'saveSettings']);

    Route::get('notes', [SupportController::class, 'notes']);
    Route::post('notes', [SupportController::class, 'addNote']);
    Route::delete('notes/{id}', [SupportController::class, 'deleteNote'])->whereNumber('id');
    Route::get('awards', [SupportController::class, 'awards']);
    Route::post('awards', [SupportController::class, 'proposeAward']);
    Route::get('templates', [SupportController::class, 'templates']);
    Route::post('templates', [SupportController::class, 'saveTemplate']);
    Route::put('templates/{id}', [SupportController::class, 'saveTemplate'])->whereNumber('id');
    Route::delete('templates/{id}', [SupportController::class, 'deleteTemplate'])->whereNumber('id');
});
