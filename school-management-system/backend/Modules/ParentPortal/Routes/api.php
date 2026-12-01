<?php

use Illuminate\Support\Facades\Route;
use Modules\ParentPortal\Controllers\PortalController;
use Modules\ParentPortal\Support\ParentAccess;

/*
 * Cổng phụ huynh – được nạp trong routes/api.php bằng:
 *   Route::prefix('parent-portal')->group(base_path('Modules/ParentPortal/Routes/api.php'));
 *   Route::prefix('v1/parent-portal')->group(base_path('Modules/ParentPortal/Routes/api.php'));
 * Middleware có thể đổi bằng biến .env PARENT_PORTAL_MIDDLEWARE (mặc định ParentAccess).
 */
$mw = env('PARENT_PORTAL_MIDDLEWARE', ParentAccess::class);

Route::middleware($mw)->controller(PortalController::class)->group(function () {
    Route::get('me', 'me');
    Route::get('overview', 'overview');
    Route::get('academics', 'academics');
    Route::get('attendance', 'attendance');
    Route::get('timetable', 'timetable');
    Route::get('fees', 'fees');
    Route::get('profile', 'profile');

    Route::get('notices', 'notices');
    Route::post('notices/read-all', 'readAllNotices');
    Route::post('notices/{id}/read', 'readNotice')->whereNumber('id');

    Route::get('messages', 'messages');
    Route::post('messages', 'sendMessage')->middleware('throttle:30,1');

    Route::get('leaves', 'leaves');
    Route::post('leaves', 'createLeave')->middleware('throttle:10,1');
    Route::post('leaves/{id}/cancel', 'cancelLeave')->whereNumber('id');
});
