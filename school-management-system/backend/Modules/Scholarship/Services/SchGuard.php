<?php

namespace Modules\Scholarship\Services;

use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;

/** Xác thực, phân quyền, cấu hình và ghi nhật ký cho module Học bổng & hỗ trợ. */
class SchGuard
{
    public const VIEWERS = ['super_admin', 'admin', 'principal', 'vice_principal', 'accountant', 'chief_accountant', 'ke_toan'];
    public const MANAGERS = ['super_admin', 'admin', 'principal', 'vice_principal'];

    private ?array $settings = null;

    /**
     * Danh tính hiện tại: token nhân viên (sm_staff_tokens) hoặc Sanctum (users + spatie roles).
     * Không hợp lệ -> 401, nên route không cần gắn middleware vẫn an toàn.
     */
    public function identity(Request $r): array
    {
        if ($c = $r->attributes->get('sch_identity')) return $c;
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
        $r->attributes->set('sch_identity', $found);
        return $found;
    }

    public function can(Request $r, string $ability = 'view'): bool
    {
        return (bool) array_intersect($this->identity($r)['roles'], $ability === 'manage' ? self::MANAGERS : self::VIEWERS);
    }

    public function need(Request $r, string $ability = 'view'): void
    {
        abort_unless($this->can($r, $ability), 403, $ability === 'manage' ? 'Thao tác này cần Ban giám hiệu thực hiện.' : 'Bạn không có quyền thực hiện thao tác này.');
    }

    public function actor(Request $r): string
    {
        return mb_substr($this->identity($r)['name'], 0, 80);
    }

    public function settings(): array
    {
        if ($this->settings === null) {
            $d = ['w_gpa' => 50, 'w_conduct' => 20, 'w_need' => 30, 'approval_limit' => 3000000, 'review_sla_days' => 7, 'low_fund_pct' => 15, 'close_soon_days' => 7];
            $db = DB::table('sm_sch_settings')->pluck('v', 'k')->all();
            $this->settings = array_map(fn ($v) => is_numeric($v) ? (int) $v : $v, $db) + $d + ['default_method' => 'wallet'];
        }
        return $this->settings;
    }

    public function forget(): void
    {
        $this->settings = null;
    }

    public function year(Request $r): int
    {
        return (int) ($r->query('year_id') ?: DB::table('sm_school_years')->where('is_current', 1)->value('id') ?: DB::table('sm_school_years')->max('id'));
    }

    public function log(string $entity, ?int $id, ?int $studentId, string $action, string $summary, Request $r): void
    {
        DB::table('sm_sch_logs')->insert(['entity' => $entity, 'entity_id' => $id, 'student_id' => $studentId, 'action' => $action,
            'summary' => mb_substr($summary, 0, 255), 'actor_name' => $this->actor($r), 'created_at' => now()]);
    }

    public static function vnd($n): string
    {
        return number_format((int) $n, 0, ',', '.') . 'đ';
    }
}
