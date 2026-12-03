<?php

namespace Modules\Auth\Controllers;

use Illuminate\Routing\Controller;
use App\Models\User;
use Illuminate\Http\Request;
use Modules\Auth\Models\LoginAttempt;
use Modules\Auth\Models\LoginLockout;
use Modules\Auth\Services\LoginGuardService;

/** Chỉ super_admin (xem Routes/api.php) */
class AccountSecurityController extends Controller
{
    public function __construct(private LoginGuardService $guard) {}

    /** Danh sách tài khoản đang bị khóa (hẳn hoặc tạm) */
    public function locked()
    {
        $users = User::with('roles:id,name')
            ->where(fn ($q) => $q->where('status', 'locked')->orWhere('locked_until', '>', now()))
            ->orderByDesc('locked_at')
            ->limit(500)
            ->get()
            ->map(fn (User $u) => [
                'id'            => $u->id,
                'name'          => $u->name,
                'username'      => $u->username,
                'email'         => $u->email,
                'roles'         => $u->roles->pluck('name'),
                'status'        => $u->status,
                'permanent'     => $u->status === 'locked',
                'locked_at'     => $u->locked_at,
                'locked_until'  => $u->locked_until,
                'lock_reason'   => $u->lock_reason,
            ]);

        return response()->json(['success' => true, 'data' => $users]);
    }

    /** Mở khóa tài khoản */
    public function unlock(Request $request, int $id)
    {
        $user = User::findOrFail($id);
        $this->guard->unlock($user);

        $this->guard->logActivity($request->user()->id, 'unlock_user',
            "Mở khóa tài khoản {$user->username} (#{$user->id})", $request->ip(), $request->userAgent());

        return response()->json(['success' => true, 'message' => 'Đã mở khóa tài khoản.']);
    }

    /** Admin khóa thủ công */
    public function lock(Request $request, int $id)
    {
        $data = $request->validate(['reason' => 'nullable|string|max:200']);
        $user = User::findOrFail($id);

        if ($user->id === $request->user()->id) {
            return response()->json(['success' => false, 'message' => 'Không thể tự khóa tài khoản của mình.'], 422);
        }

        $user->forceFill([
            'status'      => 'locked',
            'locked_at'   => now(),
            'locked_until'=> null,
            'lock_reason' => $data['reason'] ?? 'Khóa bởi quản trị viên',
        ])->save();
        $user->tokens()->delete();

        $this->guard->logActivity($request->user()->id, 'lock_user',
            "Khóa tài khoản {$user->username} (#{$user->id})", $request->ip(), $request->userAgent());

        return response()->json(['success' => true, 'message' => 'Đã khóa tài khoản.']);
    }

    /** Nhật ký đăng nhập (có phân trang + lọc) */
    public function attempts(Request $request)
    {
        $q = LoginAttempt::query()->orderByDesc('id');

        if ($request->filled('success')) {
            $q->where('success', $request->boolean('success'));
        }
        if ($request->filled('ip')) {
            $q->where('ip', $request->input('ip'));
        }
        if ($request->filled('q')) {
            $q->where('identifier', 'like', '%' . $request->input('q') . '%');
        }

        $p = $q->paginate(min((int) $request->input('per_page', 20), 100));

        return response()->json(['success' => true, 'data' => [
            'items' => $p->items(), 'total' => $p->total(),
            'page' => $p->currentPage(), 'last_page' => $p->lastPage(),
        ]]);
    }

    /** Nguồn đáng ngờ: IP có nhiều lần thất bại + tên đăng nhập giả bị khóa */
    public function suspicious()
    {
        $ips = LoginAttempt::selectRaw('ip, COUNT(*) AS failures, COUNT(DISTINCT identifier) AS identifiers, MAX(created_at) AS last_at')
            ->where('success', false)
            ->whereIn('reason', ['bad_password', 'unknown_user', 'ip_blocked'])
            ->where('created_at', '>=', now()->subDay())
            ->groupBy('ip')
            ->havingRaw('COUNT(*) >= 5')
            ->orderByDesc('failures')
            ->limit(100)
            ->get();

        $ghosts = LoginLockout::where('type', 'identifier')
            ->orderByDesc('last_attempt_at')->limit(200)->get();

        return response()->json(['success' => true, 'data' => ['ips' => $ips, 'fake_accounts' => $ghosts]]);
    }

    /** Gỡ chặn 1 IP sớm (ví dụ IP chung của trường) - giữ lại bản ghi, chỉ đánh dấu đã gỡ */
    public function unblockIp(Request $request)
    {
        $data = $request->validate(['ip' => 'required|string|max:45']);

        LoginAttempt::where('ip', $data['ip'])
            ->where('success', false)
            ->whereIn('reason', LoginGuardService::FAIL_REASONS)
            ->update(['reason' => 'cleared']);

        $this->guard->logActivity($request->user()->id, 'unblock_ip',
            "Gỡ chặn IP {$data['ip']}", $request->ip(), $request->userAgent());

        return response()->json(['success' => true, 'message' => 'Đã gỡ chặn IP.']);
    }

    /** Xóa bản ghi khóa của tên đăng nhập giả */
    public function clearFake(int $id)
    {
        LoginLockout::whereKey($id)->delete();

        return response()->json(['success' => true, 'message' => 'Đã xóa.']);
    }
}
