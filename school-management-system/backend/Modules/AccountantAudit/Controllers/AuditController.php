<?php

namespace Modules\AccountantAudit\Controllers;

use App\Http\Controllers\Controller;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Modules\AccountantAudit\Services\AuditGuard;
use Symfony\Component\HttpFoundation\StreamedResponse;

class AuditController extends Controller
{
    private const GROUP_SQL = "CASE v.category WHEN 'payment' THEN 'payment' WHEN 'invoice' THEN 'ledger' WHEN 'period' THEN 'ledger' WHEN 'fee' THEN 'ledger' WHEN 'waiver' THEN 'ledger' WHEN 'dispute' THEN 'dispute' WHEN 'recon' THEN 'recon' ELSE 'system' END";

    public function __construct(private AuditGuard $g) {}

    /* ---------------------------------------------------------- helpers */

    /** Bộ lọc dùng chung cho danh sách, xuất file và thống kê. */
    private function filtered(Request $r, bool $marks = true)
    {
        $s = $this->g->settings();
        $q = DB::table('v_acc_activity as v');
        if ($marks) {
            $q->leftJoin('sm_aud_marks as m', 'm.uid', '=', 'v.uid')
                ->select('v.*', 'm.status as mark_status', 'm.note as mark_note', 'm.marked_by');
        }
        $from = $r->query('from') ? $r->query('from') . ' 00:00:00' : $this->g->since($r);
        return $q
            ->when($from, fn ($x, $v) => $x->where('v.occurred_at', '>=', $v))
            ->when($r->query('to'), fn ($x, $v) => $x->where('v.occurred_at', '<=', $v . ' 23:59:59'))
            ->when($r->query('category'), fn ($x, $v) => $x->whereIn('v.category', explode(',', $v)))
            ->when($r->query('action'), fn ($x, $v) => str_ends_with($v, '.') ? $x->where('v.action', 'like', $v . '%') : $x->where('v.action', $v))
            ->when($r->query('severity'), fn ($x, $v) => $x->whereIn('v.severity', explode(',', $v)))
            ->when($r->query('status'), fn ($x, $v) => $x->where('v.status', $v))
            ->when($r->query('actor'), fn ($x, $v) => $x->where('v.actor_name', $v))
            ->when($r->query('role'), fn ($x, $v) => $x->where('v.actor_role', $v))
            ->when($r->query('entity_code'), fn ($x, $v) => $x->where('v.entity_code', $v))
            ->when($r->query('student_id'), fn ($x, $v) => $x->where('v.student_id', $v))
            ->when($r->query('min_amount'), fn ($x, $v) => $x->where('v.amount', '>=', (int) $v))
            ->when($r->query('max_amount'), fn ($x, $v) => $x->where('v.amount', '<=', (int) $v))
            ->when($r->query('off_hours'), fn ($x) => $x->whereRaw('(HOUR(v.occurred_at) < ? OR HOUR(v.occurred_at) >= ?)', [$s['off_start'], $s['off_end']]))
            ->when($marks ? $r->query('mark') : null, function ($x, $v) {
                $v === 'none' ? $x->whereNull('m.id') : $x->where('m.status', $v);
            })
            ->when($r->query('q'), function ($x, $v) {
                $like = '%' . trim($v) . '%';
                $x->where(fn ($w) => $w->where('v.summary', 'like', $like)->orWhere('v.entity_code', 'like', $like)->orWhere('v.actor_name', 'like', $like));
            });
    }

    /* -------------------------------------------------------------- meta */

    public function meta(Request $r)
    {
        $this->g->need($r);
        $s = $this->g->settings();
        $actors = DB::table('v_acc_activity')->where('category', '<>', 'audit')
            ->where('occurred_at', '>=', now()->subDays(max(30, $s['window_days'])))
            ->groupBy('actor_name', 'actor_role')->selectRaw('actor_name, actor_role, COUNT(*) n')->orderByDesc('n')->limit(60)->get();
        $range = DB::table('v_acc_activity')->selectRaw('MIN(occurred_at) first_at, MAX(occurred_at) last_at')->first();
        return [
            'settings' => $s, 'actors' => $actors, 'range' => $range, 'server_time' => now()->format('Y-m-d H:i:s'),
            'roles' => DB::table('v_acc_activity')->whereNotNull('actor_role')->distinct()->pluck('actor_role'),
            'permissions' => ['mark' => $this->g->can($r, 'view'), 'manage' => $this->g->can($r, 'manage')],
            'marks' => DB::table('sm_aud_marks')->selectRaw("SUM(status='flagged') flagged, SUM(status='reviewed') reviewed")->first(),
        ];
    }

    /* ---------------------------------------------------------- overview */

    public function overview(Request $r)
    {
        $this->g->need($r);
        $s = $this->g->settings();
        $days = (int) $r->query('days', $s['window_days']);
        $since = $this->g->since($r);
        $base = fn () => DB::table('v_acc_activity as v')->when($since, fn ($x, $v) => $x->where('v.occurred_at', '>=', $v));

        $k = (clone $base())->selectRaw("COUNT(*) total, SUM(v.severity='critical') critical, SUM(v.severity='warning') warning,
            SUM(v.severity='notice') notice, COUNT(DISTINCT v.actor_name) actors,
            SUM(v.action='payment.confirm') confirm_count, COALESCE(SUM(CASE WHEN v.action='payment.confirm' THEN v.amount END),0) money,
            SUM(v.action IN ('payment.reject','payment.void')) reject_void,
            SUM(v.occurred_at >= DATE_SUB(NOW(), INTERVAL 1 DAY)) last_24h, MIN(v.occurred_at) first_at")->first();

        // Biểu đồ theo thời gian: theo ngày nếu cửa sổ <= 62 ngày, ngược lại theo tháng
        $daily = $days > 0 && $days <= 62;
        $fmt = $daily ? '%Y-%m-%d' : '%Y-%m';
        $rows = (clone $base())->whereRaw("v.occurred_at IS NOT NULL")
            ->selectRaw("DATE_FORMAT(v.occurred_at,'$fmt') b, " . self::GROUP_SQL . " g, COUNT(*) n, COALESCE(SUM(CASE WHEN v.action='payment.confirm' THEN v.amount END),0) money")
            ->groupBy('b', 'g')->orderBy('b')->get();
        $buckets = [];
        if ($daily) for ($i = $days - 1; $i >= 0; $i--) $buckets[now()->subDays($i)->format('Y-m-d')] = [];
        foreach ($rows as $x) {
            $buckets[$x->b]['payment'] = $buckets[$x->b]['payment'] ?? 0;
            $buckets[$x->b][$x->g] = (int) $x->n;
            $buckets[$x->b]['money'] = ($buckets[$x->b]['money'] ?? 0) + (int) $x->money;
        }
        ksort($buckets);
        $trend = [];
        foreach (array_slice($buckets, -($daily ? 62 : 24), null, true) as $b => $v) {
            $trend[] = ['bucket' => $b, 'payment' => $v['payment'] ?? 0, 'ledger' => $v['ledger'] ?? 0, 'dispute' => $v['dispute'] ?? 0,
                'recon' => $v['recon'] ?? 0, 'system' => $v['system'] ?? 0, 'money' => $v['money'] ?? 0];
        }

        $heat = array_fill(0, 7, array_fill(0, 24, 0));
        foreach ((clone $base())->where('v.category', '<>', 'audit')->selectRaw('DAYOFWEEK(v.occurred_at) d, HOUR(v.occurred_at) h, COUNT(*) n')->groupBy('d', 'h')->get() as $x) {
            $heat[($x->d + 5) % 7][(int) $x->h] = (int) $x->n;
        }

        return [
            'kpi' => $k, 'daily' => $daily, 'trend' => $trend, 'heat' => $heat,
            'by_category' => (clone $base())->groupBy('v.category')->selectRaw('v.category name, COUNT(*) n')->orderByDesc('n')->get(),
            'by_severity' => (clone $base())->groupBy('v.severity')->selectRaw('v.severity name, COUNT(*) n')->get(),
            'top_actions' => (clone $base())->groupBy('v.action')->selectRaw('v.action name, COUNT(*) n')->orderByDesc('n')->limit(10)->get(),
            'top_actors' => (clone $base())->where('v.category', '<>', 'audit')->groupBy('v.actor_name', 'v.actor_role')
                ->selectRaw("v.actor_name, v.actor_role, COUNT(*) n, SUM(v.severity IN ('warning','critical')) risky, COALESCE(SUM(CASE WHEN v.action='payment.confirm' THEN v.amount END),0) money")
                ->orderByDesc('n')->limit(8)->get(),
            'important' => $this->filtered($r)->whereIn('v.severity', ['warning', 'critical'])->orderByDesc('v.occurred_at')->limit(8)->get(),
            'marks' => DB::table('sm_aud_marks')->selectRaw("COALESCE(SUM(status='flagged'),0) flagged, COALESCE(SUM(status='reviewed'),0) reviewed")->first(),
            'open_alerts' => $this->g->financeAlerts()->where('a.status', 'open')->count(),
        ];
    }

    /* ------------------------------------------------------ live polling */

    public function live(Request $r)
    {
        $this->g->need($r);
        $since = $r->query('since');
        $q = DB::table('v_acc_activity')->where('category', '<>', 'audit');
        $latest = (clone $q)->max('occurred_at');
        if (! $since) return ['count' => 0, 'latest_at' => $latest, 'items' => []];
        $q->where('occurred_at', '>', $since);
        return ['count' => (clone $q)->count(), 'latest_at' => $latest,
            'critical' => (clone $q)->where('severity', 'critical')->count(),
            'items' => $q->orderByDesc('occurred_at')->limit(5)->get(['uid', 'summary', 'severity', 'actor_name', 'occurred_at'])];
    }

    /* ------------------------------------------------------------ events */

    public function events(Request $r)
    {
        $this->g->need($r);
        $sort = in_array($r->query('sort'), ['occurred_at', 'amount', 'severity']) ? $r->query('sort') : 'occurred_at';
        $q = $this->filtered($r);
        $dir = $r->query('dir') === 'asc' ? 'asc' : 'desc';
        $sort === 'severity'
            ? $q->orderByRaw("FIELD(v.severity,'critical','warning','notice','info') " . ($dir === 'asc' ? 'DESC' : 'ASC'))
            : $q->orderBy("v.$sort", $dir);
        return $q->orderByDesc('v.occurred_at')->paginate(min((int) $r->query('per_page', 20), 100));
    }

    public function show(Request $r, string $uid)
    {
        $this->g->need($r);
        $ev = DB::table('v_acc_activity as v')->leftJoin('sm_aud_marks as m', 'm.uid', '=', 'v.uid')->where('v.uid', $uid)
            ->select('v.*', 'm.status as mark_status', 'm.note as mark_note', 'm.marked_by', 'm.updated_at as marked_at')->first();
        abort_unless($ev, 404, 'Không tìm thấy hoạt động này.');
        if (in_array($ev->severity, ['warning', 'critical'])) $this->g->log($r, 'view', "Xem chi tiết $uid ({$ev->severity})");

        $related = $ev->entity_code ? DB::table('v_acc_activity')->where('entity_code', $ev->entity_code)->where('uid', '<>', $uid)
            ->where('category', '<>', 'audit')->orderByDesc('occurred_at')->limit(15)->get() : [];
        $around = $ev->actor_name && $ev->actor_name !== 'Chưa có người xử lý' ? DB::table('v_acc_activity')->where('actor_name', $ev->actor_name)->where('uid', '<>', $uid)
            ->where('category', '<>', 'audit')->whereBetween('occurred_at', [date('Y-m-d H:i:s', strtotime($ev->occurred_at) - 1800), date('Y-m-d H:i:s', strtotime($ev->occurred_at) + 1800)])
            ->orderByDesc('occurred_at')->limit(10)->get() : [];
        return ['event' => $ev, 'detail' => $this->detail($uid), 'related' => $related, 'around' => $around];
    }

    private function detail(string $uid): ?array
    {
        [$kind, $id] = array_pad(explode(':', $uid, 2), 2, null);
        switch ($kind) {
            case 'pay':
            case 'pl':
            case 'rc':
                $pid = $kind === 'pay' ? $id : ($kind === 'rc' ? $id : DB::table('sm_payment_log')->where('id', $id)->value('payment_id'));
                $p = DB::table('sm_payments as p')->leftJoin('sm_invoices as i', 'i.id', '=', 'p.invoice_id')->leftJoin('sm_students as s', 's.id', '=', 'p.student_id')
                    ->where('p.id', $pid)->first(['p.*', 'i.code as invoice_code', 'i.title as invoice_title', 'i.total as invoice_total', 's.full_name as student_name', 's.code as student_code']);
                if (! $p) return null;
                return ['type' => 'payment', 'payment' => $p,
                    'paid_total' => (int) DB::table('sm_payments')->where('invoice_id', $p->invoice_id)->where('status', 'confirmed')->sum('amount'),
                    'logs' => DB::table('sm_payment_log')->where('payment_id', $pid)->orderBy('id')->get(),
                    'recon' => DB::table('sm_payment_recon')->where('payment_id', $pid)->first()];
            case 'inv':
                return ['type' => 'invoice', 'invoice' => DB::table('sm_invoices as i')->leftJoin('sm_students as s', 's.id', '=', 'i.student_id')->where('i.id', $id)
                    ->first(['i.*', 's.full_name as student_name', 's.code as student_code']),
                    'paid_total' => (int) DB::table('sm_payments')->where('invoice_id', $id)->where('status', 'confirmed')->sum('amount')];
            case 'per':
                $pid = DB::table('sm_fee_period_log')->where('id', $id)->value('period_id');
                return ['type' => 'period', 'period' => DB::table('sm_fee_periods')->where('id', $pid)->first(),
                    'logs' => DB::table('sm_fee_period_log')->where('period_id', $pid)->orderBy('id')->get()];
            case 'wv':
                return ['type' => 'waiver', 'waiver' => DB::table('sm_fee_waivers as w')->leftJoin('sm_students as s', 's.id', '=', 'w.student_id')->where('w.id', $id)
                    ->first(['w.*', 's.full_name as student_name', 's.code as student_code'])];
            case 'dsp':
            case 'dsr':
                return ['type' => 'dispute', 'dispute' => DB::table('sm_invoice_disputes as d')->leftJoin('sm_invoices as i', 'i.id', '=', 'd.invoice_id')
                    ->leftJoin('sm_students as s', 's.id', '=', 'd.student_id')->where('d.id', $id)
                    ->first(['d.*', 'i.code as invoice_code', 's.full_name as student_name'])];
            case 'fee':
                return ['type' => 'fee', 'fee' => DB::table('sm_fee_audit')->where('id', $id)->first()];
            case 'log':
                $l = DB::table('sm_audit_logs')->where('id', $id)->first();
                if (! $l) return null;
                foreach (['old_values', 'new_values', 'meta'] as $c) $l->$c = $l->$c ? json_decode($l->$c, true) : null;
                return ['type' => 'syslog', 'log' => $l,
                    'same_request' => $l->request_id ? DB::table('sm_audit_logs')->where('request_id', $l->request_id)->where('id', '<>', $id)->orderBy('id')->limit(15)->get(['id', 'action', 'summary', 'occurred_at']) : []];
            case 'acc':
                return ['type' => 'access', 'access' => DB::table('sm_aud_access')->where('id', $id)->first()];
        }
        return null;
    }

    public function mark(Request $r, string $uid)
    {
        $this->g->need($r);
        $v = $r->validate(['status' => 'required|in:reviewed,flagged', 'note' => 'nullable|string|max:255']);
        abort_unless(DB::table('v_acc_activity')->where('uid', $uid)->exists(), 404, 'Không tìm thấy hoạt động này.');
        abort_if($v['status'] === 'flagged' && blank($v['note'] ?? null), 422, 'Vui lòng ghi lý do cần theo dõi.');
        $now = now();
        $exists = DB::table('sm_aud_marks')->where('uid', $uid)->exists();
        DB::table('sm_aud_marks')->updateOrInsert(['uid' => $uid], ['status' => $v['status'], 'note' => $v['note'] ?? null,
            'marked_by' => $this->g->actor($r), 'updated_at' => $now] + ($exists ? [] : ['created_at' => $now]));
        $this->g->log($r, 'mark', ($v['status'] === 'flagged' ? 'Đánh dấu cần theo dõi ' : 'Đánh dấu đã rà soát ') . $uid);
        return ['message' => $v['status'] === 'flagged' ? 'Đã đánh dấu cần theo dõi.' : 'Đã đánh dấu đã rà soát.', 'status' => $v['status']];
    }

    public function unmark(Request $r, string $uid)
    {
        $this->g->need($r);
        DB::table('sm_aud_marks')->where('uid', $uid)->delete();
        $this->g->log($r, 'unmark', "Bỏ đánh dấu $uid");
        return ['message' => 'Đã bỏ đánh dấu.'];
    }

    /* -------------------------------------------------- saved views / export */

    public function views(Request $r)
    {
        $this->g->need($r);
        return DB::table('sm_aud_views')->where('owner_id', $this->g->ownerId($r))->orderBy('name')->get()
            ->map(fn ($v) => ['id' => $v->id, 'name' => $v->name, 'filters' => json_decode($v->filters, true)]);
    }

    public function viewStore(Request $r)
    {
        $this->g->need($r);
        $v = $r->validate(['name' => 'required|string|min:2|max:80', 'filters' => 'required|array']);
        abort_if(DB::table('sm_aud_views')->where('owner_id', $this->g->ownerId($r))->count() >= 30, 422, 'Tối đa 30 bộ lọc đã lưu.');
        $id = DB::table('sm_aud_views')->insertGetId(['owner_id' => $this->g->ownerId($r), 'name' => $v['name'], 'filters' => json_encode($v['filters']), 'created_at' => now()]);
        return response()->json(['id' => $id, 'message' => 'Đã lưu bộ lọc.'], 201);
    }

    public function viewDestroy(Request $r, int $id)
    {
        $this->g->need($r);
        DB::table('sm_aud_views')->where('id', $id)->where('owner_id', $this->g->ownerId($r))->delete();
        return ['message' => 'Đã xóa bộ lọc.'];
    }

    public function export(Request $r): StreamedResponse
    {
        $this->g->need($r);
        $q = $this->filtered($r)->orderByDesc('v.occurred_at')->limit(50000);
        $count = min(50000, (clone $q)->count());
        $this->g->log($r, 'export', "Xuất CSV $count dòng nhật ký (" . http_build_query($r->except(['sort', 'dir', 'page'])) . ')');
        $sev = ['info' => 'Thông tin', 'notice' => 'Lưu ý', 'warning' => 'Cảnh báo', 'critical' => 'Nghiêm trọng'];
        $mk = ['reviewed' => 'Đã rà soát', 'flagged' => 'Cần theo dõi'];
        return response()->streamDownload(function () use ($q, $sev, $mk) {
            $f = fopen('php://output', 'w');
            fwrite($f, "\xEF\xBB\xBF");
            fputcsv($f, ['Thời gian', 'Nhóm', 'Hành động', 'Mức độ', 'Trạng thái', 'Người thực hiện', 'Vai trò', 'Mô tả', 'Mã đối tượng', 'Số tiền', 'IP', 'Rà soát', 'Ghi chú rà soát']);
            foreach ($q->cursor() as $x) {
                fputcsv($f, [$x->occurred_at, $x->category, $x->action, $sev[$x->severity] ?? $x->severity, $x->status, $x->actor_name, $x->actor_role,
                    $x->summary, $x->entity_code, $x->amount, $x->ip, $mk[$x->mark_status] ?? '', $x->mark_note]);
            }
            fclose($f);
        }, 'nhat-ky-ke-toan-' . date('Ymd-His') . '.csv', ['Content-Type' => 'text/csv; charset=UTF-8']);
    }

    /* ----------------------------------------------------- settings & access */

    public function settings(Request $r)
    {
        $this->g->need($r);
        return $this->g->settings();
    }

    public function settingsUpdate(Request $r)
    {
        $this->g->need($r, 'manage');
        $v = $r->validate(['big_amount' => 'required|integer|min:0|max:100000000000', 'off_start' => 'required|integer|min:0|max:23',
            'off_end' => 'required|integer|min:1|max:24', 'pending_days' => 'required|integer|min:1|max:90', 'burst_count' => 'required|integer|min:2|max:500',
            'burst_minutes' => 'required|integer|min:1|max:240', 'recon_days' => 'required|integer|min:1|max:90', 'dispute_days' => 'required|integer|min:1|max:90',
            'window_days' => 'required|integer|min:0|max:3650', 'poll_sec' => 'required|integer|min:10|max:600']);
        abort_unless($v['off_start'] < $v['off_end'], 422, 'Giờ bắt đầu phải nhỏ hơn giờ kết thúc làm việc.');
        foreach ($v as $k => $val) DB::table('sm_aud_settings')->updateOrInsert(['k' => $k], ['v' => (string) $val]);
        $this->g->forget();
        $this->g->log($r, 'settings', 'Cập nhật ngưỡng phát hiện bất thường');
        return ['message' => 'Đã lưu ngưỡng phát hiện.', 'settings' => $this->g->settings()];
    }

    public function accessLog(Request $r)
    {
        $this->g->need($r, 'manage');
        return DB::table('sm_aud_access')->when($r->query('action'), fn ($x, $v) => $x->where('action', $v))
            ->orderByDesc('id')->paginate(min((int) $r->query('per_page', 20), 100));
    }
}
