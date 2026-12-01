<?php

use Illuminate\Support\Facades\Route;
use App\Http\Controllers\Api\ClassHubController;

/*
 * GIÁO VỤ – QUẢN LÝ LỚP (/academic/classes) → /api/gv/cls/...
 * Phân quyền ngay trong controller (Giáo vụ, Hiệu trưởng, Phó hiệu trưởng, Quản trị), nên không cần middleware thêm.
 * Lưu file này vào backend\routes\academic_classes.php và thêm vào routes/api.php, TRƯỚC dòng Route::any('{aliasPath}' :
 *     require base_path('routes/academic_classes.php');
 */
Route::prefix('gv/cls')->controller(ClassHubController::class)->group(function () {
    Route::get('meta', 'meta');
    Route::get('overview', 'overview');
    Route::get('teachers', 'teachers');
    Route::get('pool', 'pool');
    Route::get('students', 'students');
    Route::get('history', 'history');
    Route::get('report', 'report');
    Route::put('settings', 'settingsSave');
    Route::post('move', 'move');

    Route::get('classes', 'index');
    Route::post('classes', 'store');
    Route::get('classes/{id}', 'show')->whereNumber('id');
    Route::put('classes/{id}', 'update')->whereNumber('id');
    Route::delete('classes/{id}', 'destroy')->whereNumber('id');
    Route::post('classes/{id}/homeroom', 'homeroom')->whereNumber('id');
    Route::post('classes/{id}/officers', 'officers')->whereNumber('id');
    Route::post('classes/{id}/groups', 'groups')->whereNumber('id');
    Route::post('classes/{id}/subjects', 'subjects')->whereNumber('id');
    Route::post('classes/{id}/notes', 'noteSave')->whereNumber('id');
    Route::put('classes/{id}/notes/{nid}', 'noteSave')->whereNumber(['id', 'nid']);
    Route::delete('classes/{id}/notes/{nid}', 'noteDelete')->whereNumber(['id', 'nid']);
});
