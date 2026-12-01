<?php

use App\Http\Middleware\AdminAccess;
use Illuminate\Support\Facades\Route;
use Modules\AdminTimetable\Controllers\AdminTimetableController as A;

// Nạp từ backend/routes/api.php bằng:  require base_path('Modules/AdminTimetable/Routes/admin.php');
// Cố ý KHÔNG đặt tên api.php vì ModuleLoaderServiceProvider tự nạp mọi file Routes/api.php của các module.

// ===== Admin: Thời khóa biểu (/api/admin/timetable và /api/v1/admin/timetable) =====
foreach (['admin/timetable', 'v1/admin/timetable'] as $prefix) {
    Route::middleware(['auth:sanctum', AdminAccess::class])->prefix($prefix)->group(function () {
        Route::get('meta', [A::class, 'meta']);
        Route::get('overview', [A::class, 'overview']);
        Route::get('check', [A::class, 'check']);
        Route::get('activity', [A::class, 'activity']);
        Route::get('export', [A::class, 'export']);

        Route::get('class/{id}', [A::class, 'classGrid'])->whereNumber('id');
        Route::put('class/{id}', [A::class, 'saveClass'])->whereNumber('id')->middleware('throttle:60,1');

        Route::get('teachers', [A::class, 'teachers']);
        Route::get('teacher/{id}', [A::class, 'teacherGrid'])->whereNumber('id');

        Route::post('generate', [A::class, 'generate'])->middleware('throttle:20,1');

        Route::get('requests', [A::class, 'requests']);
        Route::post('requests/{id}/review', [A::class, 'review'])->whereNumber('id')->middleware('throttle:60,1');

        Route::put('periods', [A::class, 'savePeriods'])->middleware('throttle:20,1');
        Route::post('notify', [A::class, 'notify'])->middleware('throttle:20,1');
    });
}
