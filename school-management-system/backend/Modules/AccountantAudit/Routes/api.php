<?php

use Illuminate\Support\Facades\Route;
use Modules\AccountantAudit\Controllers\AuditController as A;
use Modules\AccountantAudit\Controllers\RiskController as R;

// Đăng ký trong routes/api.php:  Route::prefix('v1/accountantaudit')->group(base_path('Modules/AccountantAudit/Routes/api.php'));
// Xác thực do AuditGuard đảm nhiệm (token nhân viên sm_staff_tokens hoặc Sanctum) -> không có token trả 401.
Route::group([], function () {
    Route::get('meta', [A::class, 'meta']);
    Route::get('overview', [A::class, 'overview']);
    Route::get('live', [A::class, 'live']);
    Route::get('export', [A::class, 'export']);

    Route::get('events', [A::class, 'events']);
    Route::get('events/{uid}', [A::class, 'show']);
    Route::post('events/{uid}/mark', [A::class, 'mark']);
    Route::delete('events/{uid}/mark', [A::class, 'unmark']);

    Route::get('views', [A::class, 'views']);
    Route::post('views', [A::class, 'viewStore']);
    Route::delete('views/{id}', [A::class, 'viewDestroy']);

    Route::get('settings', [A::class, 'settings']);
    Route::put('settings', [A::class, 'settingsUpdate']);
    Route::get('access-log', [A::class, 'accessLog']);

    Route::get('anomalies', [R::class, 'anomalies']);
    Route::get('alerts', [R::class, 'alerts']);
    Route::post('alerts/{id}/ack', [R::class, 'ack']);
    Route::post('alerts/{id}/resolve', [R::class, 'resolve']);
    Route::get('actors', [R::class, 'actors']);
    Route::get('integrity', [R::class, 'integrity']);
    Route::post('integrity/verify', [R::class, 'verify']);
});
