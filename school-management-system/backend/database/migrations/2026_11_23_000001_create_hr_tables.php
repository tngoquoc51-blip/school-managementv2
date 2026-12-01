<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

/** Module Nhân sự (BGH): hồ sơ nhân sự, hợp đồng, nghỉ phép, chứng chỉ, đánh giá, khen thưởng – kỷ luật, nhật ký. */
return new class extends Migration
{
    public function up(): void
    {
        if (! Schema::hasTable('hr_employees')) {
            Schema::create('hr_employees', function (Blueprint $t) {
                $t->id();
                $t->string('code', 20)->unique();
                $t->string('full_name', 120);
                $t->string('gender', 6)->nullable();
                $t->date('birth_date')->nullable();
                $t->string('id_number', 20)->nullable();
                $t->string('phone', 20)->nullable();
                $t->string('email', 120)->nullable();
                $t->string('address', 255)->nullable();
                $t->string('hometown', 255)->nullable();
                $t->string('ethnicity', 40)->nullable();
                $t->string('religion', 40)->nullable();
                $t->unsignedInteger('teacher_id')->nullable()->unique();   // sm_teachers.id
                $t->unsignedInteger('staff_id')->nullable()->index();      // sm_staff_accounts.id
                $t->string('category', 12)->default('teacher');            // bgh | teacher | office | support
                $t->string('position', 100)->nullable();
                $t->string('department', 120)->nullable();                  // tổ chuyên môn / bộ phận
                $t->string('subject_name', 80)->nullable();
                $t->string('employment_type', 12)->default('permanent');
                $t->string('status', 12)->default('working');
                $t->date('joined_at')->nullable();
                $t->unsignedSmallInteger('career_start_year')->nullable();
                $t->string('degree_level', 40)->nullable();
                $t->string('major', 120)->nullable();
                $t->decimal('salary_coef', 4, 2)->nullable();
                $t->unsignedSmallInteger('salary_grade')->nullable();
                $t->string('emergency_contact_name', 100)->nullable();
                $t->string('emergency_contact_phone', 20)->nullable();
                $t->string('emergency_contact_relation', 50)->nullable();
                $t->date('status_date')->nullable();
                $t->string('status_note', 255)->nullable();
                $t->text('note')->nullable();
                $t->timestamps();
                $t->softDeletes();

                $t->index(['category', 'status']);
                $t->index('department');
            });
        }

        if (! Schema::hasTable('hr_contracts')) {
            Schema::create('hr_contracts', function (Blueprint $t) {
                $t->id();
                $t->unsignedBigInteger('employee_id')->index();
                $t->string('code', 30)->nullable();
                $t->string('type', 12)->default('fixed_term');
                $t->date('start_date');
                $t->date('end_date')->nullable();
                $t->string('position', 100)->nullable();
                $t->decimal('salary_coef', 4, 2)->nullable();
                $t->string('status', 12)->default('active');
                $t->string('note', 255)->nullable();
                $t->unsignedBigInteger('created_by')->nullable();
                $t->timestamps();

                $t->index(['status', 'end_date']);
            });
        }

        if (! Schema::hasTable('hr_leaves')) {
            Schema::create('hr_leaves', function (Blueprint $t) {
                $t->id();
                $t->unsignedBigInteger('employee_id')->index();
                $t->string('type', 12)->default('annual');
                $t->date('from_date');
                $t->date('to_date');
                $t->decimal('days', 4, 1)->default(1);
                $t->string('reason', 500)->nullable();
                $t->string('status', 12)->default('pending');
                $t->unsignedBigInteger('substitute_id')->nullable();
                $t->unsignedBigInteger('reviewer_id')->nullable();
                $t->string('reviewer_name', 120)->nullable();
                $t->dateTime('reviewed_at')->nullable();
                $t->string('review_note', 255)->nullable();
                $t->timestamps();

                $t->index(['status', 'from_date']);
            });
        }

        if (! Schema::hasTable('hr_certificates')) {
            Schema::create('hr_certificates', function (Blueprint $t) {
                $t->id();
                $t->unsignedBigInteger('employee_id')->index();
                $t->string('type', 12)->default('certificate');
                $t->string('title', 160);
                $t->string('organization', 160)->nullable();
                $t->unsignedSmallInteger('issued_year')->nullable();
                $t->date('expires_at')->nullable();
                $t->string('note', 255)->nullable();
                $t->timestamps();
            });
        }

        if (! Schema::hasTable('hr_evaluations')) {
            Schema::create('hr_evaluations', function (Blueprint $t) {
                $t->id();
                $t->unsignedBigInteger('employee_id')->index();
                $t->string('school_year', 9);
                $t->string('term', 4)->default('CN');
                $t->decimal('score', 4, 1)->nullable();
                $t->string('rating', 12)->nullable();
                $t->text('strengths')->nullable();
                $t->text('improvements')->nullable();
                $t->string('evaluator_name', 120)->nullable();
                $t->unsignedBigInteger('created_by')->nullable();
                $t->timestamps();

                $t->index(['school_year', 'term']);
            });
        }

        if (! Schema::hasTable('hr_records')) {
            Schema::create('hr_records', function (Blueprint $t) {
                $t->id();
                $t->unsignedBigInteger('employee_id')->index();
                $t->string('kind', 12)->default('reward');                  // reward | discipline
                $t->string('level', 12)->nullable();
                $t->string('title', 200);
                $t->date('issued_date')->nullable();
                $t->string('decided_by', 120)->nullable();
                $t->string('note', 500)->nullable();
                $t->timestamps();
            });
        }

        if (! Schema::hasTable('hr_activities')) {
            Schema::create('hr_activities', function (Blueprint $t) {
                $t->id();
                $t->unsignedBigInteger('employee_id')->nullable()->index();
                $t->string('type', 20);
                $t->string('message', 500);
                $t->unsignedBigInteger('user_id')->nullable();
                $t->string('user_name', 120)->nullable();
                $t->dateTime('created_at')->useCurrent();
            });
        }
    }

    public function down(): void
    {
        foreach (['hr_activities', 'hr_records', 'hr_evaluations', 'hr_certificates', 'hr_leaves', 'hr_contracts', 'hr_employees'] as $tbl) {
            Schema::dropIfExists($tbl);
        }
    }
};
