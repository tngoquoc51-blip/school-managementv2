<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

/** Module Lịch công tác & Họp (BGH): cuộc họp, người dự, chương trình, nhiệm vụ sau họp, nhật ký. */
return new class extends Migration
{
    public function up(): void
    {
        if (! Schema::hasTable('sm_meetings')) {
            Schema::create('sm_meetings', function (Blueprint $t) {
                $t->id();
                $t->string('code', 30)->unique();
                $t->string('title');
                $t->string('type', 20)->default('bgh');
                $t->string('status', 20)->default('scheduled');
                $t->string('priority', 10)->default('normal');
                $t->string('mode', 10)->default('offline');
                $t->dateTime('starts_at');
                $t->dateTime('ends_at');
                $t->string('location', 191)->nullable();
                $t->unsignedBigInteger('room_id')->nullable();
                $t->string('room_name', 191)->nullable();
                $t->string('online_url', 500)->nullable();
                $t->string('department', 120)->nullable();
                $t->unsignedBigInteger('plan_id')->nullable();          // liên kết Kế hoạch (school_plans)
                $t->unsignedBigInteger('organizer_id')->nullable();
                $t->string('organizer_name', 120)->nullable();
                $t->string('chair_name', 120)->nullable();
                $t->string('secretary_name', 120)->nullable();
                $t->text('description')->nullable();
                $t->longText('minutes')->nullable();
                $t->text('conclusion')->nullable();
                $t->string('minutes_status', 12)->default('none');       // none | draft | final
                $t->string('recurrence', 12)->default('none');
                $t->string('series_id', 40)->nullable();
                $t->unsignedSmallInteger('remind_minutes')->default(30);
                $t->string('school_year', 9)->nullable();
                $t->string('cancel_reason', 500)->nullable();
                $t->dateTime('completed_at')->nullable();
                $t->unsignedBigInteger('created_by')->nullable();
                $t->timestamps();
                $t->softDeletes();

                $t->index(['starts_at', 'status']);
                $t->index('type');
                $t->index('series_id');
                $t->index('room_id');
            });
        }

        if (! Schema::hasTable('sm_meeting_attendees')) {
            Schema::create('sm_meeting_attendees', function (Blueprint $t) {
                $t->id();
                $t->unsignedBigInteger('meeting_id');
                $t->unsignedBigInteger('staff_id')->nullable();          // sm_staff_accounts.id (null = khách ngoài)
                $t->string('name', 120);
                $t->string('position', 120)->nullable();
                $t->string('role', 12)->default('member');               // chair | secretary | member | guest
                $t->string('rsvp', 10)->default('pending');
                $t->string('attendance', 10)->default('unknown');
                $t->dateTime('checked_in_at')->nullable();
                $t->string('note', 255)->nullable();
                $t->timestamps();

                $t->index('meeting_id');
                $t->index('staff_id');
            });
        }

        if (! Schema::hasTable('sm_meeting_agenda_items')) {
            Schema::create('sm_meeting_agenda_items', function (Blueprint $t) {
                $t->id();
                $t->unsignedBigInteger('meeting_id');
                $t->unsignedSmallInteger('position')->default(0);
                $t->string('title');
                $t->string('presenter', 120)->nullable();
                $t->unsignedSmallInteger('duration_min')->default(15);
                $t->string('note', 500)->nullable();
                $t->string('status', 8)->default('todo');                // todo | done
                $t->timestamps();

                $t->index(['meeting_id', 'position']);
            });
        }

        if (! Schema::hasTable('sm_meeting_actions')) {
            Schema::create('sm_meeting_actions', function (Blueprint $t) {
                $t->id();
                $t->unsignedBigInteger('meeting_id');
                $t->string('title');
                $t->unsignedBigInteger('assignee_id')->nullable();
                $t->string('assignee_name', 120)->nullable();
                $t->date('due_date')->nullable();
                $t->string('priority', 10)->default('normal');
                $t->string('status', 10)->default('todo');               // todo | doing | done
                $t->string('note', 500)->nullable();
                $t->dateTime('completed_at')->nullable();
                $t->timestamps();

                $t->index(['meeting_id', 'status']);
                $t->index('due_date');
            });
        }

        if (! Schema::hasTable('sm_meeting_activities')) {
            Schema::create('sm_meeting_activities', function (Blueprint $t) {
                $t->id();
                $t->unsignedBigInteger('meeting_id');
                $t->string('type', 20);
                $t->string('message', 500);
                $t->unsignedBigInteger('user_id')->nullable();
                $t->string('user_name', 120)->nullable();
                $t->dateTime('created_at')->useCurrent();

                $t->index(['meeting_id', 'created_at']);
            });
        }
    }

    public function down(): void
    {
        foreach (['sm_meeting_activities', 'sm_meeting_actions', 'sm_meeting_agenda_items', 'sm_meeting_attendees', 'sm_meetings'] as $tbl) {
            Schema::dropIfExists($tbl);
        }
    }
};
