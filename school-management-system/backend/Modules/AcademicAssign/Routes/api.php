<?php
// Đặt tại: backend/Modules/AcademicAssign/Routes/api.php
// Đăng ký trong backend/routes/api.php (TRƯỚC route alias '{aliasPath}'):
//   Route::prefix('gv/assign')->middleware(StaffToken::class)
//       ->group(base_path('Modules/AcademicAssign/Routes/api.php'));

use Illuminate\Support\Facades\Route;
use Modules\AcademicAssign\Controllers\AssignController as C;

Route::get('meta',                      [C::class, 'meta']);
Route::get('overview',                  [C::class, 'overview']);
Route::get('matrix',                    [C::class, 'matrix']);
Route::get('classes/{id}',              [C::class, 'classDetail'])->whereNumber('id');
Route::get('teachers',                  [C::class, 'teachers']);
Route::get('teachers/{id}',             [C::class, 'teacherDetail'])->whereNumber('id');
Route::get('candidates/{csId}',         [C::class, 'candidates'])->whereNumber('csId');
Route::get('suggest',                   [C::class, 'suggest']);
Route::get('conflicts',                 [C::class, 'conflicts']);
Route::get('history',                   [C::class, 'history']);
Route::get('export/{type}',             [C::class, 'export']);

Route::post('reassign',                 [C::class, 'reassign'])->middleware('throttle:120,1');
Route::post('bulk',                     [C::class, 'bulk'])->middleware('throttle:30,1');
Route::post('swap',                     [C::class, 'swap'])->middleware('throttle:60,1');
Route::post('suggest/apply',            [C::class, 'applySuggestions'])->middleware('throttle:20,1');
Route::post('subjects',                 [C::class, 'addSubject'])->middleware('throttle:60,1');
Route::delete('subjects/{csId}',        [C::class, 'removeSubject'])->whereNumber('csId');
Route::post('history/{id}/undo',        [C::class, 'undo'])->whereNumber('id')->middleware('throttle:60,1');
