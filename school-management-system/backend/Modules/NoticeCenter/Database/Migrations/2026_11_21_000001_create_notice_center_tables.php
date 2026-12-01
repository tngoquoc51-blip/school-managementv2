<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

/** Bảng Trung tâm thông báo. Có hasTable nên dùng song song với notice_center.sql mà không lỗi. */
return new class extends Migration
{
    public function up(): void
    {
        if (! Schema::hasTable('ntc_templates')) {
            Schema::create('ntc_templates', function (Blueprint $t) {
                $t->id();
                $t->string('code', 40)->unique();
                $t->string('name', 150);
                $t->string('category', 20)->default('general');
                $t->string('priority', 10)->default('normal');
                $t->string('title_tpl', 255);
                $t->text('body_tpl');
                $t->boolean('is_system')->default(false);
                $t->boolean('is_active')->default(true);
                $t->timestamps();
            });
        }

        if (! Schema::hasTable('ntc_notifications')) {
            Schema::create('ntc_notifications', function (Blueprint $t) {
                $t->id();
                $t->string('code', 24)->nullable()->unique();
                $t->string('title', 255);
                $t->text('body');
                $t->string('category', 20)->default('general')->index();
                $t->string('priority', 10)->default('normal');
                $t->string('status', 12)->default('draft');
                $t->string('audience_type', 24)->default('all');
                $t->json('audience_filter')->nullable();
                $t->unsignedInteger('school_year_id')->nullable();
                $t->unsignedInteger('recipients_count')->default(0);
                $t->dateTime('scheduled_at')->nullable();
                $t->dateTime('sent_at')->nullable()->index();
                $t->dateTime('expires_at')->nullable();
                $t->boolean('is_pinned')->default(false);
                $t->boolean('require_ack')->default(false);
                $t->unsignedBigInteger('template_id')->nullable();
                $t->unsignedSmallInteger('remind_count')->default(0);
                $t->dateTime('last_reminded_at')->nullable();
                $t->unsignedBigInteger('sender_id')->nullable();
                $t->string('sender_name', 120)->nullable();
                $t->timestamps();
                $t->index(['status', 'scheduled_at']);
            });
        }

        if (! Schema::hasTable('ntc_recipients')) {
            Schema::create('ntc_recipients', function (Blueprint $t) {
                $t->id();
                $t->foreignId('notification_id')->constrained('ntc_notifications')->cascadeOnDelete();
                $t->string('recipient_type', 10);
                $t->unsignedInteger('recipient_id');
                $t->unsignedInteger('class_id')->nullable()->index();
                $t->dateTime('delivered_at');
                $t->dateTime('read_at')->nullable();
                $t->dateTime('ack_at')->nullable();
                $t->unique(['notification_id', 'recipient_type', 'recipient_id'], 'uq_ntc_recipient');
                $t->index(['recipient_type', 'recipient_id'], 'ix_ntc_recipient_target');
                $t->index(['notification_id', 'read_at'], 'ix_ntc_recipient_read');
            });
        }

        if (! Schema::hasTable('ntc_learning_tracking')) {
            Schema::create('ntc_learning_tracking', function (Blueprint $t) {
                $t->id();
                $t->unsignedInteger('student_id');
                $t->unsignedInteger('school_year_id');
                $t->unsignedTinyInteger('semester');
                $t->unsignedInteger('class_id');
                $t->unsignedInteger('homeroom_teacher_id')->nullable();
                $t->decimal('avg_score', 4, 2)->nullable();
                $t->unsignedTinyInteger('subjects_count')->default(0);
                $t->unsignedTinyInteger('weak_subjects')->default(0);
                $t->unsignedTinyInteger('failing_subjects')->default(0);
                $t->string('academic_level', 12)->nullable();
                $t->string('conduct', 12)->nullable();
                $t->unsignedSmallInteger('class_rank')->nullable();
                $t->unsignedSmallInteger('grade_rank')->nullable();
                $t->unsignedSmallInteger('school_rank')->nullable();
                $t->decimal('prev_avg', 4, 2)->nullable();
                $t->decimal('trend', 4, 2)->nullable();
                $t->string('risk_level', 8)->default('none');
                $t->char('score_hash', 40)->nullable();
                $t->string('follow_status', 12)->default('none');
                $t->string('follow_note', 500)->nullable();
                $t->string('followed_by', 100)->nullable();
                $t->dateTime('followed_at')->nullable();
                $t->dateTime('computed_at');
                // Một học sinh chỉ có MỘT dòng theo dõi cho mỗi năm học + kỳ → không thể trùng.
                $t->unique(['student_id', 'school_year_id', 'semester'], 'uq_ntc_learning_student_term');
                $t->index(['school_year_id', 'semester', 'class_id'], 'ix_ntc_learning_class');
                $t->index(['school_year_id', 'semester', 'risk_level'], 'ix_ntc_learning_risk');
                $t->index(['school_year_id', 'semester', 'score_hash'], 'ix_ntc_learning_hash');
                $t->foreign('student_id', 'fk_ntc_learning_student')->references('id')->on('sm_students')->cascadeOnDelete();
            });
        }
    }

    public function down(): void
    {
        Schema::dropIfExists('ntc_learning_tracking');
        Schema::dropIfExists('ntc_recipients');
        Schema::dropIfExists('ntc_notifications');
        Schema::dropIfExists('ntc_templates');
    }
};
