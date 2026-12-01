<?php

use Illuminate\Support\Facades\Route;
use Modules\Statistics\Controllers\{ReportExportController, StatisticsController};
use Modules\Statistics\Middleware\ReportAccess;

// Prefix tự động: /api/(v1/)statistics  — đã có auth:sanctum từ ModuleLoader
Route::middleware(ReportAccess::class)->group(function () {
    Route::get('meta', [StatisticsController::class, 'meta']);
    Route::get('overview', [StatisticsController::class, 'overview']);
    Route::get('students', [StatisticsController::class, 'students']);
    Route::get('students/class/{id}', [StatisticsController::class, 'classDetail']);
    Route::get('academic', [StatisticsController::class, 'academic']);
    Route::get('attendance', [StatisticsController::class, 'attendance']);
    Route::get('finance', [StatisticsController::class, 'finance']);
    Route::get('teachers', [StatisticsController::class, 'teachers']);

    Route::get('export-types', [ReportExportController::class, 'types']);
    Route::get('export/{type}', [ReportExportController::class, 'export']);
    Route::get('export-logs', [ReportExportController::class, 'logs']);
    Route::get('saved', [ReportExportController::class, 'saved']);
    Route::post('saved', [ReportExportController::class, 'saveFilter']);
    Route::delete('saved/{id}', [ReportExportController::class, 'deleteSaved']);
});
