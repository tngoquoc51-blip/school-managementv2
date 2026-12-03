<?php

use Illuminate\Support\Facades\Route;
use Modules\StudentWallet\Controllers\WalletController;

/*
 * Các route CẦN đăng nhập học sinh. Dán dòng sau BÊN TRONG nhóm route /hs (cùng nhóm đang chứa wallet/balance):
 *   require base_path('Modules/StudentWallet/Routes/api.php');
 */
Route::controller(WalletController::class)->group(function () {
    Route::get('wallet/summary', 'summary');
    Route::get('wallet/ledger', 'ledger');
    Route::get('wallet/tx/{id}', 'receipt')->whereNumber('id');
    Route::post('wallet/topup', 'topup')->middleware('throttle:12,1');
    Route::get('wallet/orders/{ref}', 'checkOrder')->where('ref', '[A-Za-z0-9_\-]+');
    Route::post('wallet/orders/{ref}/cancel', 'cancelOrder')->where('ref', '[A-Za-z0-9_\-]+');
    Route::get('wallet/invoices', 'invoices');
    Route::post('wallet/pay', 'payInvoice')->middleware('throttle:20,1');
});
