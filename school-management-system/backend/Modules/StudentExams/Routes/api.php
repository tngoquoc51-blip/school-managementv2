<?php

use Illuminate\Support\Facades\Route;
use Modules\StudentExams\Controllers\StudentExamController;
use Modules\StudentExams\Middleware\StudentAuth;

/*
 | Lịch thi (Cổng Học sinh) — /api/v1/studentexams/...
 | ModuleLoaderServiceProvider tự nạp file này với prefix api/v1/studentexams và middleware api.
 | Chỉ học sinh đã đăng nhập; mọi dữ liệu lọc theo chính học sinh đó.
 */
Route::middleware(StudentAuth::class)->group(function () {
    Route::get('me', [StudentExamController::class, 'me']);
    Route::get('overview', [StudentExamController::class, 'overview']);
    Route::get('periods/{id}', [StudentExamController::class, 'period'])->whereNumber('id');
    Route::get('periods/{id}/ticket', [StudentExamController::class, 'ticket'])->whereNumber('id');
    Route::post('periods/{id}/tasks', [StudentExamController::class, 'addTask'])->whereNumber('id');
    Route::put('items/{id}/pref', [StudentExamController::class, 'pref'])->whereNumber('id');
    Route::put('tasks/{tid}', [StudentExamController::class, 'setTask'])->whereNumber('tid');
    Route::delete('tasks/{tid}', [StudentExamController::class, 'deleteTask'])->whereNumber('tid');
});
