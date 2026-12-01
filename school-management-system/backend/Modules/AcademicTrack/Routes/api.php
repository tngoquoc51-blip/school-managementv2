<?php

use Illuminate\Support\Facades\Route;
use Modules\AcademicTrack\Controllers\StudentController;
use Modules\AcademicTrack\Controllers\TrackController;
use Modules\AcademicTrack\Middleware\TrackAccess as Access;

// Nạp từ routes/api.php với prefix: gv/academic-track   (token nhân sự hoặc Sanctum, kiểm tra trong TrackAccess)
Route::group([], function () {
    Route::middleware(Access::class . ':view')->group(function () {
        Route::get('meta', [TrackController::class, 'meta']);
        Route::get('overview', [TrackController::class, 'overview']);
        Route::get('gradebook', [TrackController::class, 'gradebook']);
        Route::get('subjects', [TrackController::class, 'subjects']);
        Route::get('alerts', [TrackController::class, 'alerts']);
        Route::get('integrity', [TrackController::class, 'integrity']);
        Route::get('export', [TrackController::class, 'export']);
        Route::get('logs', [TrackController::class, 'logs']);

        Route::get('students/{id}', [StudentController::class, 'profile'])->whereNumber('id');
        Route::put('students/{id}/goal', [StudentController::class, 'saveGoal'])->whereNumber('id');
        Route::post('students/{id}/notes', [StudentController::class, 'addNote'])->whereNumber('id');
        Route::post('students/{id}/plans', [StudentController::class, 'addPlan'])->whereNumber('id');
        Route::post('students/{id}/award', [StudentController::class, 'proposeAward'])->whereNumber('id');
        Route::delete('notes/{id}', [StudentController::class, 'deleteNote'])->whereNumber('id');

        Route::get('plans', [StudentController::class, 'plans']);
        Route::put('plans/{id}', [StudentController::class, 'updatePlan'])->whereNumber('id');
        Route::delete('plans/{id}', [StudentController::class, 'deletePlan'])->whereNumber('id');
    });
});
