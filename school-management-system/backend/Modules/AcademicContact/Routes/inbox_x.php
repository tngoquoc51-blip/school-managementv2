<?php

use App\Http\Middleware\StaffToken;
use Illuminate\Support\Facades\Route;
use Modules\AcademicContact\Controllers\ContactLinkController as L;

// Nạp từ backend/routes/api.php bằng:  require base_path('Modules/AcademicContact/Routes/inbox_x.php');
// Cố ý KHÔNG đặt tên api.php vì ModuleLoaderServiceProvider tự nạp mọi file Routes/api.php của các module.

// ===== Giáo vụ: liên kết tin nhắn liên hệ với học sinh / GVCN (/api/gv/website/inbox-x và /api/v1/gv/website/inbox-x) =====
foreach (['gv/website/inbox-x', 'v1/gv/website/inbox-x'] as $prefix) {
    Route::prefix($prefix)->middleware(StaffToken::class)->group(function () {
        Route::get('directory', [L::class, 'directory']);
        Route::get('students', [L::class, 'students']);
        Route::post('{id}/forward', [L::class, 'forward'])->whereNumber('id')->middleware('throttle:60,1');
        Route::post('{id}/link-student', [L::class, 'linkStudent'])->whereNumber('id')->middleware('throttle:60,1');
    });
}
