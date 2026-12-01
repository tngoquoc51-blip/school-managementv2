<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

/**
 * Module Admin – Lịch thi & Kiểm tra.
 *  - sm_exam_period_states : trạng thái vận hành của kỳ thi (nháp → công bố → đang thi → đã đóng)
 *  - sm_exam_assignments   : phòng thi + 2 giám thị cho từng (môn thi × lớp)
 * Dùng chung bảng sm_exam_periods / sm_exam_schedules với cổng BGH, GVCN, GVBM, học sinh nên dữ liệu luôn đồng bộ.
 */
return new class extends Migration
{
    public function up(): void
    {
        if (! Schema::hasTable('sm_exam_period_states')) {
            Schema::create('sm_exam_period_states', function (Blueprint $t) {
                $t->engine = 'InnoDB';
                $t->charset = 'utf8mb4';
                $t->collation = 'utf8mb4_unicode_ci';
                $t->unsignedInteger('period_id')->primary();
                $t->string('status', 12)->default('draft');          // draft|published|ongoing|closed
                $t->string('note', 255)->nullable();
                $t->timestamp('published_at')->nullable();
                $t->unsignedBigInteger('updated_by')->nullable();
                $t->timestamp('updated_at')->nullable();
                $t->foreign('period_id', 'fk_eps_period')->references('id')->on('sm_exam_periods')->cascadeOnDelete();
            });
        }

        if (! Schema::hasTable('sm_exam_assignments')) {
            Schema::create('sm_exam_assignments', function (Blueprint $t) {
                $t->engine = 'InnoDB';
                $t->charset = 'utf8mb4';
                $t->collation = 'utf8mb4_unicode_ci';
                $t->increments('id');
                $t->unsignedInteger('schedule_id');
                $t->unsignedInteger('class_id');
                $t->string('room', 30)->nullable();
                $t->unsignedInteger('proctor1_id')->nullable();
                $t->unsignedInteger('proctor2_id')->nullable();
                $t->string('note', 255)->nullable();
                $t->unsignedBigInteger('updated_by')->nullable();
                $t->timestamps();
                $t->unique(['schedule_id', 'class_id'], 'uq_exam_assign');
                $t->index('proctor1_id', 'ix_exam_assign_p1');
                $t->index('proctor2_id', 'ix_exam_assign_p2');
                $t->foreign('schedule_id', 'fk_ea_schedule')->references('id')->on('sm_exam_schedules')->cascadeOnDelete();
                $t->foreign('class_id', 'fk_ea_class')->references('id')->on('sm_classes')->cascadeOnDelete();
                $t->foreign('proctor1_id', 'fk_ea_p1')->references('id')->on('sm_teachers')->nullOnDelete();
                $t->foreign('proctor2_id', 'fk_ea_p2')->references('id')->on('sm_teachers')->nullOnDelete();
            });
        }
    }

    public function down(): void
    {
        Schema::dropIfExists('sm_exam_assignments');
        Schema::dropIfExists('sm_exam_period_states');
    }
};
