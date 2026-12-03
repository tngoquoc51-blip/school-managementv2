<?php

use Illuminate\Support\Facades\Route;
use Modules\StudentWallet\Controllers\GatewayCallbackController;

/*
 * Route CÔNG KHAI cho MoMo/VNPay gọi về (không có đăng nhập, nhưng luôn kiểm tra chữ ký).
 * Trong routes/api.php, thay 2 dòng cũ (wallet/momo/ipn và wallet/vnpay/return) bằng đúng 1 dòng, đặt ở cùng nhóm route:
 *   require base_path('Modules/StudentWallet/Routes/public.php');
 */
Route::controller(GatewayCallbackController::class)->group(function () {
    Route::post('wallet/momo/ipn', 'momoIpn')->middleware('throttle:120,1');
    Route::get('wallet/vnpay/return', 'vnpayReturn')->middleware('throttle:120,1');
    Route::get('wallet/vnpay/ipn', 'vnpayIpn')->middleware('throttle:120,1');
});
