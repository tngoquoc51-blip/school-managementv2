<?php

namespace App\Console\Commands;

use App\Models\User;
use Illuminate\Console\Command;
use Modules\Auth\Services\LoginGuardService;

/**
 * Cứu hộ khi chính admin bị khóa:  php artisan auth:unlock admin
 */
class UnlockAccount extends Command
{
    protected $signature = 'auth:unlock {identifier : email hoặc username}';
    protected $description = 'Mở khóa tài khoản đăng nhập (dùng khi admin bị khóa)';

    public function handle(LoginGuardService $guard): int
    {
        $id = $guard->normalize($this->argument('identifier'));
        $user = User::where('email', $id)->orWhere('username', $id)->first();

        if (! $user) {
            $this->error('Không tìm thấy tài khoản.');
            return self::FAILURE;
        }

        $guard->unlock($user);
        $this->info("Đã mở khóa: {$user->name} ({$user->username})");

        return self::SUCCESS;
    }
}
