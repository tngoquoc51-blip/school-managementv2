<?php

use App\Http\Middleware\StaffToken;
use Illuminate\Support\Facades\Route;
use Modules\HrContact\Controllers\HomeroomContactController as H;

// Nạp từ backend/routes/api.php bằng:  require base_path('Modules/HrContact/Routes/homeroom.php');
// Cố ý KHÔNG đặt tên api.php vì ModuleLoaderServiceProvider tự nạp mọi file Routes/api.php của các module.

// ===== GVCN: tin nhắn liên hệ được Giáo vụ chuyển (/api/v1/gv/homeroom/contact) =====
Route::prefix('v1/gv/homeroom/contact')->middleware(StaffToken::class)->group(function () {
    Route::get('/', [H::class, 'index']);
    Route::get('{id}', [H::class, 'show'])->whereNumber('id');
    Route::post('{id}/reply', [H::class, 'reply'])->whereNumber('id')->middleware('throttle:60,1');
    Route::post('{id}/note', [H::class, 'note'])->whereNumber('id')->middleware('throttle:60,1');
    Route::post('{id}/return', [H::class, 'giveBack'])->whereNumber('id')->middleware('throttle:30,1');
});
