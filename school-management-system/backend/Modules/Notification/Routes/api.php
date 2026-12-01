<?php

use Illuminate\Support\Facades\Route;
use Modules\Notification\Controllers\NoticeController;

Route::middleware(['auth:sanctum'])->group(function () {
    Route::get('notifications', [NoticeController::class, 'index']);
    Route::post('notifications/{id}/read', [NoticeController::class, 'markAsRead']);
    Route::post('notifications/read-all', [NoticeController::class, 'markAllAsRead']);
});
