<?php

use Illuminate\Support\Facades\Route;
use Modules\HrContact\Controllers\{ContactController, LogController, AppointmentController, MessageController};
use Modules\HrSeating\Middleware\HrSeatingAuth;

/*
| Liên hệ phụ huynh – Cổng giáo viên chủ nhiệm (/api/v1/homeroom/contact/...)
| Dùng chung cơ chế xác thực với Sơ đồ & Sĩ số lớp: GVCN chỉ thấy lớp của mình, BGH/Giáo vụ chọn lớp bằng ?class_id=.
*/
Route::prefix('homeroom/contact')->middleware(HrSeatingAuth::class)->group(function () {
    Route::get('meta', [ContactController::class, 'meta']);
    Route::get('overview', [ContactController::class, 'overview']);
    Route::get('suggestions', [ContactController::class, 'suggestions']);
    Route::get('parents', [ContactController::class, 'parents']);
    Route::get('students/{id}', [ContactController::class, 'student'])->whereNumber('id');
    Route::get('students/{id}/phones', [ContactController::class, 'reveal'])->whereNumber('id');
    Route::get('report', [ContactController::class, 'report']);

    Route::get('logs', [LogController::class, 'index']);
    Route::post('logs', [LogController::class, 'store'])->middleware('throttle:120,1');
    Route::put('logs/{id}', [LogController::class, 'update'])->whereNumber('id');
    Route::delete('logs/{id}', [LogController::class, 'destroy'])->whereNumber('id');
    Route::post('logs/{id}/follow-done', [LogController::class, 'followDone'])->whereNumber('id');

    Route::get('appointments', [AppointmentController::class, 'index']);
    Route::post('appointments', [AppointmentController::class, 'store'])->middleware('throttle:60,1');
    Route::put('appointments/{id}', [AppointmentController::class, 'update'])->whereNumber('id');
    Route::post('appointments/{id}/status', [AppointmentController::class, 'status'])->whereNumber('id');
    Route::delete('appointments/{id}', [AppointmentController::class, 'destroy'])->whereNumber('id');

    Route::get('messages', [MessageController::class, 'index']);
    Route::get('messages/{id}', [MessageController::class, 'show'])->whereNumber('id');
    Route::post('messages/preview', [MessageController::class, 'preview']);
    Route::post('messages', [MessageController::class, 'store'])->middleware('throttle:30,1');
    Route::post('templates', [MessageController::class, 'templateStore']);
    Route::delete('templates/{id}', [MessageController::class, 'templateDestroy'])->whereNumber('id');
});
