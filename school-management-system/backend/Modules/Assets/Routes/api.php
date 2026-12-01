<?php

use Illuminate\Support\Facades\Route;
use Modules\Assets\Middleware\AssetsAuth;
use Modules\Assets\Controllers\AssetController;
use Modules\Assets\Controllers\CatalogController;
use Modules\Assets\Controllers\DashboardController;
use Modules\Assets\Controllers\DepreciationController;
use Modules\Assets\Controllers\MaintenanceController;
use Modules\Assets\Controllers\ProcurementController;
use Modules\Assets\Controllers\StocktakeController;
use Modules\Assets\Controllers\SupplyController;

/*
|--------------------------------------------------------------------------
| API Tài sản & vật tư (Kế toán)  -  prefix tự động: /api/v1/assets
| Quyền: đọc = kế toán, hiệu trưởng, hiệu phó, admin · ghi = kế toán, admin
|--------------------------------------------------------------------------
*/
$read  = AssetsAuth::class . ':read';
$write = AssetsAuth::class . ':write';

Route::middleware($read)->group(function () {
    Route::get('meta', [CatalogController::class, 'meta']);
    Route::get('overview', [DashboardController::class, 'overview']);
    Route::get('alerts', [DashboardController::class, 'alerts']);
    Route::get('logs', [DashboardController::class, 'logs']);
    Route::get('export/{type}', [DashboardController::class, 'export'])->where('type', 'assets|supplies|depreciation|maintenance');

    Route::get('categories', [CatalogController::class, 'categories']);
    Route::get('suppliers', [CatalogController::class, 'suppliers']);

    Route::get('assets', [AssetController::class, 'index']);
    Route::get('assets/{id}', [AssetController::class, 'show'])->whereNumber('id');

    Route::get('supplies', [SupplyController::class, 'index']);
    Route::get('supplies/{id}/card', [SupplyController::class, 'card'])->whereNumber('id');
    Route::get('stock-docs', [SupplyController::class, 'docs']);
    Route::get('stock-docs/{id}', [SupplyController::class, 'showDoc'])->whereNumber('id');

    Route::get('maintenance', [MaintenanceController::class, 'index']);

    Route::get('depreciation', [DepreciationController::class, 'index']);
    Route::get('depreciation/periods', [DepreciationController::class, 'periods']);

    Route::get('stocktakes', [StocktakeController::class, 'index']);
    Route::get('stocktakes/{id}', [StocktakeController::class, 'show'])->whereNumber('id');

    Route::get('requests', [ProcurementController::class, 'requests']);
    Route::get('requests/{id}', [ProcurementController::class, 'showRequest'])->whereNumber('id');
    Route::get('disposals', [ProcurementController::class, 'disposals']);
});

Route::middleware($write)->group(function () {
    Route::post('categories', [CatalogController::class, 'storeCategory']);
    Route::put('categories/{id}', [CatalogController::class, 'updateCategory'])->whereNumber('id');
    Route::delete('categories/{id}', [CatalogController::class, 'destroyCategory'])->whereNumber('id');
    Route::post('suppliers', [CatalogController::class, 'storeSupplier']);
    Route::put('suppliers/{id}', [CatalogController::class, 'updateSupplier'])->whereNumber('id');
    Route::delete('suppliers/{id}', [CatalogController::class, 'destroySupplier'])->whereNumber('id');

    Route::post('assets', [AssetController::class, 'store']);
    Route::put('assets/{id}', [AssetController::class, 'update'])->whereNumber('id');
    Route::delete('assets/{id}', [AssetController::class, 'destroy'])->whereNumber('id');
    Route::post('assets/{id}/assign', [AssetController::class, 'assign'])->whereNumber('id');
    Route::post('assets/{id}/return', [AssetController::class, 'giveBack'])->whereNumber('id');
    Route::post('assets/{id}/status', [AssetController::class, 'setStatus'])->whereNumber('id');

    Route::post('supplies', [SupplyController::class, 'store']);
    Route::put('supplies/{id}', [SupplyController::class, 'update'])->whereNumber('id');
    Route::delete('supplies/{id}', [SupplyController::class, 'destroy'])->whereNumber('id');
    Route::post('stock-docs', [SupplyController::class, 'storeDoc']);
    Route::put('stock-docs/{id}', [SupplyController::class, 'updateDoc'])->whereNumber('id');
    Route::delete('stock-docs/{id}', [SupplyController::class, 'destroyDoc'])->whereNumber('id');
    Route::post('stock-docs/{id}/post', [SupplyController::class, 'post'])->whereNumber('id');
    Route::post('stock-docs/{id}/cancel', [SupplyController::class, 'cancel'])->whereNumber('id');

    Route::post('maintenance', [MaintenanceController::class, 'store']);
    Route::put('maintenance/{id}', [MaintenanceController::class, 'update'])->whereNumber('id');
    Route::post('maintenance/{id}/start', [MaintenanceController::class, 'start'])->whereNumber('id');
    Route::post('maintenance/{id}/complete', [MaintenanceController::class, 'complete'])->whereNumber('id');
    Route::post('maintenance/{id}/cancel', [MaintenanceController::class, 'cancel'])->whereNumber('id');

    Route::post('depreciation/run', [DepreciationController::class, 'run']);
    Route::post('depreciation/undo', [DepreciationController::class, 'undo']);

    Route::post('stocktakes', [StocktakeController::class, 'store']);
    Route::post('stocktakes/{id}/check', [StocktakeController::class, 'check'])->whereNumber('id');
    Route::post('stocktakes/{id}/close', [StocktakeController::class, 'close'])->whereNumber('id');
    Route::delete('stocktakes/{id}', [StocktakeController::class, 'destroy'])->whereNumber('id');

    Route::post('requests', [ProcurementController::class, 'storeRequest']);
    Route::put('requests/{id}', [ProcurementController::class, 'updateRequest'])->whereNumber('id');
    Route::delete('requests/{id}', [ProcurementController::class, 'destroyRequest'])->whereNumber('id');
    Route::post('requests/{id}/submit', [ProcurementController::class, 'submitRequest'])->whereNumber('id');
    Route::post('requests/{id}/cancel', [ProcurementController::class, 'cancelRequest'])->whereNumber('id');
    Route::post('requests/{id}/purchased', [ProcurementController::class, 'markPurchased'])->whereNumber('id');

    Route::post('disposals', [ProcurementController::class, 'storeDisposal']);
    Route::post('disposals/{id}/execute', [ProcurementController::class, 'executeDisposal'])->whereNumber('id');
    Route::post('disposals/{id}/cancel', [ProcurementController::class, 'cancelDisposal'])->whereNumber('id');
});
