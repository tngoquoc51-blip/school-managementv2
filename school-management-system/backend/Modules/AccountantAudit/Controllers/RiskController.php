<?php

namespace Modules\AccountantAudit\Controllers;

use App\Http\Controllers\Controller;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Modules\AccountantAudit\Services\AuditGuard;

class RiskController extends Controller
{
    public function __construct(private AuditGuard $g) {}

    /* ---------------------------------------------------------- anomalies */

    /** 10 phép kiểm tra bất thường tính trực tiếp từ dữ liệu giao dịch thật. */
    public function anomalies(Request $r)
    {
        $this->g->need($r);
        $s = $this->g->settings();
        $since = $this->g->since($r);
        $money = fn ($n) => number_format((int) $n, 0, ',', '.') . 'đ';
        $payBase = fn () => DB::table('sm_payments as p')->leftJoin('sm_students as s', 's.id', '=', 'p.student_id')
            ->when($since, fn ($x, $v) => $x->where(DB::raw('COALESCE(p.confirmed_at,p.created_at)'), '>=', $v));
        $mapPay = fn ($x) => ['uid' => 'pay:' . $x->id, 'label' => $x->receipt_code . ' · ' . ($x->student_name ?? ''), 'detail' => $x->detail,
            'amount' => (int) $x->amount, 'at' => $x->at, 'actor' => $x->confirmed_by];
        $cols = ['p.id', 'p.receipt_code', 'p.amount', 'p.confirmed_by', 's.full_name as student_name', DB::raw('COALESCE(p.confirmed_at,p.created_at) as at')];
        $checks = [];

        // 1. Số tiền lớn
        $q = $payBase()->where('p.status', 'confirmed')->where('p.amount', '>=', $s['big_amount']);
        $checks[] = $this->check('big_amount', 'Phiếu thu số tiền lớn', "Phiếu thu đã xác nhận từ {$money($s['big_amount'])} trở lên – nên đối chiếu chứng từ.", 'notice', (clone $q)->count(),
            (clone $q)->orderByDesc('p.amount')->limit(10)->get(array_merge($cols, [DB::raw("CONCAT('Thu ', FORMAT(p.amount,0), 'đ') as detail")]))->map($mapPay));

        // 2. Ngoài giờ làm việc
        $q = DB::table('v_acc_activity as v')->whereIn('v.category', ['payment', 'period', 'waiver', 'fee'])
            ->when($since, fn ($x, $v) => $x->where('v.occurred_at', '>=', $v))
            ->whereRaw('(HOUR(v.occurred_at) < ? OR HOUR(v.occurred_at) >= ?)', [$s['off_start'], $s['off_end']]);
        $checks[] = $this->check('off_hours', 'Thao tác ngoài giờ làm việc', "Hoạt động tài chính ngoài khoảng {$s['off_start']}h–{$s['off_end']}h.", 'warning', (clone $q)->count(),
            (clone $q)->orderByDesc('v.occurred_at')->limit(10)->get(['v.uid', 'v.summary', 'v.amount', 'v.occurred_at', 'v.actor_name'])
                ->map(fn ($x) => ['uid' => $x->uid, 'label' => $x->summary, 'detail' => 'Lúc ' . substr($x->occurred_at, 11, 5), 'amount' => $x->amount, 'at' => $x->occurred_at, 'actor' => $x->actor_name]));

        // 3. Phiếu bị từ chối / hủy
        $q = $payBase()->whereIn('p.status', ['rejected', 'void', 'cancelled', 'voided']);
        $checks[] = $this->check('rejected_void', 'Phiếu thu bị từ chối hoặc hủy', 'Cần xem lý do và người xử lý, tránh hủy rồi thu lại ngoài sổ.', 'warning', (clone $q)->count(),
            (clone $q)->orderByDesc('at')->limit(10)->get(array_merge($cols, [DB::raw("COALESCE(p.reject_reason,'Không ghi lý do') as detail")]))->map($mapPay));

        // 4. Chờ xác nhận quá hạn
        $q = DB::table('sm_payments as p')->leftJoin('sm_students as s', 's.id', '=', 'p.student_id')->where('p.status', 'pending')
            ->where('p.created_at', '<', now()->subDays($s['pending_days']));
        $checks[] = $this->check('pending_stale', 'Phiếu chờ xác nhận quá hạn', "Phiếu ở trạng thái chờ quá {$s['pending_days']} ngày.", 'warning', (clone $q)->count(),
            (clone $q)->orderBy('p.created_at')->limit(10)->get(array_merge($cols, [DB::raw("CONCAT('Chờ ', DATEDIFF(NOW(), p.created_at), ' ngày') as detail")]))->map($mapPay));

        // 5. Thu vượt số tiền hóa đơn
        $q = DB::table('sm_payments as p')->join('sm_invoices as i', 'i.id', '=', 'p.invoice_id')->where('p.status', 'confirmed')
            ->groupBy('i.id', 'i.code', 'i.total')->havingRaw('SUM(p.amount) > i.total');
        $over = (clone $q)->selectRaw('i.id, i.code, i.total, SUM(p.amount) paid')->orderByRaw('SUM(p.amount) - i.total DESC')->limit(10)->get();
        $overCount = DB::query()->fromSub((clone $q)->selectRaw('i.id'), 't')->count();
        $checks[] = $this->check('overpaid', 'Thu vượt số tiền hóa đơn', 'Tổng tiền đã thu lớn hơn giá trị hóa đơn – có thể thu trùng hoặc nhập sai.', 'critical', $overCount,
            $over->map(fn ($x) => ['uid' => null, 'label' => 'Hóa đơn ' . $x->code, 'detail' => 'Đã thu ' . $money($x->paid) . ' / hóa đơn ' . $money($x->total) . ' (dư ' . $money($x->paid - $x->total) . ')',
                'amount' => (int) ($x->paid - $x->total), 'at' => null, 'actor' => null, 'entity_code' => $x->code]));

        // 6. Trùng mã tham chiếu giao dịch
        $dup = DB::table('sm_payments')->where('status', 'confirmed')->whereNotNull('reference')->where('reference', '<>', '')
            ->groupBy('reference')->havingRaw('COUNT(*) > 1');
        $dupRows = (clone $dup)->selectRaw('reference, COUNT(*) n, SUM(amount) total, MIN(receipt_code) first_code')->orderByDesc('n')->limit(10)->get();
        $checks[] = $this->check('duplicate_ref', 'Trùng mã tham chiếu giao dịch', 'Cùng một mã chuyển khoản/giao dịch được dùng cho nhiều phiếu thu.', 'critical',
            DB::query()->fromSub((clone $dup)->selectRaw('reference'), 't')->count(),
            $dupRows->map(fn ($x) => ['uid' => null, 'label' => 'Mã tham chiếu ' . $x->reference, 'detail' => $x->n . ' phiếu · tổng ' . $money($x->total),
                'amount' => (int) $x->total, 'at' => null, 'actor' => null, 'entity_code' => $x->first_code]));

        // 7. Xử lý dồn dập
        $bm = max(1, $s['burst_minutes']) * 60;
        $burst = DB::table('v_acc_activity as v')->where('v.category', 'payment')->where('v.actor_name', '<>', 'Chưa có người xử lý')
            ->when($since, fn ($x, $v) => $x->where('v.occurred_at', '>=', $v))
            ->groupBy('v.actor_name', DB::raw("FLOOR(UNIX_TIMESTAMP(v.occurred_at)/$bm)"))->havingRaw('COUNT(*) >= ?', [$s['burst_count']]);
        $burstRows = (clone $burst)->selectRaw('v.actor_name, MIN(v.occurred_at) t0, COUNT(*) n, COALESCE(SUM(v.amount),0) total')->orderByDesc('n')->limit(10)->get();
        $checks[] = $this->check('burst', 'Xử lý giao dịch dồn dập', "Một người xử lý từ {$s['burst_count']} phiếu trong {$s['burst_minutes']} phút.", 'warning',
            DB::query()->fromSub((clone $burst)->selectRaw('v.actor_name'), 't')->count(),
            $burstRows->map(fn ($x) => ['uid' => null, 'label' => $x->actor_name, 'detail' => $x->n . ' phiếu trong ' . $s['burst_minutes'] . ' phút · ' . $money($x->total),
                'amount' => (int) $x->total, 'at' => $x->t0, 'actor' => $x->actor_name]));

        // 8. Chưa đối soát
        $q = DB::table('sm_payments as p')->leftJoin('sm_payment_recon as rc', 'rc.payment_id', '=', 'p.id')->leftJoin('sm_students as s', 's.id', '=', 'p.student_id')
            ->where('p.status', 'confirmed')->where('p.method', 'bank_transfer')->whereNull('rc.payment_id')
            ->where('p.paid_at', '<', now()->subDays($s['recon_days']))
            ->when($since, fn ($x, $v) => $x->where('p.paid_at', '>=', $v));
        $checks[] = $this->check('unreconciled', 'Chưa đối soát sao kê', "Chuyển khoản đã thu quá {$s['recon_days']} ngày nhưng chưa đối chiếu sao kê ngân hàng.", 'notice', (clone $q)->count(),
            (clone $q)->orderByDesc('p.paid_at')->limit(10)->get(array_merge($cols, [DB::raw("CONCAT('Thu ', DATE_FORMAT(p.paid_at,'%d/%m/%Y')) as detail")]))->map($mapPay));

        // 9. Khiếu nại chưa phản hồi
        $q = DB::table('sm_invoice_disputes as d')->join('sm_invoices as i', 'i.id', '=', 'd.invoice_id')->leftJoin('sm_students as st', 'st.id', '=', 'd.student_id')
            ->where('d.status', 'open')->where('d.created_at', '<', now()->subDays($s['dispute_days']));
        $checks[] = $this->check('dispute_open', 'Khiếu nại hóa đơn chưa phản hồi', "Khiếu nại mở quá {$s['dispute_days']} ngày chưa được trả lời.", 'warning', (clone $q)->count(),
            (clone $q)->orderBy('d.created_at')->limit(10)->get(['d.id', 'i.code', 'st.full_name', 'd.message', 'd.created_at'])
                ->map(fn ($x) => ['uid' => 'dsp:' . $x->id, 'label' => 'HĐ ' . $x->code . ' · ' . $x->full_name, 'detail' => mb_substr($x->message, 0, 90),
                    'amount' => null, 'at' => $x->created_at, 'actor' => null]));

        // 10. Miễn giảm 100%
        $q = DB::table('sm_fee_waivers as w')->leftJoin('sm_students as st', 'st.id', '=', 'w.student_id')->where('w.percent', '>=', 100)
            ->when($since, fn ($x, $v) => $x->where('w.created_at', '>=', $v));
        $checks[] = $this->check('waiver_full', 'Miễn giảm 100%', 'Miễn toàn bộ học phí – cần kiểm tra hồ sơ đối tượng chính sách.', 'notice', (clone $q)->count(),
            (clone $q)->orderByDesc('w.created_at')->limit(10)->get(['w.id', 'w.label', 'w.approved_by', 'w.created_at', 'st.full_name'])
                ->map(fn ($x) => ['uid' => 'wv:' . $x->id, 'label' => $x->full_name . ' · ' . $x->label, 'detail' => 'Duyệt bởi ' . ($x->approved_by ?: 'chưa rõ'),
                    'amount' => null, 'at' => $x->created_at, 'actor' => $x->approved_by]));

        $tot = ['critical' => 0, 'warning' => 0, 'notice' => 0];
        foreach ($checks as $c) if ($c['count'] > 0) $tot[$c['severity']]++;
        return ['generated_at' => now()->format('Y-m-d H:i:s'), 'checks' => $checks, 'totals' => $tot,
            'issues' => $tot['critical'] + $tot['warning']];
    }

    private function check(string $key, string $title, string $desc, string $sev, int $count, $items): array
    {
        return ['key' => $key, 'title' => $title, 'description' => $desc, 'severity' => $sev, 'count' => $count, 'items' => collect($items)->values()];
    }

    /* ------------------------------------------------------------- alerts */

    private function alertsQuery(Request $r, bool $withColumns = true)
    {
        $q = $this->g->financeAlerts($r->query('scope') === 'all' && $this->g->can($r, 'manage'));
        if ($withColumns) {
            $q->select('a.*', 'ru.code as rule_code', 'ru.name as rule_name', 'l.summary as ref_summary', 'l.module as ref_module');
        }
        return $q;
    }

    public function alerts(Request $r)
    {
        $this->g->need($r);
        $counts = $this->alertsQuery($r, false)->selectRaw('a.status, COUNT(*) n')->groupBy('a.status')->pluck('n', 'status');
        $list = $this->alertsQuery($r)->when($r->query('status'), fn ($x, $v) => $x->where('a.status', $v))
            ->orderByRaw("FIELD(a.status,'open','ack','resolved')")->orderByDesc('a.created_at')->paginate(min((int) $r->query('per_page', 15), 100));
        return ['counts' => ['open' => (int) ($counts['open'] ?? 0), 'ack' => (int) ($counts['ack'] ?? 0), 'resolved' => (int) ($counts['resolved'] ?? 0)], 'list' => $list];
    }

    public function ack(Request $r, int $id)
    {
        $this->g->need($r);
        $a = DB::table('sm_log_alerts')->where('id', $id)->first();
        abort_unless($a, 404, 'Không tìm thấy cảnh báo.');
        abort_unless($a->status === 'open', 422, 'Cảnh báo này đã được xác nhận hoặc đóng.');
        DB::table('sm_log_alerts')->where('id', $id)->update(['status' => 'ack', 'ack_by' => $this->g->actor($r), 'ack_at' => now()]);
        $this->g->log($r, 'ack', "Xác nhận đã nhận cảnh báo #$id: {$a->title}");
        return ['message' => 'Đã xác nhận đang xử lý cảnh báo.'];
    }

    public function resolve(Request $r, int $id)
    {
        $this->g->need($r, 'manage');
        $v = $r->validate(['note' => 'required|string|min:3|max:255']);
        $a = DB::table('sm_log_alerts')->where('id', $id)->first();
        abort_unless($a, 404, 'Không tìm thấy cảnh báo.');
        abort_if($a->status === 'resolved', 422, 'Cảnh báo này đã được đóng.');
        DB::table('sm_log_alerts')->where('id', $id)->update(['status' => 'resolved', 'resolved_by' => $this->g->actor($r), 'resolved_at' => now(), 'resolve_note' => $v['note'],
            'ack_by' => $a->ack_by ?? $this->g->actor($r), 'ack_at' => $a->ack_at ?? now()]);
        $this->g->log($r, 'resolve', "Đóng cảnh báo #$id: {$a->title}");
        return ['message' => 'Đã đóng cảnh báo.'];
    }

    /* ------------------------------------------------------------- actors */

    public function actors(Request $r)
    {
        $this->g->need($r);
        $s = $this->g->settings();
        $since = $this->g->since($r);
        $rows = DB::table('v_acc_activity as v')->where('v.category', '<>', 'audit')
            ->when($since, fn ($x, $v) => $x->where('v.occurred_at', '>=', $v))
            ->groupBy('v.actor_name', 'v.actor_role')
            ->selectRaw("v.actor_name name, v.actor_role role, COUNT(*) events, MIN(v.occurred_at) first_at, MAX(v.occurred_at) last_at,
                COUNT(DISTINCT DATE(v.occurred_at)) active_days,
                SUM(v.action='payment.confirm') confirmed, COALESCE(SUM(CASE WHEN v.action='payment.confirm' THEN v.amount END),0) money,
                SUM(v.action IN ('payment.reject','payment.void')) rejected,
                SUM(v.severity='critical') critical, SUM(v.severity='warning') warning,
                SUM(HOUR(v.occurred_at) < {$s['off_start']} OR HOUR(v.occurred_at) >= {$s['off_end']}) off_hours")
            ->orderByDesc('events')->limit(100)->get()
            ->map(function ($x) {
                $score = $x->critical * 5 + $x->warning * 2 + $x->off_hours;
                $x->risk_score = (int) $score;
                $x->risk = $score >= 20 ? 'high' : ($score >= 8 ? 'medium' : 'low');
                return $x;
            });
        return $rows;
    }

    /* ---------------------------------------------------------- integrity */

    public function integrity(Request $r)
    {
        $this->g->need($r);
        $st = DB::table('sm_audit_logs')->selectRaw('COUNT(*) total, SUM(row_hash IS NOT NULL) chained, MIN(id) min_id, MAX(id) max_id, MAX(occurred_at) last_at')->first();
        return ['stats' => $st, 'runs' => DB::table('sm_aud_verify_runs')->orderByDesc('id')->limit(10)->get()
            ->map(function ($x) { $x->detail = $x->detail ? json_decode($x->detail, true) : null; return $x; })];
    }

    /**
     * Kiểm tra liên kết chuỗi: prev_hash của dòng sau phải bằng row_hash của dòng liền trước, và không thiếu id.
     * Lưu ý: không tính lại nội dung hash (công thức do hệ thống ghi log quản lý) – chỉ phát hiện đứt/chèn/xóa dòng.
     */
    public function verify(Request $r)
    {
        $this->g->need($r);
        $t0 = microtime(true);
        $scanned = $chained = $unchained = $broken = $gaps = 0;
        $issues = [];
        $prevId = null; $prevHash = null;
        DB::table('sm_audit_logs')->select('id', 'prev_hash', 'row_hash')->orderBy('id')->chunk(2000, function ($rows) use (&$scanned, &$chained, &$unchained, &$broken, &$gaps, &$issues, &$prevId, &$prevHash) {
            foreach ($rows as $x) {
                $scanned++;
                if ($prevId !== null && $x->id - $prevId > 1) {
                    $gaps++;
                    if (count($issues) < 60) $issues[] = ['type' => 'gap', 'id' => $x->id, 'text' => 'Thiếu ' . ($x->id - $prevId - 1) . ' dòng giữa #' . $prevId . ' và #' . $x->id];
                }
                if ($x->row_hash === null) { $unchained++; }
                else {
                    $chained++;
                    if ($prevId !== null && $x->id - $prevId === 1 && $prevHash !== null && $x->prev_hash !== null && $x->prev_hash !== $prevHash) {
                        $broken++;
                        if (count($issues) < 60) $issues[] = ['type' => 'broken', 'id' => $x->id, 'text' => "Dòng #{$x->id}: prev_hash không khớp row_hash của dòng #{$prevId}"];
                    }
                }
                $prevId = $x->id; $prevHash = $x->row_hash;
            }
        });
        $result = $broken > 0 ? 'fail' : ($gaps > 0 ? 'warning' : 'ok');
        $ms = (int) ((microtime(true) - $t0) * 1000);
        $id = DB::table('sm_aud_verify_runs')->insertGetId(['run_by' => $this->g->actor($r), 'scanned' => $scanned, 'chained' => $chained, 'unchained' => $unchained,
            'broken' => $broken, 'gaps' => $gaps, 'result' => $result, 'detail' => json_encode($issues), 'duration_ms' => $ms, 'created_at' => now()]);
        $this->g->log($r, 'verify', "Kiểm tra toàn vẹn: $scanned dòng, $broken đứt chuỗi, $gaps khoảng trống → $result");
        return ['id' => $id, 'result' => $result, 'scanned' => $scanned, 'chained' => $chained, 'unchained' => $unchained, 'broken' => $broken, 'gaps' => $gaps,
            'issues' => $issues, 'duration_ms' => $ms];
    }
}
