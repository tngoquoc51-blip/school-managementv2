<?php

namespace Modules\ApprovalDelegation\Controllers;

use Illuminate\Http\Request;
use Illuminate\Routing\Controller;
use Illuminate\Support\Facades\DB;
use Modules\ApprovalDelegation\Services\DgService as S;

class DelegationController extends Controller
{
    /* ---------- dữ liệu nền cho giao diện ---------- */
    public function meta(Request $r)
    {
        $a = S::actor($r); S::sweep(); $s = S::settings();
        $staff = DB::table('sm_staff_accounts')->where('status', 'active')->orderBy('full_name')->get(['id', 'full_name', 'username', 'role'])
            ->map(fn ($x) => ['id' => (int) $x->id, 'name' => $x->full_name, 'username' => $x->username, 'role' => $x->role])->all();
        $canCreate = $a->sid ? in_array(DB::table('sm_staff_accounts')->where('id', $a->sid)->value('role'), $s['delegator_roles'], true) : false;
        if (S::isManager($a)) $canCreate = true;
        $tpl = DB::table('dg_templates')->where('is_active', 1)->orderBy('id')->get()->map(fn ($t) => [
            'id' => (int) $t->id, 'name' => $t->name, 'description' => $t->description, 'reason_code' => $t->reason_code, 'scope_mode' => $t->scope_mode,
            'types' => array_values(array_filter(array_map('trim', explode(',', (string) $t->type_codes)))), 'amount_limit' => $t->amount_limit !== null ? (float) $t->amount_limit : null,
            'days' => (int) $t->days, 'note' => $t->note,
        ])->all();
        return S::ok([
            'today' => S::today(),
            'me' => ['id' => $a->sid, 'name' => $a->name, 'roles' => $a->roles, 'is_manager' => S::isManager($a), 'can_see_all' => S::canSeeAll($a), 'can_create' => $canCreate],
            'staff' => $staff, 'types' => S::types(), 'reasons' => S::REASONS, 'settings' => $s, 'templates' => $tpl,
            'unread' => $a->sid ? (int) DB::table('dg_notices')->where('staff_id', $a->sid)->whereNull('read_at')->count() : 0,
        ]);
    }

    /* ---------- tổng quan ---------- */
    public function overview(Request $r)
    {
        $a = S::actor($r); S::sweep(); $s = S::settings(); $t = S::today();
        $scoped = fn () => S::scopeToActor(S::base(), $a);
        $count = fn ($st) => (int) S::scopeToActor(S::applyState(DB::table('sm_approval_delegations as d')->join('sm_staff_accounts as a', 'a.id', '=', 'd.delegator_id'), $st), $a)->count();

        $warnTo = date('Y-m-d', strtotime($t . ' +' . $s['expiry_warn_days'] . ' day'));
        $expiring = S::hydrate(S::applyState($scoped(), 'active')->where('d.to_date', '<=', $warnTo)->orderBy('d.to_date')->limit(10)->get());
        $active = S::hydrate(S::applyState($scoped(), 'active')->orderBy('d.to_date')->limit(12)->get());
        $upcoming = S::hydrate(S::applyState($scoped(), 'scheduled')->orderBy('d.from_date')->limit(8)->get());

        // 6 tháng gần nhất: số ủy quyền bắt đầu trong tháng
        $months = [];
        for ($i = 5; $i >= 0; $i--) { $m = date('Y-m', strtotime("first day of -$i month", strtotime($t))); $months[$m] = 0; }
        $q = S::scopeToActor(DB::table('sm_approval_delegations as d'), $a)->where('d.from_date', '>=', array_key_first($months) . '-01')->selectRaw("DATE_FORMAT(d.from_date,'%Y-%m') ym, COUNT(*) c")->groupBy('ym')->pluck('c', 'ym');
        foreach ($q as $k => $c) if (isset($months[$k])) $months[$k] = (int) $c;

        // theo lý do
        $byReason = S::scopeToActor(DB::table('sm_approval_delegations as d')->leftJoin('dg_meta as m', 'm.delegation_id', '=', 'd.id'), $a)->selectRaw("COALESCE(m.reason_code,'other') k, COUNT(*) c")->groupBy('k')->pluck('c', 'k');
        $reasonRows = []; foreach ($byReason as $k => $c) $reasonRows[] = ['label' => S::REASONS[$k] ?? $k, 'value' => (int) $c];

        // người nhận nhiều nhất
        $top = S::scopeToActor(DB::table('sm_approval_delegations as d')->join('sm_staff_accounts as b', 'b.id', '=', 'd.delegate_id'), $a)->selectRaw('b.full_name label, COUNT(*) value')->groupBy('b.id', 'b.full_name')->orderByDesc('value')->limit(6)->get();

        // hồ sơ đang chờ mà ủy quyền đang bao phủ
        $pending = (int) DB::table('sm_approval_requests')->where('status', 'pending')->count();
        $overdue = (int) DB::table('sm_approval_requests')->where('status', 'pending')->where('due_at', '<', S::nowStr())->count();
        $acts30 = 0;
        try {
            $acts30 = (int) DB::table('sm_approval_delegations as d')->join('sm_approval_events as e', function ($j) {
                $j->on('e.actor_id', '=', 'd.delegate_id')->where('e.actor_type', '<>', 'requester')->whereIn('e.action', ['approve', 'reject', 'return', 'forward'])
                    ->whereRaw('e.created_at >= d.from_date')->whereRaw('e.created_at < DATE_ADD(d.to_date, INTERVAL 1 DAY)');
            })->where('e.created_at', '>=', date('Y-m-d', strtotime('-30 day', strtotime($t))))->count('e.id');
        } catch (\Throwable $e) {}

        $alerts = [];
        foreach ($expiring as $e) $alerts[] = ['level' => 'warn', 'title' => ($e['code'] ?: '#' . $e['id']) . ' sắp hết hạn', 'detail' => "{$e['delegator_name']} → {$e['delegate_name']} · còn " . max(0, $e['days_left']) . ' ngày', 'id' => $e['id']];
        foreach (S::applyState($scoped(), 'active')->where('b.status', '<>', 'active')->get() as $x) $alerts[] = ['level' => 'bad', 'title' => 'Người nhận ủy quyền bị khóa', 'detail' => "{$x->delegate_name} không thể đăng nhập để duyệt thay", 'id' => (int) $x->id];
        foreach ($upcoming as $u) if ($u['days_left'] !== null && $u['days_left'] <= 1) $alerts[] = ['level' => 'info', 'title' => ($u['code'] ?: '#' . $u['id']) . ' sắp có hiệu lực', 'detail' => "{$u['delegator_name']} → {$u['delegate_name']} · " . ($u['days_left'] === 0 ? 'bắt đầu hôm nay' : 'bắt đầu ngày mai'), 'id' => $u['id']];
        if ($overdue > 0) $alerts[] = ['level' => 'bad', 'title' => "{$overdue} hồ sơ đã quá hạn xử lý", 'detail' => 'Cân nhắc ủy quyền người duyệt thay để không tồn đọng', 'id' => null];

        $logs = DB::table('dg_logs')->orderByDesc('id')->limit(8)->get();
        if (! S::canSeeAll($a)) $logs = collect();

        return S::ok([
            'kpi' => [
                'active' => $count('active'), 'scheduled' => $count('scheduled'), 'expiring' => count($expiring),
                'revoked30' => (int) S::scopeToActor(DB::table('sm_approval_delegations as d'), $a)->where('d.status', 'revoked')->where('d.revoked_at', '>=', date('Y-m-d', strtotime('-30 day', strtotime($t))))->count(),
                'total' => (int) S::scopeToActor(DB::table('sm_approval_delegations as d'), $a)->count(), 'acts30' => $acts30, 'pending' => $pending, 'overdue' => $overdue,
            ],
            'active' => $active, 'expiring' => $expiring, 'upcoming' => $upcoming, 'alerts' => $alerts,
            'months' => collect($months)->map(fn ($v, $k) => ['label' => substr($k, 5, 2) . '/' . substr($k, 2, 2), 'value' => $v])->values()->all(),
            'by_reason' => $reasonRows, 'top' => $top, 'logs' => $logs,
        ]);
    }

    /* ---------- danh sách ---------- */
    private function listQuery(Request $r)
    {
        $a = S::actor($r);
        $q = S::scopeToActor(S::from(), $a);
        if ($r->filled('status')) S::applyState($q, (string) $r->query('status'));
        if ($r->filled('delegator_id')) $q->where('d.delegator_id', (int) $r->query('delegator_id'));
        if ($r->filled('delegate_id')) $q->where('d.delegate_id', (int) $r->query('delegate_id'));
        if ($r->query('mine') === 'out' && $a->sid) $q->where('d.delegator_id', $a->sid);
        if ($r->query('mine') === 'in' && $a->sid) $q->where('d.delegate_id', $a->sid);
        if ($r->filled('from')) $q->where('d.to_date', '>=', $r->query('from'));
        if ($r->filled('to')) $q->where('d.from_date', '<=', $r->query('to'));
        if ($r->filled('q')) {
            $k = '%' . trim((string) $r->query('q')) . '%';
            $q->where(fn ($w) => $w->where('a.full_name', 'like', $k)->orWhere('b.full_name', 'like', $k)->orWhere('d.note', 'like', $k)->orWhere('m.code', 'like', $k));
        }
        return $q;
    }

    public function index(Request $r)
    {
        $per = max(5, min(100, (int) $r->query('per', 15))); $page = max(1, (int) $r->query('page', 1));
        $q = $this->listQuery($r);
        $total = (clone $q)->count();
        $order = ['from_date' => 'd.from_date', 'to_date' => 'd.to_date', 'created' => 'd.id'][$r->query('sort', 'created')] ?? 'd.id';
        $rows = S::cols($q)->orderBy($order, $r->query('dir') === 'asc' ? 'asc' : 'desc')->orderByDesc('d.id')->forPage($page, $per)->get();
        $by = [];
        foreach (['active', 'scheduled', 'expired', 'revoked'] as $st) $by[$st] = (int) S::applyState(S::scopeToActor(DB::table('sm_approval_delegations as d'), S::actor($r)), $st)->count();
        return S::ok(['items' => S::hydrate($rows), 'total' => $total, 'page' => $page, 'per' => $per, 'pages' => (int) ceil($total / $per), 'by_state' => $by]);
    }

    public function calendar(Request $r)
    {
        $a = S::actor($r);
        $from = preg_match('/^\d{4}-\d{2}-\d{2}$/', (string) $r->query('from')) ? $r->query('from') : date('Y-m-d', strtotime(S::today() . ' -7 day'));
        $to = preg_match('/^\d{4}-\d{2}-\d{2}$/', (string) $r->query('to')) ? $r->query('to') : date('Y-m-d', strtotime($from . ' +41 day'));
        $q = S::scopeToActor(S::base(), $a)->where('d.from_date', '<=', $to)->where('d.to_date', '>=', $from)->where('d.status', 'active');
        return S::ok(['from' => $from, 'to' => $to, 'today' => S::today(), 'items' => S::hydrate($q->orderBy('d.from_date')->get())]);
    }

    public function show(Request $r, int $id)
    {
        $a = S::actor($r); $d = S::find($id);
        if (! $d || ! $this->visible($a, $d)) return S::fail('Không tìm thấy ủy quyền.', 404);
        $logs = DB::table('dg_logs')->where('delegation_id', $id)->orderByDesc('id')->limit(50)->get();
        $acts = [];
        try {
            $acts = DB::table('sm_approval_events as e')->join('sm_approval_requests as q', 'q.id', '=', 'e.request_id')->leftJoin('sm_approval_types as t', 't.code', '=', 'q.type_code')
                ->where('e.actor_id', $d['delegate_id'])->where('e.actor_type', '<>', 'requester')->whereIn('e.action', ['approve', 'reject', 'return', 'forward'])
                ->where('e.created_at', '>=', $d['from_date'] . ' 00:00:00')->where('e.created_at', '<=', $d['to_date'] . ' 23:59:59')
                ->orderByDesc('e.id')->limit(100)->get(['e.id', 'e.action', 'e.note', 'e.created_at', 'q.id as request_id', 'q.code', 'q.title', 'q.type_code', 't.name as type_name', 'q.amount']);
        } catch (\Throwable $e) {}
        $d['can_manage'] = S::canManage($a, (object) $d);
        return S::ok(['item' => $d, 'logs' => $logs, 'acts' => $acts]);
    }

    private function visible($a, array $d): bool
    {
        return S::canSeeAll($a) || ($a->sid && ($d['delegator_id'] === $a->sid || $d['delegate_id'] === $a->sid));
    }

    /* ---------- tạo / sửa ---------- */
    public function store(Request $r)
    {
        $a = S::actor($r);
        [$c, $err] = S::validate($r->all(), $a, null);
        if ($err) return S::fail($err);
        if (! S::isManager($a) && (int) $c['delegator_id'] !== (int) $a->sid) return S::fail('Bạn chỉ được tạo ủy quyền của chính mình.', 403);

        $id = DB::transaction(function () use ($c, $a) {
            $id = DB::table('sm_approval_delegations')->insertGetId([
                'delegator_id' => $c['delegator_id'], 'delegate_id' => $c['delegate_id'], 'from_date' => $c['from_date'], 'to_date' => $c['to_date'],
                'note' => $c['note'], 'status' => 'active', 'created_at' => S::nowStr(),
            ]);
            DB::table('dg_meta')->insert([
                'delegation_id' => $id, 'code' => S::nextCode($id), 'scope_mode' => $c['scope_mode'], 'amount_limit' => $c['amount_limit'], 'require_report' => $c['require_report'],
                'reason_code' => $c['reason_code'], 'created_by' => $a->sid, 'created_by_name' => $a->name, 'updated_at' => S::nowStr(),
            ]);
            foreach ($c['scopes'] as $t) DB::table('dg_scopes')->insert(['delegation_id' => $id, 'type_code' => $t]);
            return $id;
        });
        $d = S::find($id); $code = $d['code'];
        $range = date('d/m/Y', strtotime($c['from_date'])) . ' – ' . date('d/m/Y', strtotime($c['to_date']));
        S::log($id, $code, 'create', $a, "Tạo ủy quyền {$c['delegator_name']} → {$c['delegate_name']}, {$range}, " . ($c['scope_mode'] === 'all' ? 'toàn bộ' : count($c['scopes']) . ' loại hồ sơ'));
        S::notify($c['delegate_id'], $id, 'info', "Bạn được ủy quyền phê duyệt ({$code})", "{$c['delegator_name']} ủy quyền cho bạn từ {$range}." . ($c['note'] ? ' Lý do: ' . $c['note'] : ''));
        if ($c['delegator_id'] !== (int) $a->sid) S::notify($c['delegator_id'], $id, 'info', "Đã tạo ủy quyền {$code} thay bạn", "{$a->name} tạo ủy quyền cho {$c['delegate_name']}, {$range}.");
        return S::ok($d, 201);
    }

    public function update(Request $r, int $id)
    {
        $a = S::actor($r); $cur = S::find($id);
        if (! $cur) return S::fail('Không tìm thấy ủy quyền.', 404);
        if (! S::canManage($a, (object) $cur)) return S::fail('Bạn không có quyền sửa ủy quyền này.', 403);
        if (! in_array($cur['state'], ['active', 'scheduled'], true)) return S::fail('Chỉ sửa được ủy quyền đang hiệu lực hoặc sắp hiệu lực.');
        [$c, $err] = S::validate($r->all(), $a, $cur);
        if ($err) return S::fail($err);

        DB::transaction(function () use ($id, $c) {
            DB::table('sm_approval_delegations')->where('id', $id)->update(['delegate_id' => $c['delegate_id'], 'from_date' => $c['from_date'], 'to_date' => $c['to_date'], 'note' => $c['note']]);
            DB::table('dg_meta')->where('delegation_id', $id)->update(['scope_mode' => $c['scope_mode'], 'amount_limit' => $c['amount_limit'], 'require_report' => $c['require_report'], 'reason_code' => $c['reason_code'], 'warned_at' => null, 'updated_at' => S::nowStr()]);
            DB::table('dg_scopes')->where('delegation_id', $id)->delete();
            foreach ($c['scopes'] as $t) DB::table('dg_scopes')->insert(['delegation_id' => $id, 'type_code' => $t]);
        });
        S::log($id, $cur['code'], 'update', $a, 'Cập nhật ủy quyền: ' . date('d/m/Y', strtotime($c['from_date'])) . ' – ' . date('d/m/Y', strtotime($c['to_date'])) . ', ' . ($c['scope_mode'] === 'all' ? 'toàn bộ' : count($c['scopes']) . ' loại hồ sơ'));
        S::notify($c['delegate_id'], $id, 'info', "Ủy quyền {$cur['code']} được cập nhật", 'Thời hạn hoặc phạm vi ủy quyền đã thay đổi. Mở mục “Việc được ủy quyền” để xem.');
        if ($c['delegate_id'] !== $cur['delegate_id']) S::notify($cur['delegate_id'], $id, 'warn', "Ủy quyền {$cur['code']} đã chuyển cho người khác", 'Bạn không còn là người nhận ủy quyền này.');
        return S::ok(S::find($id));
    }

    public function extend(Request $r, int $id)
    {
        $a = S::actor($r); $cur = S::find($id);
        if (! $cur) return S::fail('Không tìm thấy ủy quyền.', 404);
        if (! S::canManage($a, (object) $cur)) return S::fail('Bạn không có quyền gia hạn ủy quyền này.', 403);
        if (! in_array($cur['state'], ['active', 'scheduled'], true)) return S::fail('Chỉ gia hạn được ủy quyền đang hiệu lực hoặc sắp hiệu lực.');
        $to = (string) $r->input('to_date');
        if (! preg_match('/^\d{4}-\d{2}-\d{2}$/', $to) || ! strtotime($to)) return S::fail('Ngày kết thúc mới không hợp lệ.');
        if ($to <= $cur['to_date']) return S::fail('Ngày kết thúc mới phải sau ngày hiện tại (' . date('d/m/Y', strtotime($cur['to_date'])) . ').');
        $in = array_merge($cur, ['to_date' => $to, 'note' => $cur['note'] ?: 'Gia hạn ủy quyền', 'scope_mode' => $cur['scope_mode'], 'scopes' => $cur['scopes']]);
        [$c, $err] = S::validate($in, $a, $cur);
        if ($err) return S::fail($err);
        DB::table('sm_approval_delegations')->where('id', $id)->update(['to_date' => $to]);
        DB::table('dg_meta')->where('delegation_id', $id)->update(['extended_count' => DB::raw('extended_count + 1'), 'warned_at' => null, 'expired_notified_at' => null, 'updated_at' => S::nowStr()]);
        $why = trim((string) $r->input('reason', ''));
        S::log($id, $cur['code'], 'extend', $a, 'Gia hạn đến ' . date('d/m/Y', strtotime($to)) . ($why ? ' — ' . $why : ''));
        $msg = 'Ủy quyền được gia hạn đến ' . date('d/m/Y', strtotime($to)) . '.';
        S::notify($cur['delegate_id'], $id, 'ok', "Ủy quyền {$cur['code']} được gia hạn", $msg);
        if ($cur['delegator_id'] !== (int) $a->sid) S::notify($cur['delegator_id'], $id, 'info', "Ủy quyền {$cur['code']} được gia hạn", $msg . " (bởi {$a->name})");
        return S::ok(S::find($id));
    }

    public function revoke(Request $r, int $id)
    {
        $a = S::actor($r); $cur = S::find($id);
        if (! $cur) return S::fail('Không tìm thấy ủy quyền.', 404);
        if (! S::canManage($a, (object) $cur)) return S::fail('Bạn không có quyền thu hồi ủy quyền này.', 403);
        if (! in_array($cur['state'], ['active', 'scheduled'], true)) return S::fail('Ủy quyền này đã kết thúc hoặc đã thu hồi.');
        $why = trim((string) $r->input('reason', ''));
        if (mb_strlen($why) < 5) return S::fail('Hãy nhập lý do thu hồi (ít nhất 5 ký tự).');
        DB::transaction(function () use ($id, $why, $a) {
            DB::table('sm_approval_delegations')->where('id', $id)->update(['status' => 'revoked', 'revoked_at' => S::nowStr()]);
            DB::table('dg_meta')->where('delegation_id', $id)->update(['revoke_reason' => mb_substr($why, 0, 255), 'revoked_by' => $a->name, 'updated_at' => S::nowStr()]);
        });
        S::log($id, $cur['code'], 'revoke', $a, 'Thu hồi ủy quyền: ' . $why);
        S::notify($cur['delegate_id'], $id, 'bad', "Ủy quyền {$cur['code']} đã bị thu hồi", "Bạn không còn quyền duyệt thay. Lý do: {$why}");
        if ($cur['delegator_id'] !== (int) $a->sid) S::notify($cur['delegator_id'], $id, 'warn', "Ủy quyền {$cur['code']} đã bị thu hồi", "Bởi {$a->name}. Lý do: {$why}");
        return S::ok(S::find($id));
    }

    public function destroy(Request $r, int $id)
    {
        $a = S::actor($r); $cur = S::find($id);
        if (! $cur) return S::fail('Không tìm thấy ủy quyền.', 404);
        if (! S::canManage($a, (object) $cur)) return S::fail('Bạn không có quyền xóa ủy quyền này.', 403);
        if ($cur['state'] !== 'scheduled' || $cur['acts'] > 0) return S::fail('Chỉ xóa được ủy quyền chưa có hiệu lực. Ủy quyền đã hiệu lực hãy dùng “Thu hồi” để giữ lịch sử.');
        DB::table('sm_approval_delegations')->where('id', $id)->delete();
        S::log($id, $cur['code'], 'delete', $a, "Xóa ủy quyền chưa hiệu lực {$cur['delegator_name']} → {$cur['delegate_name']}");
        S::notify($cur['delegate_id'], null, 'info', "Ủy quyền {$cur['code']} đã bị hủy", 'Ủy quyền chưa có hiệu lực này đã được xóa.');
        return S::ok(['deleted' => true]);
    }

    /* ---------- kiểm tra quyền duyệt (dùng cho giao diện & module khác) ---------- */
    public function check(Request $r)
    {
        $sid = (int) $r->query('staff_id'); $type = (string) $r->query('type_code');
        if (! $sid || ! $type) return S::fail('Thiếu staff_id hoặc type_code.');
        $amount = $r->filled('amount') ? (float) $r->query('amount') : null;
        $res = S::canApprove($sid, $type, $amount);
        $who = DB::table('sm_staff_accounts')->where('id', $sid)->first(['full_name', 'role']);
        $tp = DB::table('sm_approval_types')->where('code', $type)->first(['name', 'approver_role']);
        return S::ok(['allowed' => $res['allowed'], 'reason' => $res['reason'], 'delegation' => $res['delegation'], 'staff' => $who, 'type' => $tp]);
    }

    public function export(Request $r)
    {
        $rows = S::hydrate(S::cols($this->listQuery($r))->orderByDesc('d.id')->limit(5000)->get());
        $st = ['active' => 'Đang hiệu lực', 'scheduled' => 'Sắp hiệu lực', 'expired' => 'Đã hết hạn', 'revoked' => 'Đã thu hồi'];
        $names = collect(S::types())->pluck('name', 'code');
        $out = array_map(fn ($d) => [
            $d['code'], $d['delegator_name'], $d['delegate_name'], date('d/m/Y', strtotime($d['from_date'])), date('d/m/Y', strtotime($d['to_date'])), $d['days_total'],
            $st[$d['state']] ?? $d['state'], $d['scope_mode'] === 'all' ? 'Toàn bộ' : implode('; ', array_map(fn ($c) => $names[$c] ?? $c, $d['scopes'])),
            $d['amount_limit'] !== null ? number_format($d['amount_limit'], 0, ',', '.') : 'Không giới hạn', $d['reason_label'], $d['note'], $d['acts'], $d['revoke_reason'],
        ], $rows);
        return S::csvResponse('uy-quyen-phe-duyet.csv', ['Mã', 'Người ủy quyền', 'Người được ủy quyền', 'Từ ngày', 'Đến ngày', 'Số ngày', 'Trạng thái', 'Phạm vi', 'Hạn mức', 'Lý do', 'Ghi chú', 'Hồ sơ đã duyệt thay', 'Lý do thu hồi'], $out);
    }
}
