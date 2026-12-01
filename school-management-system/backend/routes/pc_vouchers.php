<?php
/**
 * Route Phiếu chi (/api/v1/accountant/vouchers/...) và Hoàn trả học phí (/api/v1/accountant/refunds/...).
 * File tự khai báo tiền tố v1/accountant. Chỉ cần thêm ĐÚNG 1 dòng ở CUỐI file routes/api.php (ngoài mọi khối Route::...):
 *     require base_path('routes/pc_vouchers.php');
 */

use Illuminate\Support\Facades\Route;
use App\Http\Controllers\Api\VoucherController;
use App\Http\Controllers\Api\RefundController;

// Đăng ký cả /api/v1/accountant/... và /api/accountant/... để chạy đúng dù frontend gọi có hay không có /v1
foreach (['v1/accountant', 'accountant'] as $__pcPrefix) Route::prefix($__pcPrefix)->group(function () {

// ---- Phiếu chi ----
Route::prefix('vouchers')->controller(VoucherController::class)->group(function () {
    Route::get('meta', 'meta');
    Route::get('overview', 'overview');
    Route::get('badges', 'badges');
    Route::get('suggestions', 'suggestions');
    Route::get('refundables', 'refundables');
    Route::get('ledger', 'ledger');
    Route::get('report', 'report');
    Route::get('settings', 'settings');
    Route::put('settings', 'settingsSave');
    Route::post('bulk', 'bulk')->middleware('throttle:30,1');

    Route::get('payees', 'payees');
    Route::post('payees', 'payeeStore')->middleware('throttle:60,1');
    Route::put('payees/{id}', 'payeeUpdate')->whereNumber('id');

    Route::get('categories', 'categories');
    Route::post('categories', 'categoryStore')->middleware('throttle:60,1');
    Route::put('categories/{id}', 'categoryUpdate')->whereNumber('id');

    Route::get('budgets', 'budgets');
    Route::put('budgets', 'budgetsSave');

    Route::get('/', 'index');
    Route::post('/', 'store')->middleware('throttle:60,1');
    Route::get('{id}', 'show')->whereNumber('id');
    Route::put('{id}', 'update')->whereNumber('id');
    Route::delete('{id}', 'destroy')->whereNumber('id');
    Route::post('{id}/submit', 'submit')->whereNumber('id');
    Route::post('{id}/approve', 'approve')->whereNumber('id');
    Route::post('{id}/reject', 'reject')->whereNumber('id');
    Route::post('{id}/reopen', 'reopen')->whereNumber('id');
    Route::post('{id}/pay', 'pay')->whereNumber('id');
    Route::post('{id}/cancel', 'cancel')->whereNumber('id');
    Route::post('{id}/comment', 'comment')->whereNumber('id');
});

// ---- Hoàn trả học phí ----
if (class_exists(RefundController::class)) {
    Route::prefix('refunds')->controller(RefundController::class)->group(function () {
        Route::get('meta', 'meta');
        Route::get('overview', 'overview');
        Route::get('badges', 'badges');
        Route::get('suggestions', 'suggestions');
        Route::get('ledger', 'ledger');
        Route::get('report', 'report');
        Route::get('settings', 'settings');
        Route::put('settings', 'settingsSave');
        Route::get('students', 'students');
        Route::get('students/{id}/finance', 'studentFinance')->whereNumber('id');
        Route::post('bulk', 'bulk')->middleware('throttle:30,1');
        Route::get('/', 'index');
        Route::post('/', 'store')->middleware('throttle:60,1');
        Route::get('{id}', 'show')->whereNumber('id');
        Route::put('{id}', 'update')->whereNumber('id');
        Route::post('{id}/submit', 'submit')->whereNumber('id');
        Route::post('{id}/approve', 'approve')->whereNumber('id');
        Route::post('{id}/reject', 'reject')->whereNumber('id');
        Route::post('{id}/reopen', 'reopen')->whereNumber('id');
        Route::post('{id}/pay', 'pay')->whereNumber('id');
        Route::post('{id}/cancel', 'cancel')->whereNumber('id');
        Route::post('{id}/comment', 'comment')->whereNumber('id');
    });
}
});
