<?php

namespace Modules\ApprovalDelegation\Services;

use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;

/**
 * Nghiệp vụ ủy quyền phê duyệt.
 * Tích hợp với module phê duyệt hiện có: gọi DgService::canApprove($staffId, $typeCode, $amount)
 * để biết một nhân sự đang được ủy quyền duyệt loại hồ sơ này hay không.
 */
class DgService
{
    public const MANAGERS = ['super_admin', 'principal'];          // xem & quản lý mọi ủy quyền
    public const VIEW_ALL = ['super_admin', 'principal', 'vice_principal'];
    public const REASONS = ['business' => 'Đi công tác', 'leave' => 'Nghỉ phép', 'meeting' => 'Dự họp / hội nghị', 'training' => 'Tập huấn', 'health' => 'Sức khỏe', 'other' => 'Lý do khác'];
    private const DEFAULTS = [
        'max_days' => '30', 'expiry_warn_days' => '3', 'require_reason' => '1', 'allow_overlap' => '0', 'max_active_per_delegator' => '2',
        'delegator_roles' => 'principal,vice_principal,super_admin', 'delegate_roles' => 'principal,vice_principal,academic,super_admin', 'locked_types' => '',
    ];

    public static function ok($data, int $code = 200) { return response()->json(['success' => true, 'data' => $data], $code); }
    public static function fail(string $m, int $code = 422) { return response()->json(['success' => false, 'message' => $m], $code); }
    public static function actor(Request $r): Actor { return $r->attributes->get('dg_actor'); }
    public static function today(): string { return now('Asia/Ho_Chi_Minh')->toDateString(); }
    public static function nowStr(): string { return now('Asia/Ho_Chi_Minh')->format('Y-m-d H:i:s'); }
    private static function csv(?string $s): array { return array_values(array_filter(array_map('trim', explode(',', (string) $s)))); }

    public static function settings(): array
    {
        $d = self::DEFAULTS;
        try { foreach (DB::table('dg_settings')->pluck('v', 'k')->all() as $k => $v) if (array_key_exists($k, $d)) $d[$k] = (string) $v; } catch (\Throwable $e) {}
        return [
            'max_days' => max(1, (int) $d['max_days']), 'expiry_warn_days' => max(0, (int) $d['expiry_warn_days']),
            'require_reason' => (int) $d['require_reason'], 'allow_overlap' => (int) $d['allow_overlap'],
            'max_active_per_delegator' => max(1, (int) $d['max_active_per_delegator']),
            'delegator_roles' => self::csv($d['delegator_roles']), 'delegate_roles' => self::csv($d['delegate_roles']), 'locked_types' => self::csv($d['locked_types']),
        ];
    }

    public static function isManager(Actor $a): bool { return $a->hasAnyRole(self::MANAGERS); }
    public static function canSeeAll(Actor $a): bool { return $a->hasAnyRole(self::VIEW_ALL); }
    public static function canManage(Actor $a, $row): bool { return self::isManager($a) || ($a->sid && (int) $row->delegator_id === $a->sid); }

    /* ---------------- truy vấn gốc ---------------- */
    public static function stateExpr(): string
    {
        return "CASE WHEN d.status='revoked' THEN 'revoked' WHEN d.to_date < ? THEN 'expired' WHEN d.from_date > ? THEN 'scheduled' ELSE 'active' END";
    }

    /** Chỉ phần JOIN (dùng để đếm tổng, tránh lẫn binding của biểu thức trạng thái). */
    public static function from()
    {
        return DB::table('sm_approval_delegations as d')
            ->join('sm_staff_accounts as a', 'a.id', '=', 'd.delegator_id')
            ->join('sm_staff_accounts as b', 'b.id', '=', 'd.delegate_id')
            ->leftJoin('dg_meta as m', 'm.delegation_id', '=', 'd.id');
    }

    /** Thêm các cột cần lấy (kèm trạng thái tính theo ngày hôm nay). */
    public static function cols($q)
    {
        $t = self::today();
        return $q->selectRaw('d.id, d.delegator_id, d.delegate_id, d.from_date, d.to_date, d.note, d.status, d.created_at, d.revoked_at,
                a.full_name as delegator_name, a.role as delegator_role, b.full_name as delegate_name, b.role as delegate_role, b.status as delegate_status,
                m.code, COALESCE(m.scope_mode, \'all\') as scope_mode, m.amount_limit, COALESCE(m.require_report,0) as require_report, m.reason_code,
                m.revoke_reason, m.revoked_by, COALESCE(m.extended_count,0) as extended_count, m.created_by_name, ' . self::stateExpr() . ' as state', [$t, $t]);
    }

    public static function base() { return self::cols(self::from()); }

    public static function applyState($q, ?string $state)
    {
        $t = self::today();
        return match ($state) {
            'active' => $q->where('d.status', 'active')->where('d.from_date', '<=', $t)->where('d.to_date', '>=', $t),
            'scheduled' => $q->where('d.status', 'active')->where('d.from_date', '>', $t),
            'expired' => $q->where('d.status', 'active')->where('d.to_date', '<', $t),
            'revoked' => $q->where('d.status', 'revoked'),
            'live' => $q->where('d.status', 'active')->where('d.to_date', '>=', $t),
            default => $q,
        };
    }

    /** Giới hạn danh sách theo quyền người xem. */
    public static function scopeToActor($q, Actor $a)
    {
        if (self::canSeeAll($a)) return $q;
        $sid = (int) $a->sid;
        return $q->where(fn ($x) => $x->where('d.delegator_id', $sid)->orWhere('d.delegate_id', $sid));
    }

    public static function hydrate($rows): array
    {
        $rows = collect($rows)->map(fn ($r) => (array) $r)->values();
        if ($rows->isEmpty()) return [];
        $ids = $rows->pluck('id')->all();
        $sc = DB::table('dg_scopes')->whereIn('delegation_id', $ids)->get(['delegation_id', 'type_code'])->groupBy('delegation_id');
        $acts = self::actCounts($ids);
        $t = self::today(); $tn = strtotime($t);
        return $rows->map(function ($r) use ($sc, $acts, $tn) {
            $r['id'] = (int) $r['id']; $r['delegator_id'] = (int) $r['delegator_id']; $r['delegate_id'] = (int) $r['delegate_id'];
            $r['scopes'] = isset($sc[$r['id']]) ? $sc[$r['id']]->pluck('type_code')->all() : [];
            $r['acts'] = (int) ($acts[$r['id']] ?? 0);
            $r['amount_limit'] = $r['amount_limit'] !== null ? (float) $r['amount_limit'] : null;
            $f = strtotime($r['from_date']); $e = strtotime($r['to_date']);
            $r['days_total'] = (int) round(($e - $f) / 86400) + 1;
            $r['days_left'] = $r['state'] === 'active' ? (int) round(($e - $tn) / 86400) : ($r['state'] === 'scheduled' ? (int) round(($f - $tn) / 86400) : null);
            $r['reason_label'] = self::REASONS[$r['reason_code'] ?? ''] ?? null;
            return $r;
        })->all();
    }

    /** Số hồ sơ đã được bên nhận xử lý trong thời gian ủy quyền. */
    public static function actCounts(array $ids): array
    {
        if (! $ids) return [];
        try {
            return DB::table('sm_approval_delegations as d')
                ->join('sm_approval_events as e', function ($j) {
                    $j->on('e.actor_id', '=', 'd.delegate_id')->where('e.actor_type', '<>', 'requester')
                        ->whereIn('e.action', ['approve', 'reject', 'return', 'forward'])
                        ->whereRaw('e.created_at >= d.from_date')->whereRaw('e.created_at < DATE_ADD(d.to_date, INTERVAL 1 DAY)');
                })
                ->whereIn('d.id', $ids)->groupBy('d.id')->selectRaw('d.id, COUNT(e.id) c')->pluck('c', 'id')->all();
        } catch (\Throwable $e) { return []; }
    }

    public static function find(int $id)
    {
        $r = self::base()->where('d.id', $id)->first();
        return $r ? self::hydrate([$r])[0] : null;
    }

    public static function types(): array
    {
        return DB::table('sm_approval_types')->orderBy('sort_order')->get(['code', 'name', 'description', 'icon', 'sla_hours', 'approver_role', 'is_active'])->map(fn ($x) => (array) $x)->all();
    }

    /* ---------------- quyền duyệt ---------------- */
    public static function levelOk(?string $delegatorRole, ?string $approverRole): bool
    {
        if (in_array($delegatorRole, ['super_admin', 'principal'], true)) return true;
        if ($delegatorRole === 'vice_principal') return in_array($approverRole, ['vice_principal', 'academic', null, ''], true);
        return $approverRole === $delegatorRole;
    }

    /** @return array{0:bool,1:?string} */
    public static function covers(array $dg, string $typeCode, ?string $approverRole, ?float $amount): array
    {
        $s = self::settings();
        if (in_array($typeCode, $s['locked_types'], true)) return [false, 'Loại hồ sơ này không được phép ủy quyền'];
        if (($dg['scope_mode'] ?? 'all') === 'types' && ! in_array($typeCode, $dg['scopes'] ?? [], true)) return [false, 'Ngoài phạm vi ủy quyền'];
        if (! self::levelOk($dg['delegator_role'] ?? null, $approverRole)) return [false, 'Vượt cấp phê duyệt của người ủy quyền'];
        if (($dg['amount_limit'] ?? null) !== null && $amount !== null && $amount > (float) $dg['amount_limit']) return [false, 'Vượt hạn mức ' . number_format((float) $dg['amount_limit'], 0, ',', '.') . 'đ'];
        return [true, null];
    }

    /** Ủy quyền đang hiệu lực mà nhân sự này là bên nhận. */
    public static function activeFor(int $staffId): array
    {
        $q = self::applyState(self::base(), 'active')->where('d.delegate_id', $staffId)->where('a.status', 'active');
        return self::hydrate($q->get());
    }

    /** Dùng cho module phê duyệt hiện có: nhân sự $staffId có đang được ủy quyền duyệt hồ sơ loại $typeCode (số tiền $amount) không? */
    public static function canApprove(int $staffId, string $typeCode, ?float $amount = null): array
    {
        $ap = DB::table('sm_approval_types')->where('code', $typeCode)->value('approver_role');
        $why = [];
        foreach (self::activeFor($staffId) as $dg) {
            [$ok, $reason] = self::covers($dg, $typeCode, $ap, $amount);
            if ($ok) return ['allowed' => true, 'delegation' => $dg, 'reason' => null];
            $why[] = ($dg['code'] ?: '#' . $dg['id']) . ': ' . $reason;
        }
        return ['allowed' => false, 'delegation' => null, 'reason' => $why ? implode('; ', $why) : 'Không có ủy quyền nào đang hiệu lực'];
    }

    /* ---------------- kiểm tra hợp lệ ---------------- */
    private static function scopesOverlap(array $a, array $b): bool
    {
        if (($a['scope_mode'] ?? 'all') === 'all' || ($b['scope_mode'] ?? 'all') === 'all') return true;
        return (bool) array_intersect($a['scopes'] ?? [], $b['scopes'] ?? []);
    }

    /**
     * @return array{0:?array,1:?string} [dữ liệu sạch, thông báo lỗi]
     */
    public static function validate(array $in, Actor $a, ?array $cur): array
    {
        $s = self::settings(); $today = self::today();
        $state = $cur['state'] ?? null;

        if ($cur) {
            $delegator = (int) $cur['delegator_id'];
        } elseif (self::isManager($a) && ! empty($in['delegator_id'])) {
            $delegator = (int) $in['delegator_id'];
        } else {
            $delegator = (int) $a->sid;
        }
        if (! $delegator) return [null, 'Chưa xác định được người ủy quyền. Hãy chọn người ủy quyền.'];
        $dgr = DB::table('sm_staff_accounts')->where('id', $delegator)->first(['id', 'full_name', 'role', 'status']);
        if (! $dgr || $dgr->status !== 'active') return [null, 'Người ủy quyền không tồn tại hoặc đã bị khóa.'];
        if (! in_array($dgr->role, $s['delegator_roles'], true)) return [null, 'Vai trò của người ủy quyền không được phép ủy quyền theo quy tắc của trường.'];

        $delegate = ($cur && $state === 'active') ? (int) $cur['delegate_id'] : (int) ($in['delegate_id'] ?? 0);
        if (! $delegate) return [null, 'Hãy chọn người được ủy quyền.'];
        if ($delegate === $delegator) return [null, 'Không thể tự ủy quyền cho chính mình.'];
        $dge = DB::table('sm_staff_accounts')->where('id', $delegate)->first(['id', 'full_name', 'role', 'status']);
        if (! $dge || $dge->status !== 'active') return [null, 'Người được ủy quyền không tồn tại hoặc đang bị khóa.'];
        if (! in_array($dge->role, $s['delegate_roles'], true)) return [null, 'Vai trò “' . $dge->role . '” không nằm trong danh sách được nhận ủy quyền.'];

        $re = '/^\d{4}-\d{2}-\d{2}$/';
        $from = ($cur && $state === 'active') ? $cur['from_date'] : (string) ($in['from_date'] ?? '');
        $to = (string) ($in['to_date'] ?? '');
        if (! preg_match($re, $from) || ! preg_match($re, $to) || ! strtotime($from) || ! strtotime($to)) return [null, 'Ngày bắt đầu / kết thúc không hợp lệ.'];
        if ($to < $from) return [null, 'Ngày kết thúc phải sau hoặc bằng ngày bắt đầu.'];
        if (! $cur && $from < $today) return [null, 'Ngày bắt đầu không được ở quá khứ.'];
        if ($to < $today) return [null, 'Ngày kết thúc không được ở quá khứ.'];
        $days = (int) round((strtotime($to) - strtotime($from)) / 86400) + 1;
        if ($days > $s['max_days']) return [null, "Thời hạn tối đa {$s['max_days']} ngày (bạn chọn {$days} ngày). Có thể chỉnh trong Quy tắc."];

        $note = trim((string) ($in['note'] ?? ''));
        if ($s['require_reason'] && mb_strlen($note) < 5) return [null, 'Hãy ghi lý do / nội dung ủy quyền (ít nhất 5 ký tự).'];
        if (mb_strlen($note) > 255) return [null, 'Lý do tối đa 255 ký tự.'];

        $mode = ($in['scope_mode'] ?? 'all') === 'types' ? 'types' : 'all';
        $scopes = [];
        if ($mode === 'types') {
            $all = DB::table('sm_approval_types')->pluck('code')->all();
            $scopes = array_values(array_unique(array_filter((array) ($in['scopes'] ?? []), fn ($c) => in_array($c, $all, true))));
            $scopes = array_values(array_diff($scopes, $s['locked_types']));
            if (! $scopes) return [null, 'Hãy chọn ít nhất một loại hồ sơ được ủy quyền.'];
        }
        $limit = $in['amount_limit'] ?? null;
        if ($limit === '' || $limit === null) $limit = null;
        elseif (! is_numeric($limit) || (float) $limit < 0) return [null, 'Hạn mức không hợp lệ.'];
        else $limit = (float) $limit;
        $reason = $in['reason_code'] ?? null;
        if ($reason && ! isset(self::REASONS[$reason])) $reason = 'other';

        // ---- xung đột ----
        $self = ['scope_mode' => $mode, 'scopes' => $scopes];
        $ov = self::hydrate(self::base()->where('d.status', 'active')->where('d.from_date', '<=', $to)->where('d.to_date', '>=', $from)
            ->when($cur, fn ($q) => $q->where('d.id', '<>', $cur['id']))->get());
        $mine = 0;
        foreach ($ov as $o) {
            $lab = ($o['code'] ?: '#' . $o['id']) . ' (' . date('d/m', strtotime($o['from_date'])) . '–' . date('d/m', strtotime($o['to_date'])) . ')';
            if ($o['delegator_id'] === $delegator && self::scopesOverlap($self, $o)) {
                if ($o['delegate_id'] === $delegate) return [null, "Đã có ủy quyền {$lab} cho cùng người nhận trong thời gian này. Hãy gia hạn hoặc thu hồi ủy quyền cũ."];
                if (! $s['allow_overlap']) return [null, "Bạn đã ủy quyền {$lab} cho {$o['delegate_name']} cùng phạm vi trong thời gian này."];
            }
            if ($o['delegator_id'] === $delegator) $mine++;
            if ($o['delegate_id'] === $delegator) return [null, "{$dgr->full_name} đang là người được ủy quyền {$lab} nên không thể ủy quyền tiếp (không cho phép ủy quyền chuỗi)."];
            if ($o['delegator_id'] === $delegate) return [null, "{$dge->full_name} đang ủy quyền cho {$o['delegate_name']} {$lab} nên không thể nhận ủy quyền trong thời gian này."];
        }
        if ($mine >= $s['max_active_per_delegator']) return [null, "Người ủy quyền đã có {$mine} ủy quyền trùng thời gian (tối đa {$s['max_active_per_delegator']})."];

        return [[
            'delegator_id' => $delegator, 'delegate_id' => $delegate, 'from_date' => $from, 'to_date' => $to, 'note' => $note ?: null,
            'scope_mode' => $mode, 'scopes' => $scopes, 'amount_limit' => $limit, 'require_report' => empty($in['require_report']) ? 0 : 1, 'reason_code' => $reason ?: null,
            'delegator_name' => $dgr->full_name, 'delegate_name' => $dge->full_name, 'days' => $days,
        ], null];
    }

    /* ---------------- nhật ký & thông báo ---------------- */
    public static function log(?int $did, ?string $code, string $action, Actor $a, string $detail): void
    {
        try {
            DB::table('dg_logs')->insert(['delegation_id' => $did, 'code' => $code, 'action' => $action, 'actor_id' => $a->sid, 'actor_name' => $a->name, 'detail' => mb_substr($detail, 0, 500), 'created_at' => self::nowStr()]);
        } catch (\Throwable $e) {}
    }

    public static function notify(?int $staffId, ?int $did, string $level, string $title, ?string $body = null): void
    {
        if (! $staffId) return;
        try {
            DB::table('dg_notices')->insert(['staff_id' => $staffId, 'delegation_id' => $did, 'level' => $level, 'title' => mb_substr($title, 0, 160), 'body' => $body ? mb_substr($body, 0, 500) : null, 'created_at' => self::nowStr()]);
        } catch (\Throwable $e) {}
    }

    public static function nextCode(int $id): string { return sprintf('UQ-%s-%04d', date('Y'), $id); }

    public static function syncMeta(): void
    {
        try {
            DB::statement("INSERT IGNORE INTO dg_meta (delegation_id, code, scope_mode) SELECT d.id, CONCAT('UQ-', YEAR(d.created_at), '-', LPAD(d.id, 4, '0')), 'all' FROM sm_approval_delegations d");
        } catch (\Throwable $e) {}
    }

    /** Phát thông báo tự động: bắt đầu hiệu lực, sắp hết hạn, đã hết hạn. Chạy mỗi lần mở trang, an toàn khi chạy lặp. */
    public static function sweep(): void
    {
        self::syncMeta();
        $t = self::today(); $s = self::settings(); $now = self::nowStr();
        try {
            $warnTo = date('Y-m-d', strtotime($t . ' +' . $s['expiry_warn_days'] . ' day'));
            $rows = DB::table('sm_approval_delegations as d')->join('dg_meta as m', 'm.delegation_id', '=', 'd.id')->where('d.status', 'active')
                ->get(['d.id', 'd.delegator_id', 'd.delegate_id', 'd.from_date', 'd.to_date', 'm.code', 'm.started_notified_at', 'm.warned_at', 'm.expired_notified_at']);
            foreach ($rows as $r) {
                $c = $r->code ?: ('#' . $r->id);
                if ($r->from_date <= $t && $r->to_date >= $t && ! $r->started_notified_at) {
                    self::notify((int) $r->delegate_id, (int) $r->id, 'ok', "Ủy quyền {$c} đã có hiệu lực", 'Từ hôm nay bạn có thể xử lý các hồ sơ được ủy quyền tại mục “Việc được ủy quyền”.');
                    DB::table('dg_meta')->where('delegation_id', $r->id)->update(['started_notified_at' => $now]);
                }
                if ($r->from_date <= $t && $r->to_date >= $t && $r->to_date <= $warnTo && ! $r->warned_at) {
                    $left = (int) round((strtotime($r->to_date) - strtotime($t)) / 86400);
                    $msg = $left <= 0 ? 'Hết hạn vào hôm nay.' : "Còn {$left} ngày (đến " . date('d/m/Y', strtotime($r->to_date)) . ').';
                    self::notify((int) $r->delegator_id, (int) $r->id, 'warn', "Ủy quyền {$c} sắp hết hạn", $msg . ' Có thể gia hạn tại mục Ủy quyền.');
                    self::notify((int) $r->delegate_id, (int) $r->id, 'warn', "Ủy quyền {$c} sắp hết hạn", $msg);
                    DB::table('dg_meta')->where('delegation_id', $r->id)->update(['warned_at' => $now]);
                }
                if ($r->to_date < $t && ! $r->expired_notified_at) {
                    self::notify((int) $r->delegator_id, (int) $r->id, 'info', "Ủy quyền {$c} đã hết hạn", 'Quyền duyệt thay đã chấm dứt tự động.');
                    self::notify((int) $r->delegate_id, (int) $r->id, 'info', "Ủy quyền {$c} đã hết hạn", 'Bạn không còn quyền duyệt thay theo ủy quyền này.');
                    DB::table('dg_meta')->where('delegation_id', $r->id)->update(['expired_notified_at' => $now]);
                }
            }
        } catch (\Throwable $e) {}
    }

    public static function csvResponse(string $name, array $head, array $rows)
    {
        $esc = fn ($v) => '"' . str_replace('"', '""', (string) ($v ?? '')) . '"';
        $out = "\xEF\xBB\xBF" . implode(',', array_map($esc, $head)) . "\r\n";
        foreach ($rows as $r) $out .= implode(',', array_map($esc, $r)) . "\r\n";
        return response($out, 200, ['Content-Type' => 'text/csv; charset=UTF-8', 'Content-Disposition' => 'attachment; filename="' . $name . '"']);
    }
}
