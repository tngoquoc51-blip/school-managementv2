<?php
// Đặt tại: backend/Modules/StudentSubjects/Routes/api.php
// Đăng ký trong backend/routes/api.php (TRƯỚC route alias '{aliasPath}'):
//   Route::prefix('v1/hs/subjects')->middleware(StudentToken::class)
//       ->group(base_path('Modules/StudentSubjects/Routes/api.php'));

use Illuminate\Support\Facades\Route;
use Modules\StudentSubjects\Controllers\SubjectController as C;

Route::get('overview',          [C::class, 'overview']);
Route::get('export',            [C::class, 'export']);
Route::post('goals',            [C::class, 'setGoal'])->middleware('throttle:60,1');
Route::delete('goals',          [C::class, 'deleteGoal']);
Route::post('notes',            [C::class, 'addNote'])->middleware('throttle:60,1');
Route::delete('notes/{id}',     [C::class, 'deleteNote'])->whereNumber('id');
Route::post('reviews',          [C::class, 'createReview'])->middleware('throttle:20,1');
Route::delete('reviews/{id}',   [C::class, 'cancelReview'])->whereNumber('id');
Route::get('{subjectId}',       [C::class, 'detail'])->whereNumber('subjectId');
