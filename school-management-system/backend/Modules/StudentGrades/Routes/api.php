<?php

use Illuminate\Support\Facades\Route;
use Modules\GradeCenter\Middleware\GradeAccess;
use Modules\StudentGrades\Controllers\PortalController;
use Modules\StudentGrades\Controllers\StaffController;
use Modules\StudentGrades\Controllers\ToolsController;
use Modules\StudentGrades\Middleware\StudentAccess;

// Prefix do routes/api.php chính gắn: v1/hs/grade-center
Route::middleware(StudentAccess::class)->group(function () {
    Route::get('meta', [PortalController::class, 'meta']);
    Route::get('overview', [PortalController::class, 'overview']);
    Route::get('grades', [PortalController::class, 'grades']);
    Route::get('subject/{id}', [PortalController::class, 'subject'])->whereNumber('id');
    Route::get('compare', [PortalController::class, 'compare']);
    Route::get('export', [PortalController::class, 'export']);

    Route::get('goals', [ToolsController::class, 'goals']);
    Route::put('goals', [ToolsController::class, 'saveGoal']);
    Route::delete('goals/{id}', [ToolsController::class, 'deleteGoal'])->whereNumber('id');
    Route::post('simulate', [ToolsController::class, 'simulate']);

    Route::get('inquiries', [ToolsController::class, 'inquiries']);
    Route::post('inquiries', [ToolsController::class, 'createInquiry']);
    Route::post('inquiries/{id}/cancel', [ToolsController::class, 'cancelInquiry'])->whereNumber('id');

    Route::get('notifications', [ToolsController::class, 'notifications']);
    Route::post('notifications/read', [ToolsController::class, 'markRead']);
});

// Phía nhân viên (Giáo vụ / BGH / GVCN) xử lý thắc mắc của học sinh
Route::prefix('staff')->middleware(GradeAccess::class)->group(function () {
    Route::get('inquiries', [StaffController::class, 'index']);
    Route::put('inquiries/{id}', [StaffController::class, 'respond'])->whereNumber('id');
});
