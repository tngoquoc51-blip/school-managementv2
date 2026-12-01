<?php

use Illuminate\Support\Facades\Route;
use Modules\Academic\Middleware\AcademicStaff;
use Modules\TeacherGrade\Controllers\AdminUnlockController as A;

// Nạp trong routes/api.php với prefix v1/academic/grade-unlock-requests (đăng nhập Admin).
Route::middleware(['auth:sanctum', AcademicStaff::class])->group(function () {
    Route::get('/', [A::class, 'index']);
    Route::post('{id}/decision', [A::class, 'decide'])->whereNumber('id');
});
