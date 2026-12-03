<?php
// backend/routes/student_schedule.php  – Lịch học học sinh (/api/student/sl/*)
// Thêm vào backend/routes/api.php, TRƯỚC dòng Route::any('{aliasPath}' :
//     require base_path('routes/student_schedule.php');
use App\Http\Controllers\Api\StudentScheduleController;
use Illuminate\Support\Facades\Route;

Route::prefix('student/sl')->controller(StudentScheduleController::class)->group(function () {
    Route::get('meta', 'meta');
    Route::get('today', 'today');
    Route::get('week', 'week');
    Route::get('month', 'month');
    Route::get('day', 'day');
    Route::get('lesson', 'lesson');
    Route::get('classmates', 'classmates');
    Route::get('subjects', 'subjects');
    Route::get('exams', 'exams2');
    Route::get('attendance', 'attendance');
    Route::get('export', 'export');
    Route::get('leaves', 'leaves');
    Route::post('leaves', 'leaveStore')->middleware('throttle:20,1');
    Route::post('leaves/{id}/cancel', 'leaveCancel')->whereNumber('id');
    Route::get('homework', 'homework');
    Route::post('homework/{id}/toggle', 'homeworkToggle')->whereNumber('id');
    Route::get('notes', 'notes');
    Route::post('notes', 'noteStore')->middleware('throttle:60,1');
    Route::put('notes/{id}', 'noteUpdate')->whereNumber('id');
    Route::post('notes/{id}/toggle', 'noteToggle')->whereNumber('id');
    Route::delete('notes/{id}', 'noteDelete')->whereNumber('id');
    Route::get('prefs', 'prefs');
    Route::put('prefs', 'prefsSave');
    Route::get('reports', 'reports');
    Route::post('reports', 'reportStore')->middleware('throttle:20,1');
});
