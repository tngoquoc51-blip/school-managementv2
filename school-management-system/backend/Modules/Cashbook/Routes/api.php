<?php

use Illuminate\Support\Facades\Route;
use Modules\Cashbook\Controllers\CashbookController;
use Modules\Cashbook\Controllers\MasterController;
use Modules\Cashbook\Controllers\ShiftController;
use Modules\Cashbook\Controllers\VoucherController;

// Prefix khi đăng ký: /api/cashbook và /api/v1/cashbook.
// Middleware: mặc định dùng middleware nhân viên kế toán đang bảo vệ các route tài chính; đổi bằng CASHBOOK_MIDDLEWARE trong .env
// (nhiều middleware cách nhau bằng dấu |, ví dụ: App\Http\Middleware\FeeStaffToken|throttle:240,1)
$middleware = array_filter(explode('|', (string) env('CASHBOOK_MIDDLEWARE', 'App\Http\Middleware\FeeStaffToken')));

Route::middleware($middleware)->group(function () {
    Route::get('overview', [CashbookController::class, 'overview']);
    Route::get('lookups', [CashbookController::class, 'lookups']);
    Route::get('students', [CashbookController::class, 'students']);

    Route::get('ledger', [CashbookController::class, 'ledgerIndex']);
    Route::get('ledger/export', [CashbookController::class, 'ledgerExport']);

    Route::get('reports', [CashbookController::class, 'report']);
    Route::get('reports/export', [CashbookController::class, 'reportExport']);
    Route::get('budgets', [CashbookController::class, 'budgets']);
    Route::put('budgets', [CashbookController::class, 'saveBudgets']);
    Route::get('audit', [CashbookController::class, 'auditLog']);

    Route::get('accounts', [MasterController::class, 'accounts']);
    Route::post('accounts', [MasterController::class, 'storeAccount']);
    Route::put('accounts/{id}', [MasterController::class, 'updateAccount'])->whereNumber('id');
    Route::post('accounts/{id}/toggle', [MasterController::class, 'toggleAccount'])->whereNumber('id');
    Route::get('categories', [MasterController::class, 'categories']);
    Route::post('categories', [MasterController::class, 'storeCategory']);
    Route::put('categories/{id}', [MasterController::class, 'updateCategory'])->whereNumber('id');
    Route::delete('categories/{id}', [MasterController::class, 'destroyCategory'])->whereNumber('id');

    Route::get('vouchers', [VoucherController::class, 'index']);
    Route::get('vouchers/export', [VoucherController::class, 'export']);
    Route::post('vouchers', [VoucherController::class, 'store']);
    Route::get('vouchers/{id}', [VoucherController::class, 'show'])->whereNumber('id');
    Route::put('vouchers/{id}', [VoucherController::class, 'update'])->whereNumber('id');
    Route::delete('vouchers/{id}', [VoucherController::class, 'destroy'])->whereNumber('id');
    Route::post('vouchers/{id}/submit', [VoucherController::class, 'submit'])->whereNumber('id');
    Route::post('vouchers/{id}/approve', [VoucherController::class, 'approve'])->whereNumber('id');
    Route::post('vouchers/{id}/reject', [VoucherController::class, 'reject'])->whereNumber('id');
    Route::post('vouchers/{id}/void', [VoucherController::class, 'void'])->whereNumber('id');
    Route::post('vouchers/{id}/duplicate', [VoucherController::class, 'duplicate'])->whereNumber('id');

    Route::get('shifts', [ShiftController::class, 'index']);
    Route::post('shifts/open', [ShiftController::class, 'open']);
    Route::post('shifts/{id}/close', [ShiftController::class, 'close'])->whereNumber('id');
    Route::get('counts', [ShiftController::class, 'counts']);
    Route::post('counts', [ShiftController::class, 'storeCount']);
    Route::post('counts/{id}/adjust', [ShiftController::class, 'adjust'])->whereNumber('id');
    Route::get('reconcile', [ShiftController::class, 'reconcile']);

    Route::get('payments/pending', [ShiftController::class, 'pendingPayments']);
    Route::post('payments/confirm', [ShiftController::class, 'confirmPayments']);
    Route::post('payments/{id}/confirm', [ShiftController::class, 'confirmPayment'])->whereNumber('id');
    Route::post('payments/{id}/reject', [ShiftController::class, 'rejectPayment'])->whereNumber('id');
});
