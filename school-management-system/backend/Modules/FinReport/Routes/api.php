<?php
// Đặt tại: backend/Modules/FinReport/Routes/api.php
// Đăng ký trong backend/routes/api.php:
//   Route::prefix('v1/finreport')->middleware(\App\Http\Middleware\FeeStaffToken::class)
//       ->group(base_path('Modules/FinReport/Routes/api.php'));

use Illuminate\Support\Facades\Route;
use Modules\FinReport\Controllers\FinReportController as C;

Route::get('meta',                [C::class, 'meta']);
Route::get('overview',            [C::class, 'overview']);
Route::get('fees',                [C::class, 'fees']);
Route::get('classes',             [C::class, 'classes']);
Route::get('students',            [C::class, 'students']);
Route::get('students/{id}',       [C::class, 'student'])->whereNumber('id');
Route::get('debt',                [C::class, 'debt']);
Route::get('cashflow',            [C::class, 'cashflow']);
Route::get('transactions',        [C::class, 'transactions']);
Route::get('export/{type}',       [C::class, 'export']);

Route::get('saved',               [C::class, 'saved']);
Route::post('saved',              [C::class, 'save']);
Route::delete('saved/{id}',       [C::class, 'destroy'])->whereNumber('id');
