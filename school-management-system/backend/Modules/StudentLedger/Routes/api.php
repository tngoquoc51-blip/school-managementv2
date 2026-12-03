<?php

use Illuminate\Support\Facades\Route;
use Modules\StudentLedger\Controllers\LedgerController;

/*
 * LỊCH SỬ GIAO DỊCH (Học sinh) – /api/v1/hs/ledger/...
 * Dòng cần dán vào backend/routes/api.php (trước dòng Route::any('{aliasPath}', ...)):
 *
 *     Route::prefix('v1/hs/ledger')->middleware(StudentToken::class)->group(base_path('Modules/StudentLedger/Routes/api.php'));
 */
Route::controller(LedgerController::class)->group(function () {
    Route::get('overview', 'overview');
    Route::get('pulse', 'pulse');
    Route::get('statement', 'statement');
    Route::get('/', 'index');
    Route::get('{source}/{id}', 'show')->whereNumber('id');
    Route::put('{source}/{id}/note', 'note')->whereNumber('id')->middleware('throttle:60,1');
});
