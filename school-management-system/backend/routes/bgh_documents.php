<?php
/**
 * Route module CÔNG VĂN của Ban giám hiệu (/bgh/documents)  →  /api/gv/dc/...
 * Cùng quyền với Kế hoạch / Chuyên cần: middleware NoticeAccess (Hiệu trưởng / Phó hiệu trưởng / Quản trị).
 * Nạp từ routes/api.php bằng:  require base_path('routes/bgh_documents.php');   (đặt TRƯỚC Route::any('{aliasPath}', ...))
 */

use Illuminate\Support\Facades\Route;
use App\Http\Controllers\Api\DocumentController;
use App\Http\Middleware\NoticeAccess;

Route::prefix('gv/dc')->middleware(NoticeAccess::class)->controller(DocumentController::class)->group(function () {
    Route::get('meta', 'meta');
    Route::get('overview', 'overview');
    Route::get('queue', 'queue');
    Route::get('report', 'report');
    Route::get('index', 'index'); // bí danh của GET gv/dc

    // danh mục
    Route::post('categories', 'categorySave')->middleware('throttle:60,1');
    Route::put('categories/{id}', 'categorySave')->whereNumber('id');
    Route::post('agencies', 'agencySave')->middleware('throttle:60,1');
    Route::put('agencies/{id}', 'agencySave')->whereNumber('id');
    Route::post('templates', 'templateSave')->middleware('throttle:60,1');
    Route::put('templates/{id}', 'templateSave')->whereNumber('id');
    Route::delete('templates/{id}', 'templateDelete')->whereNumber('id');
    Route::put('settings', 'settingsSave')->middleware('throttle:30,1');

    // phân công, tệp (theo id của chính nó – đặt trước các route {id})
    Route::post('assignments/{aid}/action', 'assignmentAction')->whereNumber('aid')->middleware('throttle:120,1');
    Route::get('files/{fid}', 'download')->whereNumber('fid');
    Route::delete('files/{fid}', 'fileDelete')->whereNumber('fid');

    // văn bản
    Route::get('/', 'index');
    Route::post('/', 'store')->middleware('throttle:60,1');
    Route::get('{id}', 'show')->whereNumber('id');
    Route::put('{id}', 'update')->whereNumber('id');
    Route::delete('{id}', 'destroy')->whereNumber('id');
    Route::post('{id}/action', 'action')->whereNumber('id')->middleware('throttle:120,1');
    Route::post('{id}/star', 'star')->whereNumber('id');
    Route::post('{id}/assign', 'assign')->whereNumber('id')->middleware('throttle:60,1');
    Route::post('{id}/recipients', 'recipients')->whereNumber('id')->middleware('throttle:60,1');
    Route::post('{id}/ack', 'ack')->whereNumber('id')->middleware('throttle:60,1');
    Route::post('{id}/remind', 'remind')->whereNumber('id')->middleware('throttle:10,1');
    Route::post('{id}/files', 'upload')->whereNumber('id')->middleware('throttle:30,1');
});
