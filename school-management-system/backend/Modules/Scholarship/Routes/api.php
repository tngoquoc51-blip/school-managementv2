<?php

use Illuminate\Support\Facades\Route;
use Modules\Scholarship\Controllers\AwardController as W;
use Modules\Scholarship\Controllers\ApplicationController as A;
use Modules\Scholarship\Controllers\CatalogController as C;

// Đăng ký trong routes/api.php:  Route::prefix('v1/scholarship')->group(base_path('Modules/Scholarship/Routes/api.php'));
// Xác thực do SchGuard đảm nhiệm (token nhân viên sm_staff_tokens hoặc Sanctum) -> không có token trả 401.
Route::group([], function () {
    // Tổng quan, cảnh báo, báo cáo
    Route::get('meta', [C::class, 'meta']);
    Route::get('overview', [W::class, 'overview']);
    Route::get('alerts', [W::class, 'alerts']);
    Route::get('reports', [W::class, 'reports']);
    Route::get('export', [W::class, 'export']);
    Route::get('logs', [W::class, 'logs']);

    // Chương trình
    Route::get('programs', [C::class, 'programs']);
    Route::post('programs', [C::class, 'programStore']);
    Route::get('programs/{id}', [C::class, 'programShow'])->whereNumber('id');
    Route::put('programs/{id}', [C::class, 'programUpdate'])->whereNumber('id');
    Route::post('programs/{id}/status', [C::class, 'programStatus'])->whereNumber('id');
    Route::delete('programs/{id}', [C::class, 'programDestroy'])->whereNumber('id');
    Route::get('programs/{id}/candidates', [C::class, 'candidates'])->whereNumber('id');
    Route::post('programs/{id}/candidates/apply', [C::class, 'candidatesApply'])->whereNumber('id');

    // Quỹ
    Route::get('funds', [C::class, 'funds']);
    Route::post('funds', [C::class, 'fundStore']);
    Route::put('funds/{id}', [C::class, 'fundUpdate'])->whereNumber('id');
    Route::post('funds/{id}/deposit', [C::class, 'fundDeposit'])->whereNumber('id');
    Route::delete('funds/{id}', [C::class, 'fundDestroy'])->whereNumber('id');

    // Cấu hình
    Route::get('settings', [C::class, 'settings']);
    Route::put('settings', [C::class, 'settingsUpdate']);

    // Hồ sơ xét duyệt
    Route::get('applications', [A::class, 'index']);
    Route::post('applications', [A::class, 'store']);
    Route::post('applications/bulk', [A::class, 'bulk']);
    Route::get('applications/{id}', [A::class, 'show'])->whereNumber('id');
    Route::put('applications/{id}/docs', [A::class, 'docs'])->whereNumber('id');
    Route::post('applications/{id}/action', [A::class, 'action'])->whereNumber('id');

    // Miễn giảm học phí (sm_fee_waivers)
    Route::get('waivers', [A::class, 'waivers']);
    Route::post('waivers', [A::class, 'waiverStore']);
    Route::put('waivers/{id}', [A::class, 'waiverUpdate'])->whereNumber('id');
    Route::delete('waivers/{id}', [A::class, 'waiverDestroy'])->whereNumber('id');

    // Học sinh
    Route::get('students/search', [A::class, 'studentSearch']);
    Route::get('students/{id}/profile', [A::class, 'studentProfile'])->whereNumber('id');

    // Suất đã cấp & chi trả
    Route::get('awards', [W::class, 'awards']);
    Route::get('awards/{id}', [W::class, 'awardShow'])->whereNumber('id');
    Route::post('awards/{id}/status', [W::class, 'awardStatus'])->whereNumber('id');
    Route::get('payouts', [W::class, 'payouts']);
    Route::post('payouts/bulk-pay', [W::class, 'bulkPay']);
    Route::post('payouts/{id}/pay', [W::class, 'pay'])->whereNumber('id');
    Route::post('payouts/{id}/cancel', [W::class, 'payoutCancel'])->whereNumber('id');
});
