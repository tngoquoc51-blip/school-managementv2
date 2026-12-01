<?php

use Illuminate\Support\Facades\Route;
use Modules\ApprovalDelegation\Controllers\{DelegationController, SupportController};
use Modules\ApprovalDelegation\Middleware\DelegationAccess;

// URL: /api/v1/bgh/delegations/...  — DelegationAccess tự xác thực (token nhân viên hoặc Sanctum), KHÔNG cần thêm middleware auth khác
Route::middleware(DelegationAccess::class)->group(function () {
    Route::get('meta', [DelegationController::class, 'meta']);
    Route::get('overview', [DelegationController::class, 'overview']);
    Route::get('list', [DelegationController::class, 'index']);
    Route::get('calendar', [DelegationController::class, 'calendar']);
    Route::get('export', [DelegationController::class, 'export']);
    Route::get('check', [DelegationController::class, 'check']);
    Route::post('/', [DelegationController::class, 'store']);
    Route::get('item/{id}', [DelegationController::class, 'show'])->whereNumber('id');
    Route::put('item/{id}', [DelegationController::class, 'update'])->whereNumber('id');
    Route::post('item/{id}/revoke', [DelegationController::class, 'revoke'])->whereNumber('id');
    Route::post('item/{id}/extend', [DelegationController::class, 'extend'])->whereNumber('id');
    Route::delete('item/{id}', [DelegationController::class, 'destroy'])->whereNumber('id');

    Route::get('matrix', [SupportController::class, 'matrix']);
    Route::get('inbox', [SupportController::class, 'inbox']);
    Route::get('acts', [SupportController::class, 'acts']);
    Route::get('logs', [SupportController::class, 'logs']);
    Route::get('notices', [SupportController::class, 'notices']);
    Route::post('notices/read', [SupportController::class, 'readNotices']);
    Route::get('templates', [SupportController::class, 'templates']);
    Route::post('templates', [SupportController::class, 'saveTemplate']);
    Route::put('templates/{id}', [SupportController::class, 'saveTemplate'])->whereNumber('id');
    Route::delete('templates/{id}', [SupportController::class, 'deleteTemplate'])->whereNumber('id');
    Route::get('settings', [SupportController::class, 'settings']);
    Route::put('settings', [SupportController::class, 'saveSettings']);
});
