<?php

use App\Http\Controllers\Api\AcademicNoticeHubController;
use App\Http\Controllers\Api\GvNoticeController;
use App\Http\Middleware\AcademicNoticeAccess;
use Illuminate\Support\Facades\Route;

/*
 * Trung tâm thông báo của Cổng Giáo vụ (/academic/notifications) → /api/gv/an/...
 * File này được nạp từ routes/api.php bằng 1 dòng:  require __DIR__ . '/academic_notices.php';
 * Soạn/gửi/theo dõi đọc dùng chung "engine" GvNoticeController với Ban Giám hiệu (bảng sm_nt_*).
 */
Route::prefix('gv/an')->middleware(AcademicNoticeAccess::class)->group(function () {
    // --- Trung tâm thông báo ---
    Route::get('overview', [GvNoticeController::class, 'overview']);
    Route::get('meta', [GvNoticeController::class, 'meta']);
    Route::get('stats', [GvNoticeController::class, 'stats']);
    Route::post('audience', [GvNoticeController::class, 'audiencePreview']);

    Route::get('templates', [GvNoticeController::class, 'templates']);
    Route::post('templates', [GvNoticeController::class, 'templateStore']);
    Route::put('templates/{id}', [GvNoticeController::class, 'templateUpdate'])->whereNumber('id');
    Route::delete('templates/{id}', [GvNoticeController::class, 'templateDelete'])->whereNumber('id');
    Route::post('templates/{id}/use', [GvNoticeController::class, 'templateUse'])->whereNumber('id');

    Route::get('notices', [GvNoticeController::class, 'index']);
    Route::post('notices', [GvNoticeController::class, 'store'])->middleware('throttle:60,1');
    Route::get('notices/{id}', [GvNoticeController::class, 'show'])->whereNumber('id');
    Route::put('notices/{id}', [GvNoticeController::class, 'update'])->whereNumber('id');
    Route::delete('notices/{id}', [GvNoticeController::class, 'destroy'])->whereNumber('id');
    Route::post('notices/{id}/action', [GvNoticeController::class, 'act'])->whereNumber('id')->middleware('throttle:60,1');
    Route::get('notices/{id}/reads', [GvNoticeController::class, 'reads'])->whereNumber('id');
    Route::get('notices/{id}/unread', [GvNoticeController::class, 'unread'])->whereNumber('id');
    Route::get('notices/{id}/export', [GvNoticeController::class, 'export'])->whereNumber('id');

    // --- Hộp thư nội bộ ---
    Route::get('inbox', [AcademicNoticeHubController::class, 'inbox']);
    Route::post('inbox/read-all', [AcademicNoticeHubController::class, 'inboxReadAll']);
    Route::post('inbox/send', [AcademicNoticeHubController::class, 'quickSend'])->middleware('throttle:30,1');
    Route::post('inbox/{id}/read', [AcademicNoticeHubController::class, 'inboxRead'])->whereNumber('id');
    Route::post('inbox/{id}/unread', [AcademicNoticeHubController::class, 'inboxUnread'])->whereNumber('id');
    Route::post('inbox/{id}/star', [AcademicNoticeHubController::class, 'inboxStar'])->whereNumber('id');
    Route::post('inbox/{id}/archive', [AcademicNoticeHubController::class, 'inboxArchive'])->whereNumber('id');
    Route::delete('inbox/{id}', [AcademicNoticeHubController::class, 'inboxDestroy'])->whereNumber('id');

    // --- GVCN & lớp ---
    Route::get('homeroom', [AcademicNoticeHubController::class, 'homeroom']);
    Route::get('class/{id}/roster', [AcademicNoticeHubController::class, 'roster'])->whereNumber('id');
});
