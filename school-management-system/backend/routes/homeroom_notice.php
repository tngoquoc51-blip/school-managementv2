<?php

use App\Http\Controllers\Api\HomeroomNoticeController;
use App\Http\Middleware\StaffToken;
use Illuminate\Support\Facades\Route;

/*
 * Module "Thông báo" của Giáo viên chủ nhiệm.
 * URL: /api/v1/teacher/homeroom/notices/...   (và bản /api/teacher/homeroom/notices/...)
 * Nạp từ routes/api.php bằng: require __DIR__ . '/homeroom_notice.php';
 */
foreach (['teacher/homeroom/notices', 'v1/teacher/homeroom/notices'] as $homeroomNoticePrefix) {
    Route::prefix($homeroomNoticePrefix)->middleware(StaffToken::class)->group(function () {
        Route::get('overview', [HomeroomNoticeController::class, 'hnOverview']);
        Route::get('alerts', [HomeroomNoticeController::class, 'hnAlerts']);
        Route::get('audience', [HomeroomNoticeController::class, 'hnAudience']);

        // Hộp thư từ nhà trường
        Route::get('inbox', [HomeroomNoticeController::class, 'hnInbox']);
        Route::post('inbox/read-all', [HomeroomNoticeController::class, 'hnInboxReadAll'])->middleware('throttle:60,1');
        Route::post('inbox/{id}/read', [HomeroomNoticeController::class, 'hnInboxRead'])->whereNumber('id')->middleware('throttle:120,1');

        // Mẫu thông báo
        Route::get('templates', [HomeroomNoticeController::class, 'hnTemplates']);
        Route::post('templates', [HomeroomNoticeController::class, 'hnSaveTemplate'])->middleware('throttle:60,1');
        Route::put('templates/{id}', [HomeroomNoticeController::class, 'hnUpdateTemplate'])->whereNumber('id')->middleware('throttle:60,1');
        Route::delete('templates/{id}', [HomeroomNoticeController::class, 'hnDeleteTemplate'])->whereNumber('id')->middleware('throttle:60,1');

        // Thông báo của lớp
        Route::get('/', [HomeroomNoticeController::class, 'hnIndex']);
        Route::post('/', [HomeroomNoticeController::class, 'hnStore'])->middleware('throttle:30,1');
        Route::get('{id}', [HomeroomNoticeController::class, 'hnShow'])->whereNumber('id');
        Route::put('{id}', [HomeroomNoticeController::class, 'hnUpdate'])->whereNumber('id')->middleware('throttle:60,1');
        Route::delete('{id}', [HomeroomNoticeController::class, 'hnDestroy'])->whereNumber('id')->middleware('throttle:60,1');
        Route::post('{id}/send', [HomeroomNoticeController::class, 'hnSend'])->whereNumber('id')->middleware('throttle:30,1');
        Route::post('{id}/cancel', [HomeroomNoticeController::class, 'hnCancel'])->whereNumber('id')->middleware('throttle:60,1');
        Route::post('{id}/duplicate', [HomeroomNoticeController::class, 'hnDuplicate'])->whereNumber('id')->middleware('throttle:60,1');
        Route::post('{id}/remind', [HomeroomNoticeController::class, 'hnRemind'])->whereNumber('id')->middleware('throttle:30,1');
        Route::post('{id}/recipients/{studentId}', [HomeroomNoticeController::class, 'hnMark'])->whereNumber('id')->whereNumber('studentId')->middleware('throttle:120,1');
    });
}
