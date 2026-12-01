<?php

use Illuminate\Support\Facades\Route;
use Modules\LessonNotes\Controllers\LessonNoteController;

/*
 * GIÁO ÁN – nạp từ routes/api.php, nằm TRONG nhóm  Route::prefix('gv') → StaffToken → Route::prefix('teacher').
 * Dòng cần dán vào backend/routes/api.php (ngay cạnh nhóm 'lesson-log'):
 *
 *     Route::prefix('lesson-notes')->group(base_path('Modules/LessonNotes/Routes/api.php'));
 *
 * URL cuối cùng: /api/gv/teacher/lesson-notes/...   (frontend gọi qua /api/v1 + /gv/teacher/lesson-notes/...)
 */
Route::controller(LessonNoteController::class)->group(function () {
    // Đọc
    Route::get('meta', 'meta');
    Route::get('overview', 'overview');
    Route::get('library', 'library');
    Route::get('templates', 'templates');
    Route::get('review', 'reviewQueue');
    Route::get('agenda', 'agenda');
    Route::get('attachments/{attId}/download', 'download')->whereNumber('attId');

    // Mẫu, tệp, duyệt (đặt trước các route {id})
    Route::delete('templates/{id}', 'deleteTemplate')->whereNumber('id');
    Route::delete('attachments/{attId}', 'detach')->whereNumber('attId');
    Route::post('review/{id}/decide', 'decide')->whereNumber('id')->middleware('throttle:60,1');

    // Danh sách & soạn
    Route::get('/', 'index');
    Route::post('/', 'store')->middleware('throttle:30,1');
    Route::get('{id}', 'show')->whereNumber('id');
    Route::put('{id}', 'update')->whereNumber('id')->middleware('throttle:240,1');
    Route::delete('{id}', 'destroy')->whereNumber('id');
    Route::delete('{id}/force', 'forceDelete')->whereNumber('id');
    Route::post('{id}/restore', 'restore')->whereNumber('id');

    // Quy trình
    Route::post('{id}/submit', 'submit')->whereNumber('id')->middleware('throttle:30,1');
    Route::post('{id}/reopen', 'reopen')->whereNumber('id');
    Route::post('{id}/clone', 'cloneNote')->whereNumber('id')->middleware('throttle:30,1');
    Route::post('{id}/star', 'star')->whereNumber('id');
    Route::post('{id}/taught', 'taught')->whereNumber('id');
    Route::post('{id}/visibility', 'visibility')->whereNumber('id');
    Route::post('{id}/comment', 'comment')->whereNumber('id')->middleware('throttle:60,1');
    Route::post('{id}/template', 'saveTemplate')->whereNumber('id');
    Route::post('{id}/slot', 'linkSlot')->whereNumber('id');
    Route::delete('{id}/slot', 'unlinkSlot')->whereNumber('id');

    // Phiên bản & tệp đính kèm
    Route::get('{id}/versions/{no}', 'version')->whereNumber('id')->whereNumber('no');
    Route::post('{id}/versions/{no}/restore', 'restoreVersion')->whereNumber('id')->whereNumber('no');
    Route::post('{id}/attachments', 'attach')->whereNumber('id')->middleware('throttle:30,1');
});
