
<?php

use Illuminate\Support\Facades\Route;
use Modules\Payroll\Controllers\InputController;
use Modules\Payroll\Controllers\OverviewController;
use Modules\Payroll\Controllers\PeriodController;
use Modules\Payroll\Controllers\ReportController;
use Modules\Payroll\Controllers\StaffController;
use Modules\Payroll\Middleware\PayAccess;

/*
 | Lương & Phụ cấp — /api/v1/payroll/...  (ModuleLoaderServiceProvider tự nạp với prefix api/v1/payroll)
 | Đọc: kế toán, hiệu trưởng, phó hiệu trưởng, quản trị. Ghi: kế toán, hiệu trưởng, quản trị. Duyệt: hiệu trưởng, quản trị.
 */
Route::middleware(PayAccess::class)->group(function () {
    Route::get('me', [OverviewController::class, 'profile']);
    Route::get('lookups', [OverviewController::class, 'lookups']);
    Route::get('overview', [OverviewController::class, 'overview']);
    Route::get('logs', [OverviewController::class, 'logs']);
    Route::get('settings', [OverviewController::class, 'settings']);
    Route::put('settings', [OverviewController::class, 'saveSettings']);

    Route::get('staff', [StaffController::class, 'index']);
    Route::post('staff/sync', [StaffController::class, 'sync']);
    Route::post('staff/verify', [StaffController::class, 'verify']);
    Route::get('staff/{id}', [StaffController::class, 'show'])->whereNumber('id');
    Route::put('staff/{id}', [StaffController::class, 'update'])->whereNumber('id');
    Route::get('teaching', [StaffController::class, 'teaching']);

    Route::get('allowance-types', [StaffController::class, 'types']);
    Route::post('allowance-types', [StaffController::class, 'storeType']);
    Route::put('allowance-types/{id}', [StaffController::class, 'updateType'])->whereNumber('id');
    Route::delete('allowance-types/{id}', [StaffController::class, 'destroyType'])->whereNumber('id');

    Route::get('periods', [PeriodController::class, 'index']);
    Route::post('periods', [PeriodController::class, 'store']);
    Route::delete('periods/{id}', [PeriodController::class, 'destroy'])->whereNumber('id');
    Route::post('periods/{id}/calculate', [PeriodController::class, 'calculate'])->whereNumber('id');
    Route::post('periods/{id}/approve', [PeriodController::class, 'approve'])->whereNumber('id');
    Route::post('periods/{id}/reopen', [PeriodController::class, 'reopen'])->whereNumber('id');
    Route::post('periods/{id}/pay', [PeriodController::class, 'payAll'])->whereNumber('id');
    Route::get('periods/{id}/slips', [PeriodController::class, 'slips'])->whereNumber('id');
    Route::get('periods/{id}/export', [PeriodController::class, 'export'])->whereNumber('id');
    Route::get('slips/{id}', [PeriodController::class, 'slip'])->whereNumber('id');
    Route::post('slips/{id}/pay', [PeriodController::class, 'paySlip'])->whereNumber('id');

    Route::get('adjustments', [InputController::class, 'adjustments']);
    Route::post('adjustments', [InputController::class, 'storeAdjustment']);
    Route::delete('adjustments/{id}', [InputController::class, 'destroyAdjustment'])->whereNumber('id');
    Route::get('timekeeping', [InputController::class, 'timekeeping']);
    Route::put('timekeeping', [InputController::class, 'saveTimekeeping']);

    Route::get('report', [ReportController::class, 'report']);
    Route::get('report/export', [ReportController::class, 'export']);
});
