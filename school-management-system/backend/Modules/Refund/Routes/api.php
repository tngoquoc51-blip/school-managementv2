<?php

use Illuminate\Support\Facades\Route;
use Modules\Refund\Controllers\RefundController as C;
use Modules\Refund\Middleware\RefundAuth;

// Nạp trong routes/api.php: prefix v1/kt/refunds + middleware FeeStaffToken.
Route::middleware(RefundAuth::class)->group(function () {
    Route::get('meta', [C::class, 'meta']);
    Route::get('overview', [C::class, 'overview']);
    Route::get('report', [C::class, 'report']);
    Route::get('suggestions', [C::class, 'suggestions']);
    Route::get('students/search', [C::class, 'studentSearch']);
    Route::get('students/{id}/refundable', [C::class, 'refundable'])->whereNumber('id');
    Route::get('settings', [C::class, 'settings']);
    Route::put('settings', [C::class, 'saveSettings']);

    Route::get('requests', [C::class, 'index']);
    Route::post('requests', [C::class, 'store']);
    Route::post('requests/bulk', [C::class, 'bulk']);
    Route::get('requests/{id}', [C::class, 'show'])->whereNumber('id');
    Route::put('requests/{id}', [C::class, 'update'])->whereNumber('id');
    Route::post('requests/{id}/submit', [C::class, 'submit'])->whereNumber('id');
    Route::post('requests/{id}/approve', [C::class, 'approve'])->whereNumber('id');
    Route::post('requests/{id}/reject', [C::class, 'reject'])->whereNumber('id');
    Route::post('requests/{id}/pay', [C::class, 'pay'])->whereNumber('id');
    Route::post('requests/{id}/cancel', [C::class, 'cancel'])->whereNumber('id');
});
