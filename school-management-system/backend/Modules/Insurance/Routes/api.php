<?php

use Illuminate\Support\Facades\Route;
use Modules\Accountant\Middleware\StaffTokenAuth;
use Modules\Insurance\Middleware\InsuranceAccess;
use Modules\Insurance\Controllers\InsuranceController as C;

/*
|--------------------------------------------------------------------------
| API Bảo hiểm y tế học sinh
| Tự động nạp bởi ModuleLoaderServiceProvider với prefix: /api/v1/insurance
|--------------------------------------------------------------------------
*/

$read  = StaffTokenAuth::class . ':read';   // kế toán, hiệu trưởng, hiệu phó, quản trị
$write = StaffTokenAuth::class . ':write';  // kế toán, quản trị

// ----------------------------- CHỈ ĐỌC -----------------------------
Route::middleware($read)->group(function () {
    Route::get('meta', [C::class, 'meta']);
    Route::get('classes', [C::class, 'classes']);
    Route::get('campaigns', [C::class, 'campaigns']);
    Route::get('stats', [C::class, 'stats']);

    Route::get('enrollments', [C::class, 'enrollments']);
    Route::get('enrollments/{id}', [C::class, 'showEnrollment'])->whereNumber('id');
    Route::get('students/search', [C::class, 'searchStudents']);
    Route::get('students/{id}/history', [C::class, 'studentHistory'])->whereNumber('id');

    Route::get('payments', [C::class, 'payments']);

    Route::get('submissions', [C::class, 'submissions']);
    Route::get('submissions/eligible', [C::class, 'eligible']);
    Route::get('submissions/{id}', [C::class, 'showSubmission'])->whereNumber('id');

    Route::get('cards', [C::class, 'cards']);
    Route::get('groups', [C::class, 'groups']);
    Route::get('logs', [C::class, 'logs']);
    Route::get('reminders/preview', [C::class, 'reminderPreview']);
    Route::get('export', [C::class, 'export']);
});

// ----------------------------- GHI DỮ LIỆU -----------------------------
Route::middleware($write)->group(function () {
    // đợt tham gia
    Route::post('campaigns', [C::class, 'saveCampaign']);
    Route::put('campaigns/{id}', [C::class, 'saveCampaign'])->whereNumber('id');
    Route::post('campaigns/{id}/status', [C::class, 'campaignStatus'])->whereNumber('id');
    Route::post('campaigns/{id}/generate', [C::class, 'generate'])->whereNumber('id');
    Route::post('campaigns/{id}/recalc', [C::class, 'recalc'])->whereNumber('id');

    // hồ sơ học sinh
    Route::post('enrollments/bulk', [C::class, 'bulkEnrollments']);
    Route::post('enrollments/bulk-hospital', [C::class, 'bulkHospital']);
    Route::post('enrollments/import-info', [C::class, 'importInfo']);
    Route::put('enrollments/{id}', [C::class, 'updateEnrollment'])->whereNumber('id');

    // thu tiền
    Route::post('payments', [C::class, 'collect']);
    Route::post('payments/{id}/cancel', [C::class, 'cancelPayment'])->whereNumber('id');

    // bảng kê nộp BHXH
    Route::post('submissions', [C::class, 'createSubmission']);
    Route::post('submissions/{id}/send', [C::class, 'sendSubmission'])->whereNumber('id');
    Route::post('submissions/{id}/confirm', [C::class, 'confirmSubmission'])->whereNumber('id');
    Route::delete('submissions/{id}', [C::class, 'deleteSubmission'])->whereNumber('id');
    Route::delete('submissions/{id}/items/{enrollmentId}', [C::class, 'removeFromSubmission'])->whereNumber('id')->whereNumber('enrollmentId');

    // thẻ BHYT
    Route::post('cards/issue', [C::class, 'issueCards']);
    Route::post('cards/handover', [C::class, 'handover']);

    // nhắc phụ huynh (đẩy sang module Nhắc nợ)
    Route::post('reminders', [C::class, 'remind']);

    // cấu hình
    Route::post('groups', [C::class, 'saveGroup']);
    Route::put('groups/{id}', [C::class, 'saveGroup'])->whereNumber('id');
    Route::patch('groups/{id}/toggle', [C::class, 'toggleGroup'])->whereNumber('id');
    Route::put('settings', [C::class, 'saveSettings']);
});
