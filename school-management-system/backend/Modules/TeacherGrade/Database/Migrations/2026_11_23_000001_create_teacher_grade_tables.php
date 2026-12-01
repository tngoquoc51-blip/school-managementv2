<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        // Nhật ký từng lần sửa điểm (ai, lúc nào, cột nào, từ bao nhiêu sang bao nhiêu, vì sao).
        if (! Schema::hasTable('sm_grade_changes')) {
            Schema::create('sm_grade_changes', function (Blueprint $t) {
                $t->id();
                $t->unsignedInteger('grade_id')->nullable();
                $t->unsignedInteger('student_id');
                $t->unsignedInteger('school_year_id');
                $t->unsignedTinyInteger('semester');
                $t->unsignedInteger('class_id');
                $t->unsignedInteger('subject_id');
                $t->string('column_name', 12);            // tx1..tx4, gk, ck, tbm, assessment
                $t->string('old_value', 12)->nullable();
                $t->string('new_value', 12)->nullable();
                $t->string('reason', 255)->nullable();
                $t->unsignedInteger('teacher_id')->nullable();
                $t->unsignedInteger('account_id')->nullable();
                $t->string('account_name', 80)->nullable();
                $t->string('ip', 45)->nullable();
                $t->timestamp('created_at')->useCurrent();
                $t->index(['class_id', 'subject_id', 'semester'], 'ix_gchg_scope');
                $t->index(['student_id', 'school_year_id'], 'ix_gchg_student');
                $t->index(['teacher_id', 'created_at'], 'ix_gchg_teacher');
            });
        }

        // Giáo viên xin Giáo vụ mở khóa nhập điểm cho một lớp/môn đang bị khóa.
        if (! Schema::hasTable('sm_grade_unlock_requests')) {
            Schema::create('sm_grade_unlock_requests', function (Blueprint $t) {
                $t->id();
                $t->unsignedInteger('teacher_id');
                $t->unsignedInteger('school_year_id');
                $t->unsignedTinyInteger('semester');
                $t->unsignedInteger('class_id');
                $t->unsignedInteger('subject_id');
                $t->string('reason', 500);
                $t->string('status', 10)->default('pending'); // pending | approved | rejected | cancelled
                $t->unsignedInteger('requested_by')->nullable();
                $t->unsignedInteger('decided_by')->nullable();
                $t->string('decided_by_name', 80)->nullable();
                $t->string('decision_note', 255)->nullable();
                $t->timestamp('expires_at')->nullable();      // hạn mở khóa khi được duyệt
                $t->timestamp('decided_at')->nullable();
                $t->timestamps();
                $t->index(['status', 'school_year_id'], 'ix_gur_status');
                $t->index(['teacher_id', 'status'], 'ix_gur_teacher');
            });
        }
    }

    public function down(): void
    {
        Schema::dropIfExists('sm_grade_unlock_requests');
        Schema::dropIfExists('sm_grade_changes');
    }
};
