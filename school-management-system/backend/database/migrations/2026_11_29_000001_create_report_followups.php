<?php

use App\Services\Academic\ReportService;
use Illuminate\Database\Migrations\Migration;
use Illuminate\Support\Facades\Schema;

/** Báo cáo thống kê (Giáo vụ): bảng ghi chú theo dõi học sinh sm_rp_followups. Chạy lại an toàn. */
return new class extends Migration {
    public function up(): void { ReportService::ensureSchema(); }
    public function down(): void { Schema::dropIfExists('sm_rp_followups'); }
};
