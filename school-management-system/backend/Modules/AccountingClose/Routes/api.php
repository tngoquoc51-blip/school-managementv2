<?php

use Illuminate\Support\Facades\Route;
use Modules\AccountingClose\Controllers\ClosingController;

// Tiền tố /api/kt/closing và middleware FeeStaffToken – khai báo trong routes/api.php.
Route::get('overview', [ClosingController::class, 'overview']);
Route::get('settings', [ClosingController::class, 'settings']);
Route::put('settings', [ClosingController::class, 'updateSettings']);
Route::get('log', [ClosingController::class, 'log']);
Route::get('adjustments', [ClosingController::class, 'adjustments']);
Route::post('adjustments', [ClosingController::class, 'storeAdjustment'])->middleware('throttle:60,1');
Route::post('adjustments/{id}/void', [ClosingController::class, 'voidAdjustment'])->whereNumber('id');
Route::get('periods/{code}', [ClosingController::class, 'show'])->where('code', '\d{4}-\d{2}');
Route::get('periods/{code}/payments', [ClosingController::class, 'payments'])->where('code', '\d{4}-\d{2}');
Route::get('periods/{code}/verify', [ClosingController::class, 'verify'])->where('code', '\d{4}-\d{2}');
Route::post('periods/{code}/close', [ClosingController::class, 'close'])->where('code', '\d{4}-\d{2}')->middleware('throttle:20,1');
Route::post('periods/{code}/reopen', [ClosingController::class, 'reopen'])->where('code', '\d{4}-\d{2}')->middleware('throttle:20,1');
