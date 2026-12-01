<?php
// Đặt tại: backend/Modules/Finance/Routes/api.php   (THAY toàn bộ nội dung file cũ)
//
// File này được nạp từ backend/routes/api.php bằng:
//   Route::prefix('v1/finance')->middleware(FeeStaffToken::class)->group(base_path('Modules/Finance/Routes/api.php'));
// nên mọi đường dẫn bên dưới nằm dưới /api/v1/finance/... và đã có middleware đăng nhập của kế toán (FeeStaffToken).

use Illuminate\Support\Facades\Route;
use Modules\Finance\Controllers\InvoiceController as I;
use Modules\Finance\Controllers\StudentFinanceActionsController as A;
use Modules\Finance\Controllers\StudentFinanceController as S;

// ---------------------------------------------------------------------------
// Hồ sơ tài chính học sinh – /api/v1/finance/student-finance/...
// ---------------------------------------------------------------------------
Route::prefix('student-finance')->group(function () {
    // --- Các route tĩnh phải đặt TRƯỚC route động {code} ---
    Route::get('meta',     [S::class, 'meta']);
    Route::get('overview', [S::class, 'overview']);
    Route::get('export',   [S::class, 'export']);
    Route::get('/',        [S::class, 'index']);

    Route::get('payments',                    [A::class, 'payments']);
    Route::get('payments/{id}/receipt',       [A::class, 'receipt'])->whereNumber('id');
    Route::post('payments/{id}/confirm',      [A::class, 'confirm'])->whereNumber('id');
    Route::post('payments/{id}/reject',       [A::class, 'reject'])->whereNumber('id');
    Route::post('payments/{id}/void',         [A::class, 'void'])->whereNumber('id');
    Route::get('print/school',                [A::class, 'school']);

    Route::post('invoices/{id}/cancel',       [A::class, 'cancelInvoice'])->whereNumber('id');
    Route::post('invoices/{id}/adjust',       [A::class, 'adjustInvoice'])->whereNumber('id');

    Route::get('reminders/candidates',        [A::class, 'candidates']);
    Route::get('reminders/batches',           [A::class, 'batches']);
    Route::post('reminders/preview',          [A::class, 'previewReminder']);
    Route::post('reminders/bulk',             [A::class, 'bulkReminders']);
    Route::post('reminders/batches/{id}/send',   [A::class, 'sendBatch'])->whereNumber('id');
    Route::post('reminders/batches/{id}/cancel', [A::class, 'cancelBatch'])->whereNumber('id');

    Route::patch('notes/{id}',          [S::class, 'resolveNote'])->whereNumber('id');
    Route::delete('waivers/{id}',       [S::class, 'deleteWaiver'])->whereNumber('id');
    Route::post('disputes/{id}/reply',  [S::class, 'replyDispute'])->whereNumber('id');

    // --- Route động theo mã học sinh (HS...) hoặc id số ---
    Route::get('{code}',             [S::class, 'show']);
    Route::post('{code}/notes',      [S::class, 'addNote']);
    Route::post('{code}/waivers',    [S::class, 'addWaiver']);
    Route::post('{code}/reminders',  [S::class, 'addReminder']);
    Route::post('{code}/payments',   [A::class, 'collect']);
});

// ---------------------------------------------------------------------------
// Hóa đơn / Biên lai điện tử – /api/v1/finance/einvoices/...
// (dùng prefix "einvoices" để KHÔNG trùng với nhóm finance/invoices có sẵn của dự án)
// ---------------------------------------------------------------------------
Route::prefix('einvoices')->group(function () {
    Route::get('meta',           [I::class, 'meta']);
    Route::get('overview',       [I::class, 'overview']);
    Route::get('export',         [I::class, 'export']);
    Route::get('periods',        [I::class, 'periods']);
    Route::get('disputes',       [I::class, 'disputes']);
    Route::get('student-lookup', [I::class, 'studentLookup']);
    Route::post('events',        [I::class, 'events']);
    Route::get('/',              [I::class, 'index']);
    Route::post('/',             [I::class, 'store']);
    Route::get('{code}',         [I::class, 'show']);
});
