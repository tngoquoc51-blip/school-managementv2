<?php

use Illuminate\Support\Facades\Route;
use Modules\TeacherReport\Controllers\{DocumentController, TeacherReportController};
use Modules\TeacherReport\Middleware\TeacherAccess;

// URL: /api/v1/teacher-report/...  (auth:sanctum do ModuleLoader / routes/api.php của bạn)
Route::middleware(TeacherAccess::class)->group(function () {
    Route::get('meta', [TeacherReportController::class, 'meta']);
    Route::get('overview', [TeacherReportController::class, 'overview']);
    Route::get('results', [TeacherReportController::class, 'results']);
    Route::get('results/{csId}', [TeacherReportController::class, 'resultDetail']);
    Route::get('attendance', [TeacherReportController::class, 'attendance']);
    Route::get('homework', [TeacherReportController::class, 'homework']);
    Route::get('plans', [TeacherReportController::class, 'plans']);
    Route::get('export/{type}', [TeacherReportController::class, 'export']);

    Route::get('documents', [DocumentController::class, 'index']);
    Route::get('documents/prefill', [DocumentController::class, 'prefill']);
    Route::post('documents', [DocumentController::class, 'store']);
    Route::get('documents/{id}', [DocumentController::class, 'show']);
    Route::put('documents/{id}', [DocumentController::class, 'update']);
    Route::delete('documents/{id}', [DocumentController::class, 'destroy']);
    Route::post('documents/{id}/submit', [DocumentController::class, 'submit']);
    Route::post('documents/{id}/review', [DocumentController::class, 'review']);
});
