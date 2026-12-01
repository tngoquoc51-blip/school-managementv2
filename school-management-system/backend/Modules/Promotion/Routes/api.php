<?php

use Illuminate\Support\Facades\Route;
use Modules\Promotion\Controllers\PromotionController;
use Modules\Promotion\Support\Staff;

/*
 * Xét lên lớp (Giáo vụ) – nạp trong routes/api.php bằng:
 *   Route::prefix('promotion-center')->group(base_path('Modules/Promotion/Routes/api.php'));
 *   Route::prefix('v1/promotion-center')->group(base_path('Modules/Promotion/Routes/api.php'));
 * Middleware đổi được bằng .env PROMOTION_MIDDLEWARE (mặc định Staff).
 */
$mw = env('PROMOTION_MIDDLEWARE', Staff::class);

Route::middleware($mw)->controller(PromotionController::class)->group(function () {
    Route::get('meta', 'meta');
    Route::get('overview', 'overview');
    Route::get('search', 'search');
    Route::get('classes/{id}', 'classDetail')->whereNumber('id');
    Route::get('students/{id}', 'student')->whereNumber('id');
    Route::post('decisions', 'decide');
    Route::post('classes/{id}/apply-auto', 'applyAuto')->whereNumber('id');
    Route::post('classes/{id}/lock', 'lock')->whereNumber('id');
    Route::post('classes/{id}/unlock', 'unlock')->whereNumber('id');
    Route::get('retakes', 'retakes');
    Route::post('retakes/{id}', 'saveRetake')->whereNumber('id');
    Route::get('audits', 'audits');
    Route::get('export', 'export');
});
