<?php

use Illuminate\Support\Facades\Route;
use Modules\LessonNotes\Controllers\BghLessonNoteController;

/*
 * GIÁO ÁN – phía Ban giám hiệu. Dán vào backend/routes/api.php (cạnh nhóm gv/plans):
 *
 *     Route::prefix('gv/ln')->middleware(\App\Http\Middleware\NoticeAccess::class)
 *         ->group(base_path('Modules/LessonNotes/Routes/bgh.php'));
 *
 * URL: /api/gv/ln/...   (frontend gọi qua /api/v1 + /gv/ln/...)
 */
Route::controller(BghLessonNoteController::class)->group(function () {
    Route::get('meta', 'meta');
    Route::get('overview', 'overview');
    Route::get('attachments/{attId}/download', 'download')->whereNumber('attId');
    Route::get('/', 'index');
    Route::get('{id}', 'show')->whereNumber('id');
    Route::post('{id}/decide', 'decide')->whereNumber('id')->middleware('throttle:60,1');
    Route::post('{id}/comment', 'comment')->whereNumber('id')->middleware('throttle:60,1');
});
