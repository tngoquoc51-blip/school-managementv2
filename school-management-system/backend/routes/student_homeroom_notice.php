<?php

use App\Http\Controllers\Api\StudentHomeroomNoticeController;
use App\Http\Middleware\StudentToken;
use Illuminate\Support\Facades\Route;

/*
 * Cổng học sinh: thông báo do GVCN gửi.
 * URL: /api/v1/student/hr-notices/...   (và bản /api/student/hr-notices/...)
 * Nạp từ routes/api.php bằng: require __DIR__ . '/student_homeroom_notice.php';
 */
foreach (['student/hr-notices', 'v1/student/hr-notices'] as $studentHrNoticePrefix) {
    Route::prefix($studentHrNoticePrefix)->middleware(StudentToken::class)->group(function () {
        Route::get('/', [StudentHomeroomNoticeController::class, 'snIndex']);
        Route::post('read-all', [StudentHomeroomNoticeController::class, 'snReadAll'])->middleware('throttle:60,1');
        Route::post('{id}/read', [StudentHomeroomNoticeController::class, 'snRead'])->whereNumber('id')->middleware('throttle:120,1');
        Route::post('{id}/ack', [StudentHomeroomNoticeController::class, 'snAck'])->whereNumber('id')->middleware('throttle:60,1');
    });
}
