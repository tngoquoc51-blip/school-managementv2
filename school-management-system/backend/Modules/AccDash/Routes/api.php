<?php

use Illuminate\Support\Facades\Route;
use Modules\AccDash\Controllers\DebtController;
use Modules\AccDash\Controllers\OverviewController;
use Modules\AccDash\Controllers\PaymentController;
use Modules\AccDash\Controllers\PeriodController;
use Modules\AccDash\Middleware\AccAccess;

// Prefix tự động: /api/v1/accdash  (ModuleLoaderServiceProvider)
Route::middleware(AccAccess::class)->group(function () {
    Route::get('me', [OverviewController::class, 'profile']);
    Route::get('lookups', [OverviewController::class, 'lookups']);
    Route::get('overview', [OverviewController::class, 'overview']);
    Route::get('classes', [OverviewController::class, 'classes']);
    Route::get('logs', [OverviewController::class, 'logs']);
    Route::get('settings', [OverviewController::class, 'settings']);
    Route::put('settings', [OverviewController::class, 'saveSettings']);

    Route::get('debts', [DebtController::class, 'index']);
    Route::get('debts/export', [DebtController::class, 'export']);
    Route::get('students/search', [DebtController::class, 'searchStudents']);
    Route::get('students/{id}', [DebtController::class, 'student'])->whereNumber('id');
    Route::post('reminders', [DebtController::class, 'remind']);
    Route::get('reminders', [DebtController::class, 'reminders']);

    Route::get('payments', [PaymentController::class, 'index']);
    Route::get('payments/export', [PaymentController::class, 'export']);
    Route::post('payments', [PaymentController::class, 'store']);
    Route::post('payments/bulk-confirm', [PaymentController::class, 'bulkConfirm']);
    Route::get('payments/{id}', [PaymentController::class, 'show'])->whereNumber('id');
    Route::post('payments/{id}/confirm', [PaymentController::class, 'confirm'])->whereNumber('id');
    Route::post('payments/{id}/reject', [PaymentController::class, 'reject'])->whereNumber('id');
    Route::post('payments/{id}/void', [PaymentController::class, 'void'])->whereNumber('id');

    Route::get('invoices', [PaymentController::class, 'invoices']);
    Route::get('invoices/{id}', [PaymentController::class, 'invoice'])->whereNumber('id');
    Route::get('disputes', [PaymentController::class, 'disputes']);
    Route::post('disputes/{id}/reply', [PaymentController::class, 'reply'])->whereNumber('id');

    Route::get('periods', [PeriodController::class, 'index']);
    Route::post('periods/{id}/extend', [PeriodController::class, 'extend'])->whereNumber('id');
    Route::get('waivers', [PeriodController::class, 'waivers']);
    Route::post('waivers', [PeriodController::class, 'storeWaiver']);
    Route::delete('waivers/{id}', [PeriodController::class, 'destroyWaiver'])->whereNumber('id');

    Route::get('cashbook', [PeriodController::class, 'cashbook']);
    Route::post('cashbook/close', [PeriodController::class, 'close']);
    Route::get('report', [PeriodController::class, 'report']);
    Route::get('report/export', [PeriodController::class, 'exportReport']);
});
