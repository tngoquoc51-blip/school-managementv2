<?php

use Illuminate\Support\Facades\Route;
use Modules\TeacherGrade\Controllers\TeacherGradeController as C;
use Modules\TeacherGrade\Middleware\GradeActorAuth;

// Nạp trong routes/api.php: prefix v1/gv/teacher/grades + middleware StaffToken.
Route::middleware(GradeActorAuth::class)->group(function () {
    Route::get('meta', [C::class, 'meta']);
    Route::get('overview', [C::class, 'overview']);
    Route::get('sheet', [C::class, 'sheet']);
    Route::put('sheet', [C::class, 'save']);
    Route::get('history', [C::class, 'history']);
    Route::get('homeroom', [C::class, 'homeroom']);
    Route::get('students/{id}', [C::class, 'student'])->whereNumber('id');

    Route::get('requests', [C::class, 'myRequests']);
    Route::post('requests', [C::class, 'createRequest']);
    Route::delete('requests/{id}', [C::class, 'cancelRequest'])->whereNumber('id');
});
