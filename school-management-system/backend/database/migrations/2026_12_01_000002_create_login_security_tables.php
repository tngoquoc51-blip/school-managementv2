<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        // Nhật ký mọi lần đăng nhập (thành công / thất bại)
        if (! Schema::hasTable('login_attempts')) {
            Schema::create('login_attempts', function (Blueprint $t) {
                $t->id();
                $t->string('identifier', 191)->index();
                $t->unsignedBigInteger('user_id')->nullable()->index();
                $t->string('ip', 45);
                $t->string('user_agent', 255)->nullable();
                $t->boolean('success')->default(false);
                $t->string('reason', 30)->nullable();
                $t->timestamp('created_at')->nullable()->index();
                $t->index(['ip', 'success', 'created_at']);
            });
        }

        // Khóa cho tên đăng nhập KHÔNG tồn tại (tài khoản giả do kẻ tấn công dò)
        if (! Schema::hasTable('login_lockouts')) {
            Schema::create('login_lockouts', function (Blueprint $t) {
                $t->id();
                $t->string('type', 20)->default('identifier');
                $t->string('key', 191);
                $t->unsignedSmallInteger('failed_login_attempts')->default(0);
                $t->unsignedTinyInteger('lockout_count')->default(0);
                $t->timestamp('locked_until')->nullable();
                $t->boolean('is_permanent')->default(false);
                $t->timestamp('last_attempt_at')->nullable();
                $t->string('last_ip', 45)->nullable();
                $t->timestamps();
                $t->unique(['type', 'key']);
            });
        }
    }

    public function down(): void
    {
        Schema::dropIfExists('login_lockouts');
        Schema::dropIfExists('login_attempts');
    }
};
