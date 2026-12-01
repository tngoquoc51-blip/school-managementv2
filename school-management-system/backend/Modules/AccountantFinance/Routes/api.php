<?php

use Illuminate\Support\Facades\Route;
use Modules\AccountantFinance\Controllers\AuthController;
use Modules\AccountantFinance\Controllers\DebtNoteController;
use Modules\AccountantFinance\Controllers\DisputeController;
use Modules\AccountantFinance\Controllers\MetaController;
use Modules\AccountantFinance\Controllers\PaymentController;
use Modules\AccountantFinance\Controllers\RefundController;
use Modules\AccountantFinance\Controllers\ReminderController;
use Modules\AccountantFinance\Controllers\StudentFinanceController;
use Modules\AccountantFinance\Controllers\WaiverController;
use Modules\AccountantFinance\Middleware\FinanceStaffAuth;

/*
|--------------------------------------------------------------------------
| API Kế toán - Hồ sơ tài chính học sinh
| Prefix tự động (ModuleLoaderServiceProvider): /api/v1/accountantfinance
|--------------------------------------------------------------------------
*/

Route::post('auth/login', [AuthController::class, 'login']);

$read  = FinanceStaffAuth::class . ':read';   // kế toán, hiệu trưởng, hiệu phó, admin
$write = FinanceStaffAuth::class . ':write';  // chỉ kế toán, admin

// ----------------------------- CHỈ ĐỌC -----------------------------
Route::middleware($read)->group(function () {
    Route::get('auth/me', [AuthController::class, 'me']);
    Route::post('auth/logout', [AuthController::class, 'logout']);

    Route::get('meta', [MetaController::class, 'index']);
    Route::get('notifications', [MetaController::class, 'notifications']);

    Route::get('students', [StudentFinanceController::class, 'index']);
    Route::get('students/export', [StudentFinanceController::class, 'export']);
    Route::get('students/{id}', [StudentFinanceController::class, 'show'])->whereNumber('id');
    Route::get('students/{id}/invoices', [StudentFinanceController::class, 'invoices'])->whereNumber('id');
    Route::get('students/{id}/wallet', [StudentFinanceController::class, 'wallet'])->whereNumber('id');
    Route::get('students/{id}/timeline', [StudentFinanceController::class, 'timeline'])->whereNumber('id');
    Route::get('invoices/{id}', [StudentFinanceController::class, 'invoice'])->whereNumber('id');

    Route::get('students/{id}/payments', [PaymentController::class, 'index'])->whereNumber('id');
    Route::get('payments/{id}/receipt', [PaymentController::class, 'receipt'])->whereNumber('id');

    Route::get('students/{id}/waivers', [WaiverController::class, 'index'])->whereNumber('id');
    Route::get('students/{id}/debt-notes', [DebtNoteController::class, 'index'])->whereNumber('id');
    Route::get('students/{id}/reminders', [ReminderController::class, 'index'])->whereNumber('id');
    Route::get('students/{id}/disputes', [DisputeController::class, 'index'])->whereNumber('id');

    // ---- Hoàn trả (duyệt / từ chối kiểm tra quyền theo số tiền ngay trong controller) ----
    Route::get('refunds', [RefundController::class, 'index']);
    Route::get('refunds/export', [RefundController::class, 'export']);
    Route::get('refunds/lookup/students', [RefundController::class, 'students']);
    Route::get('refunds/lookup/students/{id}/payments', [RefundController::class, 'candidates'])->whereNumber('id');
    Route::get('refunds/{id}', [RefundController::class, 'show'])->whereNumber('id');
    Route::get('refunds/{id}/voucher', [RefundController::class, 'voucher'])->whereNumber('id');
    Route::post('refunds/{id}/approve', [RefundController::class, 'approve'])->whereNumber('id');
    Route::post('refunds/{id}/reject', [RefundController::class, 'reject'])->whereNumber('id');
});

// ----------------------------- GHI DỮ LIỆU -----------------------------
Route::middleware($write)->group(function () {
    Route::post('students/{id}/payments', [PaymentController::class, 'collect'])->whereNumber('id');
    Route::post('payments/{id}/confirm', [PaymentController::class, 'confirm'])->whereNumber('id');
    Route::post('payments/{id}/reject', [PaymentController::class, 'reject'])->whereNumber('id');
    Route::post('payments/{id}/void', [PaymentController::class, 'void'])->whereNumber('id');

    Route::post('students/{id}/waivers', [WaiverController::class, 'store'])->whereNumber('id');
    Route::put('waivers/{id}', [WaiverController::class, 'update'])->whereNumber('id');
    Route::delete('waivers/{id}', [WaiverController::class, 'destroy'])->whereNumber('id');

    Route::post('students/{id}/debt-notes', [DebtNoteController::class, 'store'])->whereNumber('id');
    Route::post('debt-notes/{id}/resolve', [DebtNoteController::class, 'resolve'])->whereNumber('id');

    Route::post('students/{id}/reminders/preview', [ReminderController::class, 'preview'])->whereNumber('id');
    Route::post('students/{id}/reminders', [ReminderController::class, 'store'])->whereNumber('id');
    Route::post('reminders/{id}/mark-sent', [ReminderController::class, 'markSent'])->whereNumber('id');
    Route::post('reminders/{id}/cancel', [ReminderController::class, 'cancel'])->whereNumber('id');

    Route::post('disputes/{id}/reply', [DisputeController::class, 'reply'])->whereNumber('id');

    Route::post('refunds', [RefundController::class, 'store']);
    Route::post('refunds/{id}/cancel', [RefundController::class, 'cancel'])->whereNumber('id');
    Route::post('refunds/{id}/pay', [RefundController::class, 'pay'])->whereNumber('id');
});
