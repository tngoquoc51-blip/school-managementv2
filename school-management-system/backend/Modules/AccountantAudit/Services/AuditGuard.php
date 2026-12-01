<?php

namespace Modules\AccountantAudit\Services;

use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;

/** Phân quyền, cấu hình ngưỡng và ghi lại "ai đã xem / xuất / thao tác" trên nhật ký. */
class AuditGuard
{
    /** Xem + đánh dấu rà soát + ack cảnh báo */
    public const VIEWERS = ['super_admin', 'admin', 'principal', 'vice_principal', 'accountant', 'chief_accountant', 'accountant_chief', 'ke_toan'];
    /** Đổi ngưỡng, đóng cảnh báo, xem nhật ký truy cập */
    public const MANAGERS = ['super_admin', 'admin', 'principal', 'vice_principal'];

    private ?array $settings = null;

    /**
     * Xác định người dùng hiện tại. Hỗ trợ 2 kiểu đăng nhập của hệ thống:
     *  1) Token nhân viên (/kt/login, /gv/login) lưu ở sm_staff_tokens + sm_staff_accounts
     *  2) Sanctum (bảng users + spatie roles)
     * Không có danh tính hợp lệ -> 401, nên dù route không gắn middleware vẫn không lộ dữ liệu.
     */
    public function identity(Request $r): array
    {
        if ($cached = $r->attributes->get('aud_identity')) return $cached;
        $found = null;

        $tok = $r->bearerToken() ?: $r->header('X-Staff-Token');
        if ($tok) {
            $row = DB::table('sm_staff_tokens as t')->join('sm_staff_accounts as a', 'a.id', '=', 't.staff_id')
                ->where('t.token_hash', hash('sha256', $tok))
                ->where(fn ($q) => $q->whereNull('t.expires_at')->orWhere('t.expires_at', '>', now()))
                ->where('a.status', 'active')->first(['a.id', 'a.full_name', 'a.role']);
            if ($row) $found = ['kind' => 'staff', 'id' => (int) $row->id, 'name' => $row->full_name, 'roles' => [$row->role]];
        }
        if (! $found && ($u = auth('sanctum')->user())) {
            $roles = DB::table('model_has_roles as m')->join('roles as ro', 'ro.id', '=', 'm.role_id')->where('m.model_id', $u->id)->pluck('ro.name')->all();
            $found = ['kind' => 'user', 'id' => (int) $u->id, 'name' => $u->name ?? $u->email ?? 'Người dùng', 'roles' => $roles];
        }
        abort_unless($found, 401, 'Phiên đăng nhập đã hết hạn. Vui lòng đăng nhập lại.');
        $r->attributes->set('aud_identity', $found);
        return $found;
    }

    public function roles(Request $r): array
    {
        return $this->identity($r)['roles'];
    }

    public function can(Request $r, string $ability): bool
    {
        return (bool) array_intersect($this->roles($r), $ability === 'manage' ? self::MANAGERS : self::VIEWERS);
    }

    public function need(Request $r, string $ability = 'view'): void
    {
        abort_unless($this->can($r, $ability), 403, 'Bạn không có quyền thực hiện thao tác này.');
    }

    public function actor(Request $r): string
    {
        return mb_substr($this->identity($r)['name'], 0, 80);
    }

    public function primaryRole(Request $r): string
    {
        return $this->roles($r)[0] ?? 'user';
    }

    /** Khóa chủ sở hữu cho bộ lọc đã lưu (tránh trùng id giữa nhân viên và users). */
    public function ownerId(Request $r): int
    {
        $i = $this->identity($r);
        return $i['kind'] === 'staff' ? $i['id'] : 1000000000 + $i['id'];
    }

    public function log(Request $r, string $action, string $detail): void
    {
        DB::table('sm_aud_access')->insert([
            'actor_name' => $this->actor($r), 'actor_role' => $this->primaryRole($r), 'action' => $action,
            'detail' => mb_substr($detail, 0, 255), 'ip' => $r->ip(), 'created_at' => now(),
        ]);
    }

    /** Truy vấn cảnh báo thuộc phạm vi tài chính (dùng chung cho tab Cảnh báo, chuông và tổng quan). */
    public function financeAlerts(bool $all = false)
    {
        $q = DB::table('sm_log_alerts as a')->leftJoin('sm_log_alert_rules as ru', 'ru.id', '=', 'a.rule_id')
            ->leftJoin('sm_audit_logs as l', 'l.id', '=', 'a.ref_log_id');
        if (! $all) {
            $q->where(fn ($w) => $w->where('ru.match_action', 'like', 'payment%')->orWhere('ru.match_action', 'like', 'fee%')->orWhere('ru.match_action', 'like', 'invoice%')
                ->orWhere('ru.code', 'like', '%PAYMENT%')->orWhere('ru.code', 'like', '%EXPORT%')->orWhere('ru.code', 'like', '%CRITICAL%')
                ->orWhere('l.module', 'finance')->orWhere('l.actor_role', 'accountant'));
        }
        return $q;
    }

    public function settings(): array
    {
        if ($this->settings === null) {
            $defaults = ['big_amount' => 3000000, 'off_start' => 6, 'off_end' => 21, 'pending_days' => 3, 'burst_count' => 15,
                'burst_minutes' => 10, 'recon_days' => 7, 'dispute_days' => 7, 'window_days' => 365, 'poll_sec' => 30];
            $this->settings = DB::table('sm_aud_settings')->pluck('v', 'k')->map(fn ($v) => (int) $v)->all() + $defaults;
        }
        return $this->settings;
    }

    public function forget(): void
    {
        $this->settings = null;
    }

    /** Mốc bắt đầu của cửa sổ thời gian; days = 0 nghĩa là toàn bộ. */
    public function since(Request $r): ?string
    {
        $days = (int) $r->query('days', $this->settings()['window_days']);
        return $days > 0 ? now()->subDays($days)->startOfDay()->format('Y-m-d H:i:s') : null;
    }
}
