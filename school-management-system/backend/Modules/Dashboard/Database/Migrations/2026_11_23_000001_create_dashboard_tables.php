<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

/**
 * Bảng phụ cho Dashboard Admin. An toàn khi chạy lại: nếu đã chạy file
 * database_sql/dashboard_module.sql thì bỏ qua, không tạo trùng.
 */
return new class extends Migration {
    public function up(): void
    {
        if (! Schema::hasTable('sm_dash_notes')) {
            Schema::create('sm_dash_notes', function (Blueprint $t) {
                $t->id();
                $t->string('entity_type', 16)->comment('student | class | teacher');
                $t->integer('entity_id');
                $t->string('body', 1000);
                $t->boolean('pinned')->default(false);
                $t->unsignedBigInteger('created_by')->nullable();
                $t->string('created_by_name', 120)->nullable();
                $t->dateTime('created_at')->useCurrent();
                $t->dateTime('updated_at')->nullable();
                $t->index(['entity_type', 'entity_id', 'pinned'], 'ix_dash_notes_entity');
            });
        }
        if (! Schema::hasTable('sm_dash_snapshots')) {
            Schema::create('sm_dash_snapshots', function (Blueprint $t) {
                $t->increments('id');
                $t->date('snap_date');
                $t->integer('school_year_id');
                $t->integer('students')->default(0);
                $t->decimal('avg_score', 4, 2)->nullable();
                $t->decimal('attendance_pct', 5, 2)->nullable();
                $t->decimal('fee_paid_pct', 5, 2)->nullable();
                $t->integer('open_alerts')->default(0);
                $t->integer('pending_items')->default(0);
                $t->json('payload')->nullable();
                $t->dateTime('created_at')->useCurrent();
                $t->unique(['snap_date', 'school_year_id'], 'uq_dash_snap_day');
            });
        }
    }

    public function down(): void
    {
        Schema::dropIfExists('sm_dash_snapshots');
        Schema::dropIfExists('sm_dash_notes');
    }
};
