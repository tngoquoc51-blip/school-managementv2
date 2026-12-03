<?php

use App\Http\Controllers\Api\HomeroomAttendanceController as HA;
use App\Http\Middleware\StaffToken;
use Illuminate\Support\Facades\Route;

/*
 * Module "Điểm danh lớp" của Giáo viên chủ nhiệm.
 * URL: /api/v1/teacher/homeroom/att/...   (và bản /api/teacher/homeroom/att/...)
 * Nạp từ routes/api.php bằng: require __DIR__ . '/homeroom_attendance.php';
 */
foreach (['teacher/homeroom/att', 'v1/teacher/homeroom/att'] as $haPrefix) {
    Route::prefix($haPrefix)->middleware(StaffToken::class)->group(function () {
        Route::get('overview', [HA::class, 'haOverview']);
        Route::get('day', [HA::class, 'haDay']);
        Route::post('mark', [HA::class, 'haMark'])->middleware('throttle:120,1');
        Route::post('mark-all', [HA::class, 'haMarkAll'])->middleware('throttle:60,1');
        Route::post('lock', [HA::class, 'haLock'])->middleware('throttle:60,1');
        Route::post('reopen', [HA::class, 'haReopen'])->middleware('throttle:30,1');

        Route::get('month', [HA::class, 'haMonth']);
        Route::get('students', [HA::class, 'haStudents']);
        Route::get('students/{id}', [HA::class, 'haStudent'])->whereNumber('id');

        Route::get('leaves', [HA::class, 'haLeaves']);
        Route::post('leaves/{id}/apply', [HA::class, 'haApplyLeave'])->whereNumber('id')->middleware('throttle:60,1');

        Route::get('alerts', [HA::class, 'haAlerts']);

        Route::get('cases', [HA::class, 'haCases']);
        Route::post('cases', [HA::class, 'haCaseStore'])->middleware('throttle:60,1');
        Route::put('cases/{id}', [HA::class, 'haCaseUpdate'])->whereNumber('id')->middleware('throttle:60,1');
        Route::delete('cases/{id}', [HA::class, 'haCaseDelete'])->whereNumber('id')->middleware('throttle:60,1');

        Route::post('notify', [HA::class, 'haNotify'])->middleware('throttle:60,1');

        Route::get('settings', [HA::class, 'haSettingsShow']);
        Route::put('settings', [HA::class, 'haSettingsSave']);
        Route::get('logs', [HA::class, 'haLogs']);
        Route::get('export', [HA::class, 'haExport'])->middleware('throttle:20,1');
    });
}
