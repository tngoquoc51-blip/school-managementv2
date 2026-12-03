<?php

namespace Modules\Auth\Services;

use App\Models\User;
use Closure;
use Illuminate\Support\Carbon;
use Illuminate\Support\Facades\DB;
use Modules\Auth\Models\LoginAttempt;
use Modules\Auth\Models\LoginLockout;

/**
 * Toàn bộ logic chống dò mật khẩu:
 *   sai N lần -> khóa tạm (X phút) -> hết khóa mà còn sai -> khóa hẳn (admin mở)
 * Tài khoản KHÔNG tồn tại (tài khoản giả) cũng bị đếm & khóa y như thật
 * để kẻ tấn công không phân biệt được tài khoản nào có thật.
 */
class LoginGuardService
{
    /** Các lý do thất bại được tính vào ngưỡng chặn IP */
    public const FAIL_REASONS = ['bad_password', 'unknown_user'];

    public function normalize(string $identifier): string
    {
        return mb_substr(mb_strtolower(trim($identifier)), 0, 191);
    }

    // ------------------------------------------------------------------ IP

    /** Số giây IP còn bị chặn (0 = không bị chặn) */
    public function ipBlockedSeconds(string $ip): int
    {
        $max    = (int) config('auth_security.ip.max_failures');
        $window = (int) config('auth_security.ip.window_minutes');

        $base = LoginAttempt::where('ip', $ip)
            ->where('success', false)
            ->whereIn('reason', self::FAIL_REASONS)
            ->where('created_at', '>=', now()->subMinutes($window));

        $count = (clone $base)->count();
        if ($count < $max) {
            return 0;
        }

        // Thời điểm lần thất bại "cũ nhất cần hết hạn" để số lần tụt xuống dưới ngưỡng
        $pivot = (clone $base)->orderBy('created_at')->offset($count - $max)->limit(1)->value('created_at');
        $until = Carbon::parse($pivot)->addMinutes($window);

        return max(0, $until->getTimestamp() - time());
    }

    // --------------------------------------------------------- Trạng thái khóa

    /** @return array{type:string,seconds:int}  type: none | temp | permanent */
    public function lockState(?User $user, string $identifier): array
    {
        if ($user) {
            if ($user->status === 'locked') {
                return ['type' => 'permanent', 'seconds' => 0];
            }
            $until = $user->locked_until ? Carbon::parse($user->locked_until) : null;
            if ($until && $until->isFuture()) {
                return ['type' => 'temp', 'seconds' => $this->secondsUntil($until)];
            }
            return ['type' => 'none', 'seconds' => 0];
        }

        $ghost = LoginLockout::where('type', 'identifier')->where('key', $identifier)->first();
        if ($ghost?->is_permanent) {
            return ['type' => 'permanent', 'seconds' => 0];
        }
        if ($ghost?->locked_until && $ghost->locked_until->isFuture()) {
            return ['type' => 'temp', 'seconds' => $this->secondsUntil($ghost->locked_until)];
        }
        return ['type' => 'none', 'seconds' => 0];
    }

    // ------------------------------------------------------------ Ghi nhận sai

    /** @return array{locked:bool,permanent:bool,remaining:int,seconds:int} */
    public function registerFailure(?User $user, string $identifier, string $ip): array
    {
        return DB::transaction(function () use ($user, $identifier, $ip) {

            if ($user) {
                $subject = User::whereKey($user->id)->lockForUpdate()->first();
                $canPermanent = ! $subject->hasAnyRole((array) config('auth_security.account.never_permanent_roles'));

                $result = $this->escalate($subject, $canPermanent, function (User $u) use ($ip) {
                    $u->status       = 'locked';
                    $u->locked_at    = now();
                    $u->locked_until = null;
                    $u->lock_reason  = "Tự động khóa: tiếp tục đăng nhập sai sau khi hết khóa tạm thời (IP {$ip})";
                });

                if ($result['permanent']) {
                    $subject->tokens()->delete();
                    $this->logActivity($subject->id, 'auto_lock',
                        "Hệ thống tự khóa tài khoản {$subject->username} do đăng nhập sai nhiều lần (IP {$ip})", $ip);
                }
                return $result;
            }

            // Tài khoản giả
            $ghost = LoginLockout::where('type', 'identifier')->where('key', $identifier)->lockForUpdate()->first()
                ?? LoginLockout::create(['type' => 'identifier', 'key' => $identifier]);

            $ghost->last_attempt_at = now();
            $ghost->last_ip = $ip;

            return $this->escalate($ghost, true, function (LoginLockout $g) {
                $g->is_permanent = true;
                $g->locked_until = null;
            });
        });
    }

    /** Leo thang: đếm sai -> khóa tạm -> khóa hẳn */
    private function escalate($s, bool $canPermanent, Closure $makePermanent): array
    {
        $cfg = config('auth_security.account');

        $threshold = $s->lockout_count > 0 ? $cfg['attempts_after_unlock'] : $cfg['max_attempts'];
        $s->failed_login_attempts++;

        if ($s->failed_login_attempts < $threshold) {
            $s->save();
            return ['locked' => false, 'permanent' => false,
                    'remaining' => $threshold - $s->failed_login_attempts, 'seconds' => 0];
        }

        $s->failed_login_attempts = 0;

        if ($s->lockout_count >= $cfg['max_temp_locks']) {
            if ($canPermanent) {
                $makePermanent($s);
                $s->save();
                return ['locked' => true, 'permanent' => true, 'remaining' => 0, 'seconds' => 0];
            }
            $minutes = (int) $cfg['exempt_lock_minutes'];   // vai trò được miễn khóa hẳn
        } else {
            $s->lockout_count++;
            $minutes = (int) $cfg['lock_minutes'];
        }

        $s->locked_until = now()->addMinutes($minutes);
        if ($s instanceof User) {
            $s->locked_at   = now();
            $s->lock_reason = 'Khóa tạm thời do đăng nhập sai nhiều lần';
        }
        $s->save();

        return ['locked' => true, 'permanent' => false, 'remaining' => 0, 'seconds' => $minutes * 60];
    }

    // ------------------------------------------------------------- Thành công

    public function registerSuccess(User $user, string $ip): void
    {
        $user->forceFill([
            'failed_login_attempts' => 0,
            'lockout_count'         => 0,
            'locked_until'          => null,
            'locked_at'             => null,
            'lock_reason'           => null,
            'last_login_at'         => now(),
            'last_login_ip'         => $ip,
        ])->save();
    }

    /** Admin mở khóa */
    public function unlock(User $user): void
    {
        $user->forceFill([
            'status'                => $user->status === 'locked' ? 'active' : $user->status,
            'failed_login_attempts' => 0,
            'lockout_count'         => 0,
            'locked_until'          => null,
            'locked_at'             => null,
            'lock_reason'           => null,
        ])->save();
    }

    // ---------------------------------------------------------------- Nhật ký

    public function record(string $identifier, ?int $userId, string $ip, ?string $ua, string $reason, bool $success = false): void
    {
        LoginAttempt::create([
            'identifier'  => $identifier,
            'user_id'     => $userId,
            'ip'          => $ip,
            'user_agent'  => $ua ? mb_substr($ua, 0, 255) : null,
            'success'     => $success,
            'reason'      => $reason,
            'created_at'  => now(),
        ]);
    }

    /** Ghi vào bảng admin_activity_logs sẵn có để admin thấy trong nhật ký hoạt động */
    public function logActivity(int $userId, string $action, string $description, ?string $ip = null, ?string $ua = null): void
    {
        try {
            DB::table('admin_activity_logs')->insert([
                'user_id'     => $userId,
                'action'      => mb_substr($action, 0, 50),
                'description' => mb_substr($description, 0, 255),
                'ip'          => $ip,
                'user_agent'  => $ua ? mb_substr($ua, 0, 255) : null,
                'created_at'  => now(),
            ]);
        } catch (\Throwable $e) {
            // Không để lỗi ghi log làm hỏng luồng đăng nhập
        }
    }

    private function secondsUntil(Carbon $t): int
    {
        return max(0, $t->getTimestamp() - time());
    }
}
