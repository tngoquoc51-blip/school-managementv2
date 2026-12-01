<?php

namespace Modules\Cashbook\Services;

use Illuminate\Contracts\Pagination\LengthAwarePaginator;
use Illuminate\Support\Facades\DB;
use Symfony\Component\HttpFoundation\StreamedResponse;

/** Sổ cái, tổng quan và báo cáo thu – chi. */
class LedgerService
{
    public function __construct(private MasterService $master) {}

    // ───────── Sổ quỹ chi tiết ─────────
    private function ledgerQuery(array $f)
    {
        $running = DB::table('cb_ledger_v as l')->join('cb_accounts as a', 'a.id', '=', 'l.account_id')
            ->selectRaw("l.*, a.name as account_name, a.code as account_code, a.type as account_type, a.color as account_color,
                a.opening_balance + SUM(CASE WHEN l.direction = 'in' THEN l.amount ELSE -l.amount END) OVER (PARTITION BY l.account_id ORDER BY l.entry_at, l.entry_key) AS balance");
        $q = DB::query()->fromSub($running, 't');
        if (! empty($f['account_id'])) $q->where('t.account_id', (int) $f['account_id']);
        if (! empty($f['direction'])) $q->where('t.direction', $f['direction']);
        if (! empty($f['source'])) $q->where('t.source', $f['source']);
        if (! empty($f['category_code'])) $q->where('t.category_code', $f['category_code']);
        if (! empty($f['method'])) $q->where('t.method', $f['method']);
        if (! empty($f['from'])) $q->where('t.entry_date', '>=', $f['from']);
        if (! empty($f['to'])) $q->where('t.entry_date', '<=', $f['to']);
        if (! empty($f['min_amount'])) $q->where('t.amount', '>=', (int) $f['min_amount']);
        if (! empty($f['max_amount'])) $q->where('t.amount', '<=', (int) $f['max_amount']);
        if (! empty($f['search'])) {
            $like = '%' . $f['search'] . '%';
            $q->where(fn ($w) => $w->where('t.counterparty', 'like', $like)->orWhere('t.description', 'like', $like)->orWhere('t.code', 'like', $like)->orWhere('t.reference', 'like', $like));
        }

        return $q;
    }

    public function ledger(array $f, int $perPage): array
    {
        $q = $this->ledgerQuery($f);
        $sum = (clone $q)->selectRaw("COALESCE(SUM(CASE WHEN t.direction = 'in' THEN t.amount END), 0) as total_in, COALESCE(SUM(CASE WHEN t.direction = 'out' THEN t.amount END), 0) as total_out, COUNT(*) as n")->first();
        /** @var LengthAwarePaginator $page */
        $page = $q->orderByDesc('t.entry_at')->orderByDesc('t.entry_key')->paginate($perPage);

        return ['page' => $page, 'summary' => ['total_in' => (int) $sum->total_in, 'total_out' => (int) $sum->total_out, 'net' => (int) $sum->total_in - (int) $sum->total_out, 'count' => (int) $sum->n]];
    }

    public function exportLedger(array $f): StreamedResponse
    {
        $rows = $this->ledgerQuery($f)->orderBy('t.entry_at')->orderBy('t.entry_key')->limit(50000)->get();
        $labels = ['payment' => 'Học phí', 'voucher' => 'Phiếu thu/chi', 'transfer' => 'Chuyển quỹ'];

        return response()->streamDownload(function () use ($rows, $labels) {
            $o = fopen('php://output', 'w');
            fwrite($o, "\xEF\xBB\xBF");
            fputcsv($o, ['Thời gian', 'Số chứng từ', 'Quỹ', 'Nguồn', 'Hạng mục', 'Đối tượng', 'Diễn giải', 'Thu', 'Chi', 'Số dư sau']);
            foreach ($rows as $r) {
                fputcsv($o, [$r->entry_at, $r->code, $r->account_name, $labels[$r->source] ?? $r->source, $r->category_name, $r->counterparty, $r->description,
                    $r->direction === 'in' ? $r->amount : '', $r->direction === 'out' ? $r->amount : '', $r->balance]);
            }
            fclose($o);
        }, 'so_quy_' . date('Ymd_His') . '.csv', ['Content-Type' => 'text/csv; charset=UTF-8']);
    }

    // ───────── Tổng quan ─────────
    public function overview(?string $from, ?string $to): array
    {
        $from = $from ?: date('Y-m-01');
        $to = $to ?: date('Y-m-d');
        $today = date('Y-m-d');
        $accounts = $this->master->accounts();
        $active = array_values(array_filter($accounts, fn ($a) => $a['is_active']));

        $agg = fn (string $a, string $b) => DB::table('cb_ledger_v')->whereBetween('entry_date', [$a, $b])
            ->selectRaw("COALESCE(SUM(CASE WHEN direction = 'in' THEN amount END), 0) as i, COALESCE(SUM(CASE WHEN direction = 'out' THEN amount END), 0) as o, COUNT(*) as n")->first();
        $tNow = $agg($today, $today);
        $tRange = $agg($from, $to);
        // kỳ liền trước cùng độ dài để so sánh
        $days = max(1, (int) ((strtotime($to) - strtotime($from)) / 86400) + 1);
        $prevTo = date('Y-m-d', strtotime($from . ' -1 day'));
        $prevFrom = date('Y-m-d', strtotime($prevTo . ' -' . ($days - 1) . ' days'));
        $tPrev = $agg($prevFrom, $prevTo);

        $series = DB::table('cb_ledger_v')->whereBetween('entry_date', [date('Y-m-d', strtotime('-29 days')), $today])
            ->selectRaw("entry_date as d, SUM(CASE WHEN direction = 'in' THEN amount ELSE 0 END) as i, SUM(CASE WHEN direction = 'out' THEN amount ELSE 0 END) as o")->groupBy('entry_date')->get()->keyBy('d');
        $daily = [];
        for ($i = 29; $i >= 0; $i--) {
            $d = date('Y-m-d', strtotime("-$i days"));
            $daily[] = ['date' => $d, 'in' => (int) ($series[$d]->i ?? 0), 'out' => (int) ($series[$d]->o ?? 0)];
        }

        $byCat = DB::table('cb_ledger_v')->whereBetween('entry_date', [$from, $to])->where('source', '<>', 'transfer')
            ->selectRaw('direction, category_code as code, category_name as name, category_color as color, SUM(amount) as total, COUNT(*) as n')->groupBy('direction', 'category_code', 'category_name', 'category_color')->orderByDesc('total')->get()
            ->map(fn ($r) => ['direction' => $r->direction, 'code' => $r->code, 'name' => $r->name, 'color' => $r->color, 'total' => (int) $r->total, 'count' => (int) $r->n])->all();
        $byMethod = DB::table('cb_ledger_v')->whereBetween('entry_date', [$from, $to])->where('source', 'payment')
            ->selectRaw('method, SUM(amount) as total, COUNT(*) as n')->groupBy('method')->get()->map(fn ($r) => ['method' => $r->method, 'total' => (int) $r->total, 'count' => (int) $r->n])->all();

        $pendingPay = DB::table('sm_payments')->where('status', 'pending')->selectRaw('COUNT(*) as n, COALESCE(SUM(amount), 0) as s')->first();
        $pendingV = DB::table('cb_vouchers')->where('status', 'pending')->selectRaw('COUNT(*) as n, COALESCE(SUM(amount), 0) as s')->first();
        $draftV = DB::table('cb_vouchers')->where('status', 'draft')->count();
        $openShifts = DB::table('cb_shifts as s')->join('cb_accounts as a', 'a.id', '=', 's.account_id')->where('s.status', 'open')->get(['s.id', 's.account_id', 'a.name as account_name', 's.opened_at', 's.opened_by'])->map(fn ($r) => (array) $r)->all();
        $counts = DB::table('cb_counts as c')->join('cb_accounts as a', 'a.id', '=', 'c.account_id')->orderByDesc('c.counted_at')->limit(5)
            ->get(['c.id', 'c.counted_at', 'c.system_balance', 'c.counted_amount', 'c.diff_amount', 'a.name as account_name'])->map(fn ($r) => (array) $r)->all();
        $recent = $this->ledger([], 8)['page']->getCollection()->values()->all();

        return [
            'range' => ['from' => $from, 'to' => $to, 'prev_from' => $prevFrom, 'prev_to' => $prevTo],
            'accounts' => $accounts,
            'total_balance' => array_sum(array_map(fn ($a) => $a['is_active'] ? $a['balance'] : 0, $accounts)),
            'today' => ['in' => (int) $tNow->i, 'out' => (int) $tNow->o, 'count' => (int) $tNow->n],
            'period' => ['in' => (int) $tRange->i, 'out' => (int) $tRange->o, 'net' => (int) $tRange->i - (int) $tRange->o, 'count' => (int) $tRange->n],
            'prev' => ['in' => (int) $tPrev->i, 'out' => (int) $tPrev->o],
            'daily' => $daily, 'by_category' => $byCat, 'by_method' => $byMethod,
            'pending_payments' => ['count' => (int) $pendingPay->n, 'amount' => (int) $pendingPay->s],
            'pending_vouchers' => ['count' => (int) $pendingV->n, 'amount' => (int) $pendingV->s], 'draft_vouchers' => $draftV,
            'open_shifts' => $openShifts, 'recent_counts' => $counts, 'recent' => $recent,
            'budgets' => array_values(array_filter($this->master->budgets(date('Y-m')), fn ($b) => $b['limit'] > 0)),
            'active_accounts' => count($active),
        ];
    }

    // ───────── Báo cáo ─────────
    public function report(string $group, string $from, string $to, ?int $accountId): array
    {
        $fmt = $group === 'month' ? '%Y-%m' : '%Y-%m-%d';
        $acc = fn ($q) => $accountId ? $q->where('account_id', $accountId) : $q;

        $opening = DB::table('cb_accounts')->when($accountId, fn ($q) => $q->where('id', $accountId))->where('is_active', 1)->sum('opening_balance');
        $before = $acc(DB::table('cb_ledger_v'))->where('entry_date', '<', $from)->selectRaw("COALESCE(SUM(CASE WHEN direction = 'in' THEN amount ELSE -amount END), 0) as n")->value('n');
        $openBal = (int) $opening + (int) $before;

        $rows = $acc(DB::table('cb_ledger_v'))->whereBetween('entry_date', [$from, $to])
            ->selectRaw("DATE_FORMAT(entry_date, '$fmt') as period, SUM(CASE WHEN direction = 'in' THEN amount ELSE 0 END) as i, SUM(CASE WHEN direction = 'out' THEN amount ELSE 0 END) as o, COUNT(*) as n")
            ->groupBy('period')->orderBy('period')->get();
        $bal = $openBal;
        $table = [];
        foreach ($rows as $r) {
            $bal += (int) $r->i - (int) $r->o;
            $table[] = ['period' => $r->period, 'in' => (int) $r->i, 'out' => (int) $r->o, 'net' => (int) $r->i - (int) $r->o, 'count' => (int) $r->n, 'closing' => $bal];
        }
        $byCat = $acc(DB::table('cb_ledger_v'))->whereBetween('entry_date', [$from, $to])->where('source', '<>', 'transfer')
            ->selectRaw('direction, category_name as name, category_color as color, SUM(amount) as total, COUNT(*) as n')->groupBy('direction', 'category_name', 'category_color')->orderByDesc('total')->get()
            ->map(fn ($r) => ['direction' => $r->direction, 'name' => $r->name, 'color' => $r->color, 'total' => (int) $r->total, 'count' => (int) $r->n])->all();
        $byAccount = DB::table('cb_ledger_v as l')->join('cb_accounts as a', 'a.id', '=', 'l.account_id')->whereBetween('l.entry_date', [$from, $to])->when($accountId, fn ($q) => $q->where('l.account_id', $accountId))
            ->selectRaw("a.name, SUM(CASE WHEN l.direction = 'in' THEN l.amount ELSE 0 END) as i, SUM(CASE WHEN l.direction = 'out' THEN l.amount ELSE 0 END) as o")->groupBy('a.id', 'a.name')->get()
            ->map(fn ($r) => ['name' => $r->name, 'in' => (int) $r->i, 'out' => (int) $r->o])->all();
        $topPayers = DB::table('cb_ledger_v')->where('source', 'payment')->whereBetween('entry_date', [$from, $to])->when($accountId, fn ($q) => $q->where('account_id', $accountId))
            ->selectRaw('DATE_FORMAT(entry_date, "%d/%m") as d, SUM(amount) s')->groupBy('entry_date')->orderByDesc('s')->limit(5)->get()->map(fn ($r) => ['date' => $r->d, 'total' => (int) $r->s])->all();

        return ['group' => $group, 'from' => $from, 'to' => $to, 'opening' => $openBal, 'closing' => $bal, 'rows' => $table,
            'total_in' => array_sum(array_column($table, 'in')), 'total_out' => array_sum(array_column($table, 'out')),
            'by_category' => $byCat, 'by_account' => $byAccount, 'best_days' => $topPayers];
    }

    public function exportReport(string $group, string $from, string $to, ?int $accountId): StreamedResponse
    {
        $r = $this->report($group, $from, $to, $accountId);

        return response()->streamDownload(function () use ($r) {
            $o = fopen('php://output', 'w');
            fwrite($o, "\xEF\xBB\xBF");
            fputcsv($o, ['Kỳ', 'Số giao dịch', 'Thu', 'Chi', 'Chênh lệch', 'Tồn cuối kỳ']);
            fputcsv($o, ['Tồn đầu kỳ', '', '', '', '', $r['opening']]);
            foreach ($r['rows'] as $x) fputcsv($o, [$x['period'], $x['count'], $x['in'], $x['out'], $x['net'], $x['closing']]);
            fputcsv($o, ['Cộng', '', $r['total_in'], $r['total_out'], $r['total_in'] - $r['total_out'], $r['closing']]);
            fclose($o);
        }, "bao_cao_quy_{$group}_" . date('Ymd') . '.csv', ['Content-Type' => 'text/csv; charset=UTF-8']);
    }
}
