<?php

namespace Modules\ApprovalDelegation\Controllers;

use Illuminate\Http\Request;
use Illuminate\Routing\Controller;
use Illuminate\Support\Facades\DB;
use Modules\ApprovalDelegation\Services\DgService as S;

/** Ma trận quyền, việc được ủy quyền, lịch sử duyệt thay, thông báo, mẫu, quy tắc, nhật ký. */
class SupportController extends Controller
{
    /* ---------- ma trận: mỗi loại hồ sơ, ai đang được quyền duyệt hôm nay ---------- */
    public function matrix(Request $r)
    {
        $a = S::actor($r); S::sweep();
        $types = S::types(); $s = S::settings();
        $live = S::hydrate(S::scopeToActor(S::applyState(S::base(), 'live'), $a)->orderBy('d.from_date')->get());
        $pend = DB::table('sm_approval_requests')->where('status', 'pending')->selectRaw('type_code, COUNT(*) c, SUM(due_at < ?) od', [S::nowStr()])->groupBy('type_code')->get()->keyBy('type_code');
        $t = S::today(); $out = [];
        foreach ($types as $ty) {
            $now = []; $soon = [];
            foreach ($live as $d) {
                [$ok] = S::covers($d, $ty['code'], $ty['approver_role'], null);
                if (! $ok) continue;
                $row = ['id' => $d['id'], 'code' => $d['code'], 'delegator' => $d['delegator_name'], 'delegate' => $d['delegate_name'], 'from' => $d['from_date'], 'to' => $d['to_date'], 'limit' => $d['amount_limit']];
                if ($d['state'] === 'active') $now[] = $row; else $soon[] = $row;
            }
            $out[] = $ty + [
                'locked' => in_array($ty['code'], $s['locked_types'], true), 'pending' => (int) ($pend[$ty['code']]->c ?? 0), 'overdue' => (int) ($pend[$ty['code']]->od ?? 0),
                'delegates_now' => $now, 'delegates_soon' => $soon,
            ];
        }
        return S::ok(['today' => $t, 'items' => $out]);
    }

    /* ---------- việc được ủy quyền cho tôi (hoặc cho người được chọn) ---------- */
    public function inbox(Request $r)
    {
        $a = S::actor($r);
        $sid = (S::canSeeAll($a) && $r->filled('staff_id')) ? (int) $r->query('staff_id') : (int) $a->sid;
        if (! $sid) return S::ok(['delegations' => [], 'items' => [], 'blocked' => 0, 'staff_id' => null]);
        $dgs = S::activeFor($sid);
        $items = []; $blocked = 0;
        if ($dgs) {
            $now = S::nowStr();
            $reqs = DB::table('sm_approval_requests as q')->leftJoin('sm_approval_types as t', 't.code', '=', 'q.type_code')->where('q.status', 'pending')
                ->orderBy('q.due_at')->limit(300)->get(['q.id', 'q.code', 'q.type_code', 'q.title', 'q.requester_name', 'q.requester_info', 'q.priority', 'q.due_at', 'q.amount', 't.name as type_name', 't.approver_role']);
            foreach ($reqs as $q) {
                $best = null; $why = null;
                foreach ($dgs as $d) {
                    [$ok, $reason] = S::covers($d, $q->type_code, $q->approver_role, $q->amount !== null ? (float) $q->amount : null);
                    if ($ok) { $best = $d; $why = null; break; }
                    $why = $why ?: $reason;
                }
                if (! $best) { if ($why && str_contains($why, 'hạn mức')) $blocked++; continue; }
                $items[] = [
                    'id' => (int) $q->id, 'code' => $q->code, 'title' => $q->title, 'type_name' => $q->type_name, 'requester' => $q->requester_name, 'info' => $q->requester_info,
                    'priority' => $q->priority, 'due_at' => $q->due_at, 'overdue' => $q->due_at < $now, 'hours_left' => round((strtotime($q->due_at) - time()) / 3600, 1),
                    'amount' => $q->amount !== null ? (float) $q->amount : null, 'via' => $best['code'], 'delegator' => $best['delegator_name'],
                ];
            }
        }
        return S::ok(['staff_id' => $sid, 'delegations' => $dgs, 'items' => $items, 'blocked' => $blocked]);
    }

    /* ---------- lịch sử hồ sơ đã duyệt thay ---------- */
    public function acts(Request $r)
    {
        $a = S::actor($r);
        try {
            $q = DB::table('sm_approval_delegations as d')->join('sm_staff_accounts as a', 'a.id', '=', 'd.delegator_id')
                ->leftJoin('dg_meta as m', 'm.delegation_id', '=', 'd.id')
                ->join('sm_approval_events as e', function ($j) {
                    $j->on('e.actor_id', '=', 'd.delegate_id')->where('e.actor_type', '<>', 'requester')->whereIn('e.action', ['approve', 'reject', 'return', 'forward'])
                        ->whereRaw('e.created_at >= d.from_date')->whereRaw('e.created_at < DATE_ADD(d.to_date, INTERVAL 1 DAY)');
                })
                ->join('sm_approval_requests as q', 'q.id', '=', 'e.request_id')->leftJoin('sm_approval_types as t', 't.code', '=', 'q.type_code');
            $q = S::scopeToActor($q, $a);
            if ($r->filled('delegation_id')) $q->where('d.id', (int) $r->query('delegation_id'));
            if ($r->filled('from')) $q->where('e.created_at', '>=', $r->query('from') . ' 00:00:00');
            if ($r->filled('to')) $q->where('e.created_at', '<=', $r->query('to') . ' 23:59:59');
            $by = (clone $q)->selectRaw('e.action, COUNT(*) c')->groupBy('e.action')->pluck('c', 'action');
            $items = $q->orderByDesc('e.id')->limit(200)->get(['e.id', 'e.action', 'e.note', 'e.created_at', 'e.actor_name', 'q.id as request_id', 'q.code as request_code', 'q.title', 'q.amount', 't.name as type_name', 'd.id as delegation_id', 'm.code as delegation_code', 'a.full_name as delegator_name']);
        } catch (\Throwable $e) { $items = collect(); $by = collect(); }
        return S::ok(['items' => $items, 'by_action' => $by]);
    }

    public function logs(Request $r)
    {
        $a = S::actor($r);
        if (! S::canSeeAll($a)) return S::fail('Chỉ Ban giám hiệu được xem nhật ký.', 403);
        $q = DB::table('dg_logs')->when($r->filled('action'), fn ($x) => $x->where('action', $r->query('action')))
            ->when($r->filled('delegation_id'), fn ($x) => $x->where('delegation_id', (int) $r->query('delegation_id')))
            ->when($r->filled('q'), fn ($x) => $x->where(fn ($w) => $w->where('detail', 'like', '%' . $r->query('q') . '%')->orWhere('actor_name', 'like', '%' . $r->query('q') . '%')->orWhere('code', 'like', '%' . $r->query('q') . '%')));
        return S::ok(['items' => $q->orderByDesc('id')->limit(300)->get()]);
    }

    /* ---------- thông báo ---------- */
    public function notices(Request $r)
    {
        $a = S::actor($r); S::sweep();
        if (! $a->sid) return S::ok(['items' => [], 'unread' => 0]);
        $q = DB::table('dg_notices')->where('staff_id', $a->sid);
        $unread = (int) (clone $q)->whereNull('read_at')->count();
        $items = $q->when($r->query('unread') === '1', fn ($x) => $x->whereNull('read_at'))->orderByDesc('id')->limit((int) min(100, $r->query('limit', 30)))->get();
        return S::ok(['items' => $items, 'unread' => $unread]);
    }

    public function readNotices(Request $r)
    {
        $a = S::actor($r);
        if (! $a->sid) return S::ok(['ok' => true]);
        $q = DB::table('dg_notices')->where('staff_id', $a->sid)->whereNull('read_at');
        $ids = array_filter(array_map('intval', (array) $r->input('ids', [])));
        if (! $r->boolean('all') && $ids) $q->whereIn('id', $ids);
        elseif (! $r->boolean('all')) return S::ok(['ok' => true]);
        $q->update(['read_at' => S::nowStr()]);
        return S::ok(['ok' => true, 'unread' => (int) DB::table('dg_notices')->where('staff_id', $a->sid)->whereNull('read_at')->count()]);
    }

    /* ---------- mẫu ---------- */
    public function templates(Request $r)
    {
        return S::ok(DB::table('dg_templates')->orderBy('id')->get()->map(function ($t) {
            $t = (array) $t; $t['types'] = array_values(array_filter(array_map('trim', explode(',', (string) $t['type_codes'])))); return $t;
        })->all());
    }

    public function saveTemplate(Request $r, ?int $id = null)
    {
        $a = S::actor($r);
        if (! S::isManager($a)) return S::fail('Chỉ Hiệu trưởng / quản trị được quản lý mẫu.', 403);
        $name = trim((string) $r->input('name', ''));
        if ($name === '') return S::fail('Hãy nhập tên mẫu.');
        $mode = $r->input('scope_mode') === 'types' ? 'types' : 'all';
        $codes = DB::table('sm_approval_types')->pluck('code')->all();
        $types = array_values(array_intersect((array) $r->input('types', []), $codes));
        if ($mode === 'types' && ! $types) return S::fail('Hãy chọn ít nhất một loại hồ sơ.');
        $lim = $r->input('amount_limit'); $lim = ($lim === '' || $lim === null) ? null : max(0, (float) $lim);
        $data = [
            'name' => mb_substr($name, 0, 120), 'description' => mb_substr((string) $r->input('description', ''), 0, 255) ?: null,
            'reason_code' => isset(S::REASONS[$r->input('reason_code')]) ? $r->input('reason_code') : 'other', 'scope_mode' => $mode,
            'type_codes' => $mode === 'types' ? implode(',', $types) : null, 'amount_limit' => $lim, 'days' => max(1, min(365, (int) $r->input('days', 3))),
            'note' => mb_substr((string) $r->input('note', ''), 0, 255) ?: null, 'is_active' => $r->boolean('is_active', true) ? 1 : 0,
        ];
        if ($id) { if (! DB::table('dg_templates')->where('id', $id)->exists()) return S::fail('Không tìm thấy mẫu.', 404); DB::table('dg_templates')->where('id', $id)->update($data); }
        else $id = DB::table('dg_templates')->insertGetId($data + ['created_at' => S::nowStr()]);
        S::log(null, null, 'template', $a, ($r->isMethod('put') ? 'Sửa' : 'Thêm') . " mẫu ủy quyền “{$data['name']}”");
        return S::ok(['id' => $id]);
    }

    public function deleteTemplate(Request $r, int $id)
    {
        $a = S::actor($r);
        if (! S::isManager($a)) return S::fail('Chỉ Hiệu trưởng / quản trị được quản lý mẫu.', 403);
        $n = DB::table('dg_templates')->where('id', $id)->value('name');
        DB::table('dg_templates')->where('id', $id)->delete();
        S::log(null, null, 'template', $a, "Xóa mẫu ủy quyền “{$n}”");
        return S::ok(['deleted' => true]);
    }

    /* ---------- quy tắc ---------- */
    public function settings(Request $r)
    {
        return S::ok(['settings' => S::settings(), 'roles' => DB::table('sm_staff_accounts')->distinct()->orderBy('role')->pluck('role')->all(), 'types' => S::types()]);
    }

    public function saveSettings(Request $r)
    {
        $a = S::actor($r);
        if (! S::isManager($a)) return S::fail('Chỉ Hiệu trưởng / quản trị được đổi quy tắc ủy quyền.', 403);
        $roles = DB::table('sm_staff_accounts')->distinct()->pluck('role')->all() + [];
        $roles = array_values(array_unique(array_merge($roles, ['super_admin', 'principal', 'vice_principal', 'academic'])));
        $types = DB::table('sm_approval_types')->pluck('code')->all();
        $v = [
            'max_days' => (string) max(1, min(365, (int) $r->input('max_days', 30))),
            'expiry_warn_days' => (string) max(0, min(30, (int) $r->input('expiry_warn_days', 3))),
            'require_reason' => $r->boolean('require_reason') ? '1' : '0',
            'allow_overlap' => $r->boolean('allow_overlap') ? '1' : '0',
            'max_active_per_delegator' => (string) max(1, min(10, (int) $r->input('max_active_per_delegator', 2))),
            'delegator_roles' => implode(',', array_intersect((array) $r->input('delegator_roles', []), $roles)),
            'delegate_roles' => implode(',', array_intersect((array) $r->input('delegate_roles', []), $roles)),
            'locked_types' => implode(',', array_intersect((array) $r->input('locked_types', []), $types)),
        ];
        if ($v['delegator_roles'] === '' || $v['delegate_roles'] === '') return S::fail('Phải có ít nhất một vai trò được ủy quyền và một vai trò được nhận ủy quyền.');
        foreach ($v as $k => $val) DB::table('dg_settings')->updateOrInsert(['k' => $k], ['v' => $val]);
        S::log(null, null, 'setting', $a, 'Cập nhật quy tắc ủy quyền: tối đa ' . $v['max_days'] . ' ngày, cảnh báo trước ' . $v['expiry_warn_days'] . ' ngày');
        return S::ok(S::settings());
    }
}
