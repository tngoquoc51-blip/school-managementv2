<?php

use Illuminate\Support\Facades\Route;
use Modules\Auth\Controllers\AccountSecurityController;
use Modules\Auth\Controllers\AuthController;

// Giữ NGUYÊN cấu trúc prefix('auth') như file cũ của bạn.
Route::prefix('auth')->group(function () {
    Route::post('login', [AuthController::class, 'login'])->middleware('throttle:120,1');

    Route::middleware('auth:sanctum')->group(function () {
        Route::post('logout', [AuthController::class, 'logout']);
        Route::get('me', [AuthController::class, 'me']);

        // Quản trị bảo mật tài khoản - chỉ super_admin
        Route::prefix('admin')->middleware('role.is:super_admin')->group(function () {
            Route::get('security/locked', [AccountSecurityController::class, 'locked']);
            Route::get('security/attempts', [AccountSecurityController::class, 'attempts']);
            Route::get('security/suspicious', [AccountSecurityController::class, 'suspicious']);
            Route::post('security/ip/unblock', [AccountSecurityController::class, 'unblockIp']);
            Route::delete('security/fake-accounts/{id}', [AccountSecurityController::class, 'clearFake']);

            Route::post('users/{id}/unlock', [AccountSecurityController::class, 'unlock']);
            Route::post('users/{id}/lock', [AccountSecurityController::class, 'lock']);
        });
    });
});
