<?php

use Illuminate\Support\Facades\Route;
use Modules\BghClasses\Controllers\BghClassController as C;

/*
|--------------------------------------------------------------------------
| API Lớp học của Ban Giám hiệu  ->  /api/v1/bgh/classes/...
| Nạp từ routes/api.php (đã bọc middleware NoticeAccess: Hiệu trưởng / Phó hiệu trưởng / Quản trị).
|--------------------------------------------------------------------------
*/

// ----------------------------- ĐỌC -----------------------------
Route::get('meta', [C::class, 'meta']);
Route::get('pulse', [C::class, 'pulse']);
Route::get('overview', [C::class, 'overview']);
Route::get('teachers', [C::class, 'teachers']);
Route::get('transfers', [C::class, 'transfers']);
Route::get('notes', [C::class, 'notes']);
Route::get('logs', [C::class, 'logs']);
Route::get('export', [C::class, 'export']);
Route::get('/', [C::class, 'classes']);
Route::get('{id}', [C::class, 'show'])->whereNumber('id');
Route::get('{id}/students', [C::class, 'students'])->whereNumber('id');

// ----------------------------- GHI -----------------------------
Route::post('/', [C::class, 'store']);
Route::put('{id}', [C::class, 'update'])->whereNumber('id');
Route::post('{id}/status', [C::class, 'status'])->whereNumber('id');
Route::delete('{id}', [C::class, 'destroy'])->whereNumber('id');
Route::post('{id}/homeroom', [C::class, 'homeroom'])->whereNumber('id');
Route::put('{id}/subjects/{subjectId}', [C::class, 'subjectTeacher'])->whereNumber('id')->whereNumber('subjectId');
Route::post('transfer', [C::class, 'transfer']);

Route::post('{id}/notes', [C::class, 'addNote'])->whereNumber('id');
Route::post('notes/{id}/status', [C::class, 'noteStatus'])->whereNumber('id');
Route::delete('notes/{id}', [C::class, 'deleteNote'])->whereNumber('id');

Route::put('{id}/flag', [C::class, 'setFlag'])->whereNumber('id');
Route::delete('{id}/flag', [C::class, 'clearFlag'])->whereNumber('id');

Route::put('settings', [C::class, 'saveSettings']);
