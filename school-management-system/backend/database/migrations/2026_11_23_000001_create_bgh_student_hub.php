<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

/**
 * Quản lý học sinh của Ban Giám hiệu (/bgh/students):
 *  - sm_students: thêm graduation_year (năm ra trường) + left_reason
 *  - sm_student_events: nhật ký nhập học / chuyển đến / chuyển lớp / ra trường
 *  - Mỗi lớp 40 học sinh (năm học hiện tại) + 1 lớp dự phòng mỗi khối (10A7, 11A7, 12A7)
 * Chạy lại nhiều lần vẫn an toàn.
 */
return new class extends Migration {
    public function up(): void
    {
        Schema::table('sm_students', function (Blueprint $t) {
            if (! Schema::hasColumn('sm_students', 'graduation_year')) $t->smallInteger('graduation_year')->nullable()->index();
            if (! Schema::hasColumn('sm_students', 'left_reason')) $t->string('left_reason', 255)->nullable();
        });

        if (! Schema::hasTable('sm_student_events')) {
            Schema::create('sm_student_events', function (Blueprint $t) {
                $t->id();
                $t->unsignedInteger('student_id')->index();
                $t->unsignedInteger('school_year_id')->nullable();
                $t->string('type', 24); // admission | transfer_in | repeat | move | graduate | update
                $t->unsignedInteger('from_class_id')->nullable();
                $t->unsignedInteger('to_class_id')->nullable();
                $t->string('note', 255)->nullable();
                $t->string('staff_name', 80)->nullable();
                $t->timestamp('created_at')->useCurrent();
            });
        }

        $year = DB::table('sm_school_years')->where('is_current', 1)->orderByDesc('id')->first();
        if (! $year) return;

        DB::table('sm_classes')->where('school_year_id', $year->id)->update(['capacity' => 40]);

        foreach ([10, 11, 12] as $grade) {
            $name = $grade . 'A7';
            if (DB::table('sm_classes')->where('school_year_id', $year->id)->where('name', $name)->exists()) continue;
            DB::table('sm_classes')->insert([
                'school_year_id' => $year->id, 'grade' => $grade, 'name' => $name, 'capacity' => 40,
                'status' => 'active', 'note' => 'reserve', 'created_at' => now(), 'updated_at' => now(),
            ]);
        }
    }

    public function down(): void
    {
        Schema::dropIfExists('sm_student_events');
        Schema::table('sm_students', function (Blueprint $t) {
            foreach (['graduation_year', 'left_reason'] as $c) if (Schema::hasColumn('sm_students', $c)) $t->dropColumn($c);
        });
    }
};
