<?php

use App\Services\Budget\BudgetService;
use Illuminate\Database\Migrations\Migration;
use Illuminate\Support\Facades\Schema;

/** Dự toán ngân sách (/accountant/budget): sm_bud_plans, sm_bud_lines, sm_bud_expenses, sm_bud_log. Chạy lại an toàn. */
return new class extends Migration {
    public function up(): void { BudgetService::ensureSchema(); }
    public function down(): void { foreach (['sm_bud_log', 'sm_bud_expenses', 'sm_bud_lines', 'sm_bud_plans'] as $t) Schema::dropIfExists($t); }
};
