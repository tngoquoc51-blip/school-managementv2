<?php

use App\Services\Homeroom\LeaveService;
use Illuminate\Database\Migrations\Migration;
use Illuminate\Support\Facades\Schema;

/** Duyệt đơn xin nghỉ (GVCN): bảng nhật ký sm_lv_log. Chạy lại an toàn. */
return new class extends Migration {
    public function up(): void { LeaveService::ensureSchema(); }
    public function down(): void { Schema::dropIfExists('sm_lv_log'); }
};
