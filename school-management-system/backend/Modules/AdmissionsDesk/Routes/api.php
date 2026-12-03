<?php

use Illuminate\Support\Facades\Route;
use Modules\AdmissionsDesk\Controllers\AdmissionController;
use Modules\AdmissionsDesk\Controllers\AdmissionWorkController;
use Modules\AdmissionsDesk\Controllers\OverviewController;
use Modules\AdmissionsDesk\Controllers\SyncController;
use Modules\AdmissionsDesk\Middleware\AdmissionsStaffAuth;

/*
|--------------------------------------------------------------------------
| API Giáo vụ - Hồ sơ tuyển sinh.  Địa chỉ: /api/v1/admissionsdesk/...
|--------------------------------------------------------------------------
*/
$read  = AdmissionsStaffAuth::class . ':read';
$write = AdmissionsStaffAuth::class . ':write';

Route::middleware($read)->group(function () {
    Route::get('meta', [OverviewController::class, 'meta']);
    Route::get('overview', [OverviewController::class, 'overview']);
    Route::get('tasks', [OverviewController::class, 'tasks']);
    Route::get('templates', [AdmissionWorkController::class, 'templates']);
    Route::get('sync/preview', [SyncController::class, 'preview']);
    Route::get('admissions', [AdmissionController::class, 'index']);
    Route::get('admissions/export', [AdmissionController::class, 'export']);
    Route::get('admissions/{id}', [AdmissionController::class, 'show'])->whereNumber('id');
});

Route::middleware($write)->group(function () {
    Route::post('sync', [SyncController::class, 'run']);
    Route::post('admissions', [AdmissionController::class, 'store']);
    Route::post('admissions/bulk', [AdmissionController::class, 'bulk']);
    Route::put('admissions/{id}', [AdmissionController::class, 'update'])->whereNumber('id');
    Route::delete('admissions/{id}', [AdmissionController::class, 'destroy'])->whereNumber('id');
    Route::post('admissions/{id}/status', [AdmissionController::class, 'status'])->whereNumber('id');
    Route::put('admissions/{id}/meta', [AdmissionWorkController::class, 'meta'])->whereNumber('id');
    Route::post('admissions/{id}/events', [AdmissionWorkController::class, 'addEvent'])->whereNumber('id');
    Route::post('admissions/{id}/tasks', [AdmissionWorkController::class, 'addTask'])->whereNumber('id');
    Route::put('admissions/{id}/docs', [AdmissionWorkController::class, 'doc'])->whereNumber('id');
    Route::post('admissions/{id}/enroll', [AdmissionWorkController::class, 'enroll'])->whereNumber('id');

    Route::post('tasks/{id}/done', [AdmissionWorkController::class, 'doneTask'])->whereNumber('id');
    Route::post('tasks/{id}/reopen', [AdmissionWorkController::class, 'reopenTask'])->whereNumber('id');
    Route::delete('tasks/{id}', [AdmissionWorkController::class, 'deleteTask'])->whereNumber('id');

    Route::post('templates', [AdmissionWorkController::class, 'saveTemplate']);
    Route::put('templates/{id}', [AdmissionWorkController::class, 'updateTemplate'])->whereNumber('id');
    Route::delete('templates/{id}', [AdmissionWorkController::class, 'deleteTemplate'])->whereNumber('id');
});
