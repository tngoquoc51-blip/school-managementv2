<?php

namespace Modules\Auth\Services;

use App\Models\User;
use Illuminate\Http\Exceptions\HttpResponseException;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Hash;
use Illuminate\Support\Str;
use Modules\Setting\Services\SettingService;
use Modules\User\Models\UserLoginHistory;
use Modules\User\Support\ActivityLogger;

class AuthService
{
    private static ?string $dummyHash = null;

    /** Thứ tự ưu tiên để chọn vai trò chính */
    private const PRIORITY = [
        'super_admin', 'admin', 'principal', 'vice_principal',
        'academic', 'giao_vu', 'teacher', 'homeroom_teacher',
        'accountant', 'parent', 'student',
    ];

    public function __construct(
        private LoginGuardService $guard,
        private SettingService $settings,
    ) {}

    /**
     * Thành công: trả mảng. Thất bại: ném HttpResponseException (JSON)
     * 401 bad_credentials | 423 temp_locked / account_locked | 429 ip_blocked | 403 no_role / not_active
     */
    public function login(Request $request, string $identifier, string $password): array
    {
        $ip = (string) $request->ip();
        $ua = $request->userAgent();
        $id = $this->guard->normalize($identifier);

        $this->applySettings();

        // 1) IP đang bị chặn
        if (($sec = $this->guard->ipBlockedSeconds($ip)) > 0) {
            $this->guard->record($id, null, $ip, $ua, 'ip_blocked');
            $this->deny(429, 'ip_blocked',
                'Có quá nhiều lần đăng nhập sai từ mạng của bạn. Vui lòng thử lại sau.', ['retry_after' => $sec]);
        }

        $user = User::query()
            ->where(function ($q) use ($id) {
                $q->where('username', $id)->orWhere('email', $id);
                if (! str_contains($id, '@')) {
                    $q->orWhere('email', $id . '@thpt.edu.vn');
                }
            })
            ->first();

        // 2) Đang bị khóa (kiểm tra TRƯỚC khi xét mật khẩu)
        $lock = $this->guard->lockState($user, $id);
        if ($lock['type'] === 'temp') {
            $this->guard->record($id, $user?->id, $ip, $ua, 'locked');
            $this->deny(423, 'temp_locked',
                'Tài khoản đang bị khóa tạm thời do nhập sai nhiều lần.', ['retry_after' => $lock['seconds']]);
        }
        if ($lock['type'] === 'permanent') {
            $this->guard->record($id, $user?->id, $ip, $ua, 'locked');
            $this->deny(423, 'account_locked',
                'Tài khoản đã bị khóa. Vui lòng liên hệ quản trị viên để được mở khóa.', ['permanent' => true]);
        }

        // 3) Mật khẩu (luôn chạy Hash::check để thời gian phản hồi như nhau)
        self::$dummyHash ??= Hash::make(Str::random(16));
        $passwordOk = Hash::check($password, $user?->password ?? self::$dummyHash);

        if (! $user || ! $passwordOk) {
            $r = $this->guard->registerFailure($user, $id, $ip);
            $this->guard->record($id, $user?->id, $ip, $ua, $user ? 'bad_password' : 'unknown_user');

            if ($user) {
                $this->safely(fn () => UserLoginHistory::record($user->id, $request, 'failed'));
            }

            if ($r['locked'] && $r['permanent']) {
                $this->deny(423, 'account_locked',
                    'Bạn vẫn nhập sai sau khi hết thời gian khóa. Tài khoản đã bị khóa, vui lòng liên hệ quản trị viên.',
                    ['permanent' => true]);
            }
            if ($r['locked']) {
                $this->deny(423, 'temp_locked',
                    'Bạn đã nhập sai quá nhiều lần. Tài khoản bị khóa tạm thời.', ['retry_after' => $r['seconds']]);
            }
            $this->deny(401, 'bad_credentials',
                'Mã đăng nhập hoặc mật khẩu không đúng.', ['remaining_attempts' => $r['remaining']]);
        }

        // 4) Trạng thái tài khoản
        if (($user->status ?? 'active') !== 'active') {
            $this->guard->record($id, $user->id, $ip, $ua, 'not_active');
            $this->deny(403, 'not_active', 'Tài khoản chưa được kích hoạt hoặc đã ngừng hoạt động.');
        }

        // 5) Phải có vai trò
        $roles = $this->resolveRoles($user);
        if (empty($roles)) {
            $this->guard->record($id, $user->id, $ip, $ua, 'no_role');
            $this->deny(403, 'no_role', 'Tài khoản chưa được cấp vai trò. Vui lòng liên hệ quản trị viên.');
        }

        // 6) Thành công
        $this->guard->registerSuccess($user, $ip);
        $this->guard->record($id, $user->id, $ip, $ua, 'success', true);

        $minutes  = (int) config('auth_security.token_ttl_minutes'); // mặc định 12 giờ, đổi bằng AUTH_TOKEN_TTL trong .env
        $newToken = $user->createToken('web', ['*'], now()->addMinutes($minutes));

        $this->safely(fn () => UserLoginHistory::record($user->id, $request, 'success', $newToken->accessToken->id));
        $this->safely(fn () => ActivityLogger::log($user->id, 'login', 'Đăng nhập hệ thống', $request));

        $primary = 'student';
        foreach (self::PRIORITY as $r) {
            if (in_array($r, $roles, true)) {
                $primary = $r;
                break;
            }
        }

        return [
            'success'            => true,
            'token'              => $newToken->plainTextToken,
            'expires_in_minutes' => $minutes,
            'user'               => [
                'id'       => $user->id,
                'name'     => $user->name,
                'email'    => $user->email,
                'username' => $user->username,
                'avatar'   => $user->avatar ?? null,
            ],
            'roles'              => array_values($roles),
            'role'               => $primary,
        ];
    }

    /** Vai trò thật trong DB; nếu bật cờ legacy thì đoán theo tên cho tài khoản chưa gán (KHÔNG mặc định student) */
    private function resolveRoles(User $user): array
    {
        $roles = [];
        try {
            $roles = $user->getRoleNames()->values()->all();
        } catch (\Throwable $e) {
            $roles = [];
        }

        if ($roles || ! config('auth_security.legacy_role_fallback')) {
            return $roles;
        }

        $uname = strtolower((string) ($user->username ?? ''));
        $email = strtolower((string) ($user->email ?? ''));

        if (preg_match('/^hs\d+/i', $uname) || str_contains($email, '@student.')) {
            return ['student'];
        }
        if (in_array($uname, ['giaovu', 'academic'], true) || str_contains($email, 'giaovu') || str_contains($email, 'academic')) {
            return ['academic'];
        }
        if (str_starts_with($uname, 'gv') || str_contains($email, 'teacher') || str_contains($email, '@gv.')) {
            return ['teacher'];
        }

        return []; // không đoán quyền admin/BGH và không mặc định student
    }

    /** [CÀI ĐẶT HỆ THỐNG > Bảo mật]: số lần sai và số phút khóa do admin chỉnh */
    private function applySettings(): void
    {
        $max  = (int) $this->setting('max_login_attempts', config('auth_security.account.max_attempts'));
        $lock = (int) $this->setting('lockout_minutes', config('auth_security.account.lock_minutes'));

        config([
            'auth_security.account.max_attempts' => max(1, $max),
            'auth_security.account.lock_minutes' => max(1, $lock),
        ]);
    }

    private function setting(string $key, mixed $default): mixed
    {
        try {
            return $this->settings->get('security', $key, $default);
        } catch (\Throwable $e) {
            return $default;
        }
    }

    /** Các tính năng phụ (lịch sử, nhật ký) lỗi thì không được làm hỏng đăng nhập */
    private function safely(callable $fn): void
    {
        try {
            $fn();
        } catch (\Throwable $e) {
            report($e);
        }
    }

    private function deny(int $status, string $code, string $message, array $extra = []): never
    {
        $response = response()->json(
            array_merge(['success' => false, 'code' => $code, 'message' => $message], $extra),
            $status
        );
        if (isset($extra['retry_after'])) {
            $response->header('Retry-After', (string) $extra['retry_after']);
        }
        throw new HttpResponseException($response);
    }
}
