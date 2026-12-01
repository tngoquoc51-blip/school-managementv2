<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Support\Facades\DB;

/**
 * Tạo toàn bộ bảng module Tài sản & vật tư từ file schema.sql (một nguồn duy nhất).
 * Chạy: php artisan migrate   (hoặc import schema.sql bằng HeidiSQL)
 */
return new class extends Migration
{
    public function up(): void
    {
        $sql = file_get_contents(base_path('Modules/Assets/Database/schema.sql'));
        $sql = preg_replace('/^\s*--.*$/m', '', $sql);          // bỏ dòng chú thích
        foreach (preg_split('/;\s*\n/', $sql) as $stmt) {
            $stmt = trim($stmt);
            if ($stmt === '') {
                continue;
            }
            try {
                DB::unprepared($stmt);
            } catch (\Throwable $e) {
                // Bảng sm_approval_types có thể chưa tồn tại ở môi trường mới: bỏ qua riêng câu đó
                if (str_contains($stmt, 'sm_approval_types')) {
                    continue;
                }
                throw $e;
            }
        }
    }

    public function down(): void
    {
        foreach (['sm_as_logs', 'sm_as_disposals', 'sm_as_request_lines', 'sm_as_requests', 'sm_as_stocktake_items',
                  'sm_as_stocktakes', 'sm_as_stock_lines', 'sm_as_stock_docs', 'sm_as_supplies', 'sm_as_depreciation',
                  'sm_as_maintenance', 'sm_as_movements', 'sm_as_assets', 'sm_as_suppliers', 'sm_as_categories'] as $t) {
            DB::unprepared("DROP TABLE IF EXISTS `$t`");
        }
    }
};
