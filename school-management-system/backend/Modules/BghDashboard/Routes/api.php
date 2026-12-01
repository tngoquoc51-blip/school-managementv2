<?php

use Illuminate\Support\Facades\Route;
use Modules\BghDashboard\Controllers\BghController;
use Modules\Dashboard\Controllers\{OverviewController, ClassController, StudentController, InsightController};

// Tiền tố /api/gv/bgh-dash và middleware NoticeAccess (Hiệu trưởng / Phó hiệu trưởng / Quản trị) – khai báo trong routes/api.php.
// Chỉ ĐỌC dữ liệu; việc duyệt đơn dùng lại API phê duyệt sẵn có (/api/gv/approvals/{id}/decide).
Route::get('meta',   [OverviewController::class, 'meta']);
Route::get('search', [OverviewController::class, 'search']);

Route::get('overview', [BghController::class, 'overview']);
Route::get('feed',     [BghController::class, 'feed']);
Route::get('approvals',      [BghController::class, 'approvals']);
Route::get('approvals/{id}', [BghController::class, 'approval'])->whereNumber('id');
Route::get('teachers',       [BghController::class, 'teachers']);
Route::get('teachers/{id}',  [BghController::class, 'teacher'])->whereNumber('id');
Route::get('operations',     [BghController::class, 'operations']);

Route::get('classes',      [ClassController::class, 'index']);
Route::get('classes/{id}', [ClassController::class, 'show'])->whereNumber('id');
Route::get('students',      [StudentController::class, 'index']);
Route::get('students/{id}', [StudentController::class, 'show'])->whereNumber('id');
Route::get('academic',   [InsightController::class, 'academic']);
Route::get('attendance', [InsightController::class, 'attendance']);
Route::get('finance',    [InsightController::class, 'finance']);
Route::get('discipline', [InsightController::class, 'discipline']);
