
<?php

use Illuminate\Support\Facades\Route;
use App\Http\Middleware\AdminAccess;
use Modules\Dashboard\Controllers\{OverviewController, ClassController, StudentController, InsightController, SystemController};

// Tự động có tiền tố /api/v1/dashboard và auth:sanctum (đăng ký trong routes/api.php).
Route::middleware(AdminAccess::class)->group(function () {
    Route::get('meta',     [OverviewController::class, 'meta']);
    Route::get('overview', [OverviewController::class, 'overview']);
    Route::get('feed',     [OverviewController::class, 'feed']);
    Route::get('search',   [OverviewController::class, 'search']);

    Route::get('classes',      [ClassController::class, 'index']);
    Route::get('classes/{id}', [ClassController::class, 'show'])->whereNumber('id');

    Route::get('students',      [StudentController::class, 'index']);
    Route::get('students/{id}', [StudentController::class, 'show'])->whereNumber('id');
    Route::get('notes/{type}/{id}',  [StudentController::class, 'notes'])->whereNumber('id');
    Route::post('notes/{type}/{id}', [StudentController::class, 'addNote'])->whereNumber('id');
    Route::post('notes/{noteId}/pin', [StudentController::class, 'pinNote'])->whereNumber('noteId');
    Route::delete('notes/{noteId}',  [StudentController::class, 'deleteNote'])->whereNumber('noteId');

    Route::get('academic',   [InsightController::class, 'academic']);
    Route::get('attendance', [InsightController::class, 'attendance']);
    Route::get('finance',    [InsightController::class, 'finance']);
    Route::get('discipline', [InsightController::class, 'discipline']);

    Route::get('alerts',                 [SystemController::class, 'alerts']);
    Route::post('alerts/{src}/{id}/{do}', [SystemController::class, 'act'])->whereNumber('id');
    Route::get('health',    [SystemController::class, 'health']);
    Route::get('integrity', [SystemController::class, 'integrity']);
});
