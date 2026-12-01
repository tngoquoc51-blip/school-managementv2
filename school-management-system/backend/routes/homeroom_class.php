<?php

use App\Http\Controllers\Api\HomeroomClassController;
use App\Http\Middleware\StaffToken;
use Illuminate\Support\Facades\Route;

/*
 * Module "Danh sách học sinh" của Giáo viên chủ nhiệm.
 * URL: /api/v1/teacher/homeroom/class/...   (và bản /api/teacher/homeroom/class/...)
 * Nạp từ routes/api.php bằng: require __DIR__ . '/homeroom_class.php';
 */
foreach (['teacher/homeroom/class', 'v1/teacher/homeroom/class'] as $homeroomClassPrefix) {
    Route::prefix($homeroomClassPrefix)->middleware(StaffToken::class)->group(function () {
        Route::get('students', [HomeroomClassController::class, 'hcStudents']);
        Route::get('students/{id}', [HomeroomClassController::class, 'hcShow'])->whereNumber('id');

        Route::post('students/{id}/flag', [HomeroomClassController::class, 'hcSetFlag'])->whereNumber('id')->middleware('throttle:60,1');
        Route::delete('students/{id}/flag', [HomeroomClassController::class, 'hcClearFlag'])->whereNumber('id')->middleware('throttle:60,1');

        Route::post('students/{id}/notes', [HomeroomClassController::class, 'hcAddNote'])->whereNumber('id')->middleware('throttle:60,1');
        Route::put('notes/{noteId}', [HomeroomClassController::class, 'hcUpdateNote'])->whereNumber('noteId')->middleware('throttle:60,1');
        Route::delete('notes/{noteId}', [HomeroomClassController::class, 'hcDeleteNote'])->whereNumber('noteId')->middleware('throttle:60,1');

        Route::post('students/{id}/contacts', [HomeroomClassController::class, 'hcAddLog'])->whereNumber('id')->middleware('throttle:60,1');
        Route::delete('contacts/{logId}', [HomeroomClassController::class, 'hcDeleteLog'])->whereNumber('logId')->middleware('throttle:60,1');
    });
}
