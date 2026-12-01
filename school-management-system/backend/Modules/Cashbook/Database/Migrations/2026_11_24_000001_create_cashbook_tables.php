<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

/** Tạo bảng cb_*, view cb_ledger_v và dữ liệu danh mục từ file SQL cùng module. */
return new class extends Migration
{
    public function up(): void
    {
        if (Schema::hasTable('cb_accounts') && Schema::hasTable('cb_vouchers')) {
            // bảng đã có: chỉ làm mới view và danh mục mặc định
        }
        DB::unprepared(file_get_contents(__DIR__ . '/../cashbook.sql'));
    }

    public function down(): void
    {
        DB::statement('DROP VIEW IF EXISTS cb_ledger_v');
        foreach (['cb_audit', 'cb_budgets', 'cb_counts', 'cb_shifts', 'cb_vouchers', 'cb_categories', 'cb_accounts'] as $t) Schema::dropIfExists($t);
    }
};
