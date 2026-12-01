<?php

use App\Http\Middleware\AdminAccess;
use App\Http\Middleware\StaffToken;
use Illuminate\Support\Facades\Route;
use Modules\AdminExam\Controllers\AdminExamController as A;
use Modules\AdminExam\Controllers\TeacherExamViewController as T;

// Nạp từ backend/routes/api.php bằng:  require base_path('Modules/AdminExam/Routes/admin.php');
// Cố ý KHÔNG đặt tên api.php vì ModuleLoaderServiceProvider tự nạp mọi file Routes/api.php của các module.

// ===== Admin: Lịch thi & Kiểm tra (/api/admin/exams và /api/v1/admin/exams) =====
foreach (['admin/exams', 'v1/admin/exams'] as $prefix) {
    Route::middleware(['auth:sanctum', AdminAccess::class])->prefix($prefix)->group(function () {
        Route::get('meta', [A::class, 'meta']);
        Route::get('overview', [A::class, 'overview']);
        Route::get('activity', [A::class, 'activity']);
        Route::get('calendar', [A::class, 'calendar']);
        Route::get('tests', [A::class, 'tests']);

        // Kỳ thi
        Route::get('periods', [A::class, 'periods']);
        Route::post('periods', [A::class, 'storePeriod'])->middleware('throttle:60,1');
        Route::put('periods/{id}', [A::class, 'updatePeriod'])->whereNumber('id');
        Route::delete('periods/{id}', [A::class, 'destroyPeriod'])->whereNumber('id');
        Route::post('periods/{id}/status', [A::class, 'status'])->whereNumber('id')->middleware('throttle:60,1');
        Route::post('periods/{id}/notify', [A::class, 'notify'])->whereNumber('id')->middleware('throttle:20,1');

        // Lịch thi theo kỳ
        Route::get('periods/{id}/schedule', [A::class, 'schedule'])->whereNumber('id');
        Route::post('periods/{id}/schedule', [A::class, 'saveSchedule'])->whereNumber('id');
        Route::post('periods/{id}/schedule/copy', [A::class, 'copySchedule'])->whereNumber('id');
        Route::get('periods/{id}/export', [A::class, 'export'])->whereNumber('id');
        Route::get('periods/{id}/conflicts', [A::class, 'conflicts'])->whereNumber('id');
        Route::post('periods/{id}/assignments/auto', [A::class, 'autoAssign'])->whereNumber('id')->middleware('throttle:20,1');
        Route::delete('schedule/{id}', [A::class, 'destroySchedule'])->whereNumber('id');

        // Phòng thi & giám thị
        Route::get('schedule/{id}/assignments', [A::class, 'assignments'])->whereNumber('id');
        Route::put('schedule/{id}/assignments/{classId}', [A::class, 'saveAssignment'])->whereNumber(['id', 'classId']);
        Route::delete('schedule/{id}/assignments/{classId}', [A::class, 'clearAssignment'])->whereNumber(['id', 'classId']);
    });
}

// ===== Giáo viên (StaffToken): xem lịch thi lớp chủ nhiệm & lịch coi thi — chỉ đọc =====
Route::prefix('v1/gv/homeroom/exams')->middleware(StaffToken::class)->group(function () {
    Route::get('/', [T::class, 'homeroom']);
});
Route::prefix('v1/gv/teacher/exams/duties')->middleware(StaffToken::class)->group(function () {
    Route::get('/', [T::class, 'duties']);
});
