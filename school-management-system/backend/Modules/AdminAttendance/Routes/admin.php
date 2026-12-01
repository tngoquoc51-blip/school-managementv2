<?php

use App\Http\Controllers\Api\GvAttendanceController as G;
use App\Http\Middleware\AdminAccess;
use Illuminate\Support\Facades\Route;
use Modules\AdminAttendance\Controllers\AdminAttendanceController as A;
use Modules\AdminAttendance\Middleware\AdminAsStaff;

// Nạp từ backend/routes/api.php bằng:  require base_path('Modules/AdminAttendance/Routes/admin.php');
// Cố ý KHÔNG đặt tên api.php vì ModuleLoaderServiceProvider tự nạp mọi file Routes/api.php của các module.

// ===== Admin: Điểm danh & Chuyên cần (/api/admin/attendance và /api/v1/admin/attendance) =====
foreach (['admin/attendance', 'v1/admin/attendance'] as $prefix) {
    Route::middleware(['auth:sanctum', AdminAccess::class, AdminAsStaff::class])->prefix($prefix)->group(function () {
        // Dùng chung nghiệp vụ với cổng Ban giám hiệu
        Route::get('meta', [G::class, 'meta']);
        Route::get('overview', [G::class, 'overview']);
        Route::get('day', [G::class, 'day']);
        Route::post('mark', [G::class, 'mark'])->middleware('throttle:60,1');
        Route::post('day/clear', [G::class, 'dayClear'])->middleware('throttle:30,1');
        Route::get('classes', [G::class, 'classesIndex']);
        Route::get('students/lookup', [G::class, 'studentLookup']);
        Route::get('students', [G::class, 'studentsIndex']);
        Route::get('students/{id}', [G::class, 'studentShow'])->whereNumber('id');
        Route::get('leaves', [G::class, 'leavesIndex']);
        Route::post('leaves', [G::class, 'leaveStore'])->middleware('throttle:60,1');
        Route::post('leaves/{id}/action', [G::class, 'leaveAction'])->whereNumber('id')->middleware('throttle:60,1');
        Route::get('lessons', [G::class, 'lessonsIndex']);
        Route::post('lessons/reopen', [G::class, 'lessonReopen'])->middleware('throttle:60,1');
        Route::get('alerts', [G::class, 'alerts']);
        Route::get('cases', [G::class, 'casesIndex']);
        Route::post('cases', [G::class, 'caseStore'])->middleware('throttle:60,1');
        Route::put('cases/{id}', [G::class, 'caseUpdate'])->whereNumber('id');
        Route::get('report', [G::class, 'report']);
        Route::get('history', [G::class, 'history']);
        Route::get('settings', [G::class, 'settingsGet']);
        Route::put('settings', [G::class, 'settingsUpdate']);

        // Riêng cho Admin
        Route::get('homeroom', [A::class, 'homeroom']);
        Route::get('heatmap', [A::class, 'heatmap']);
        Route::post('remind', [A::class, 'remind'])->middleware('throttle:20,1');
    });
}
