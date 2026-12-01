<?php

use Illuminate\Support\Facades\Route;
use Modules\NoticeCenter\Controllers\LearningController;
use Modules\NoticeCenter\Controllers\NoticeController;

// Prefix tự động: /api/v1/notice-center — dùng chung middleware với Catalog (CATALOG_MIDDLEWARE trong .env)
$middleware = array_filter(explode('|', (string) env('CATALOG_MIDDLEWARE', 'auth:sanctum')));

Route::middleware($middleware)->group(function () {
    Route::get('overview', [NoticeController::class, 'overview']);
    Route::get('lookups', [NoticeController::class, 'lookups']);
    Route::post('audience/preview', [NoticeController::class, 'preview']);

    Route::get('templates', [NoticeController::class, 'templates']);
    Route::post('templates', [NoticeController::class, 'storeTemplate']);
    Route::put('templates/{id}', [NoticeController::class, 'updateTemplate'])->whereNumber('id');
    Route::delete('templates/{id}', [NoticeController::class, 'destroyTemplate'])->whereNumber('id');

    Route::get('notices', [NoticeController::class, 'index']);
    Route::post('notices', [NoticeController::class, 'store']);
    Route::get('notices/{id}', [NoticeController::class, 'show'])->whereNumber('id');
    Route::put('notices/{id}', [NoticeController::class, 'update'])->whereNumber('id');
    Route::delete('notices/{id}', [NoticeController::class, 'destroy'])->whereNumber('id');
    Route::post('notices/{id}/send', [NoticeController::class, 'send'])->whereNumber('id');
    Route::post('notices/{id}/unschedule', [NoticeController::class, 'unschedule'])->whereNumber('id');
    Route::post('notices/{id}/recall', [NoticeController::class, 'recall'])->whereNumber('id');
    Route::post('notices/{id}/duplicate', [NoticeController::class, 'duplicate'])->whereNumber('id');
    Route::post('notices/{id}/pin', [NoticeController::class, 'pin'])->whereNumber('id');
    Route::post('notices/{id}/remind', [NoticeController::class, 'remind'])->whereNumber('id');
    Route::get('notices/{id}/recipients', [NoticeController::class, 'recipients'])->whereNumber('id');
    Route::get('notices/{id}/recipients/export', [NoticeController::class, 'exportRecipients'])->whereNumber('id');
    Route::post('notices/{id}/receipts', [NoticeController::class, 'receipts'])->whereNumber('id');

    Route::prefix('learning')->group(function () {
        Route::get('summary', [LearningController::class, 'summary']);
        Route::get('homerooms', [LearningController::class, 'homerooms']);
        Route::get('students', [LearningController::class, 'students']);
        Route::get('export', [LearningController::class, 'export']);
        Route::get('integrity', [LearningController::class, 'integrity']);
        Route::post('sync', [LearningController::class, 'sync']);
        Route::post('alerts', [LearningController::class, 'alerts']);
        Route::post('digest', [LearningController::class, 'digest']);
        Route::get('classes/{classId}', [LearningController::class, 'classDetail'])->whereNumber('classId');
        Route::get('students/{studentId}', [LearningController::class, 'student'])->whereNumber('studentId');
        Route::put('tracking/{trackingId}/follow', [LearningController::class, 'follow'])->whereNumber('trackingId');
    });
});
