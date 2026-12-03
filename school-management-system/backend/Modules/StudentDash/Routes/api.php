<?php

use Illuminate\Support\Facades\Route;
use Modules\StudentDash\Controllers\HomeController;
use Modules\StudentDash\Controllers\PlannerController;

/*
|--------------------------------------------------------------------------
| Trang chủ Cổng Học sinh  →  /api/v1/hs/home/...
| Đăng ký trong routes/api.php kèm middleware StudentToken (học sinh chỉ truy cập dữ liệu của chính mình).
|--------------------------------------------------------------------------
*/
Route::get('dashboard', [HomeController::class, 'dashboard']);
Route::get('subjects', [PlannerController::class, 'subjects']);
Route::get('subjects/{id}', [HomeController::class, 'subject'])->whereNumber('id');

Route::post('goals', [PlannerController::class, 'saveGoal'])->middleware('throttle:60,1');
Route::delete('goals/{id}', [PlannerController::class, 'deleteGoal'])->whereNumber('id');

Route::get('todos', [PlannerController::class, 'todos']);
Route::post('todos', [PlannerController::class, 'storeTodo'])->middleware('throttle:60,1');
Route::put('todos/{id}', [PlannerController::class, 'updateTodo'])->whereNumber('id');
Route::post('todos/{id}/done', [PlannerController::class, 'doneTodo'])->whereNumber('id');
Route::post('todos/{id}/reopen', [PlannerController::class, 'reopenTodo'])->whereNumber('id');
Route::delete('todos/{id}', [PlannerController::class, 'deleteTodo'])->whereNumber('id');

Route::post('study', [PlannerController::class, 'addStudy'])->middleware('throttle:60,1');
Route::delete('study/{id}', [PlannerController::class, 'deleteStudy'])->whereNumber('id');
