<?php

namespace Modules\Cashbook\Services;

use Illuminate\Support\Facades\DB;
use Modules\Cashbook\Support\CashMeta;
use Modules\Catalog\Exceptions\CatalogException;

/** Ca thu quỹ (mở/chốt ca) và kiểm kê tiền mặt. */
class ShiftService
{
    public function __construct(private MasterService $master, private AuditService $audit) {}

    public function shifts(array $f, int $perPage)
    {
        $q = DB::table('cb_shifts as s')->join('cb_accounts as a', 'a.id', '=', 's.account_id')->selectRaw('s.*, a.name as account_name, a.color as account_color')->orderByDesc('s.opened_at');
        if (! empty($f['account_id'])) $q->where('s.account_id', (int) $f['account_id']);
        if (! empty($f['status'])) $q->where('s.status', $f['status']);
        if (! empty($f['from'])) $q->where('s.opened_at', '>=', $f['from'] . ' 00:00:00');
        if (! empty($f['to'])) $q->where('s.opened_at', '<=', $f['to'] . ' 23:59:59');
        $p = $q->paginate($perPage);
        $p->setCollection($p->getCollection()->map(fn ($r) => $this->present($r)));

        return $p;
    }

    private function present($r): array
    {
        $a = (array) $r;
        foreach (['id', 'account_id', 'opening_amount', 'total_in', 'total_out'] as $k) $a[$k] = (int) $a[$k];
        foreach (['expected_amount', 'counted_amount', 'diff_amount'] as $k) $a[$k] = $a[$k] === null ? null : (int) $a[$k];
        if ($a['status'] === 'open') {
            $live = $this->flow((int) $a['account_id'], $a['opened_at']);
            $a['live_in'] = $live['in'];
            $a['live_out'] = $live['out'];
            $a['live_balance'] = $this->master->balance((int) $a['account_id']);
        }

        return $a;
    }

    private function flow(int $accountId, string $since): array
    {
        $r = DB::table('cb_ledger_v')->where('account_id', $accountId)->where('entry_at', '>=', $since)
            ->selectRaw("COALESCE(SUM(CASE WHEN direction = 'in' THEN amount END), 0) as i, COALESCE(SUM(CASE WHEN direction = 'out' THEN amount END), 0) as o, COUNT(*) as n")->first();

        return ['in' => (int) $r->i, 'out' => (int) $r->o, 'count' => (int) $r->n];
    }

    /** Ca đang mở của từng quỹ (hoặc một quỹ). */
    public function current(?int $accountId = null): array
    {
        $q = DB::table('cb_shifts as s')->join('cb_accounts as a', 'a.id', '=', 's.account_id')->where('s.status', 'open')->selectRaw('s.*, a.name as account_name, a.color as account_color');
        if ($accountId) $q->where('s.account_id', $accountId);

        return $q->get()->map(fn ($r) => $this->present($r))->all();
    }

    public function open(int $accountId, ?string $note): array
    {
        $acc = DB::table('cb_accounts')->where('id', $accountId)->first();
        if (! $acc || ! $acc->is_active) throw new CatalogException('Tài khoản quỹ không hợp lệ.', 422);
        if (DB::table('cb_shifts')->where('account_id', $accountId)->where('status', 'open')->exists()) throw new CatalogException('Quỹ này đang có ca chưa chốt.', 409);
        $id = DB::table('cb_shifts')->insertGetId(['account_id' => $accountId, 'opened_at' => now(), 'opened_by' => CashMeta::actor(), 'opening_amount' => $this->master->balance($accountId), 'status' => 'open', 'note' => $note]);
        $this->audit->log('shift', $id, $acc->name, 'open', 'Số dư đầu ca ' . number_format($this->master->balance($accountId), 0, ',', '.') . ' ₫');

        return $this->present(DB::table('cb_shifts as s')->join('cb_accounts as a', 'a.id', '=', 's.account_id')->selectRaw('s.*, a.name as account_name, a.color as account_color')->where('s.id', $id)->first());
    }

    /** Chốt ca: đếm tiền thực tế, ghi chênh lệch so với sổ và lưu biên bản kiểm kê. */
    public function close(int $id, int $counted, ?array $denoms, ?string $note): array
    {
        $s = DB::table('cb_shifts')->where('id', $id)->first();
        if (! $s) throw new CatalogException('Không tìm thấy ca.', 404);
        if ($s->status !== 'open') throw new CatalogException('Ca đã được chốt.', 409);
        $expected = $this->master->balance((int) $s->account_id);
        $diff = $counted - $expected;
        if ($diff !== 0 && trim((string) $note) === '') {
            throw new CatalogException('Quỹ lệch ' . number_format($diff, 0, ',', '.') . ' ₫, hãy ghi lý do ở phần ghi chú.', 422, ['note' => ['Bắt buộc ghi lý do khi quỹ lệch.']]);
        }
        $flow = $this->flow((int) $s->account_id, $s->opened_at);
        DB::transaction(function () use ($id, $s, $expected, $counted, $diff, $flow, $note, $denoms) {
            DB::table('cb_shifts')->where('id', $id)->update(['closed_at' => now(), 'closed_by' => CashMeta::actor(), 'total_in' => $flow['in'], 'total_out' => $flow['out'],
                'expected_amount' => $expected, 'counted_amount' => $counted, 'diff_amount' => $diff, 'status' => 'closed', 'note' => $note ?: $s->note]);
            DB::table('cb_counts')->insert(['account_id' => $s->account_id, 'shift_id' => $id, 'counted_at' => now(), 'counted_by' => CashMeta::actor(), 'system_balance' => $expected,
                'counted_amount' => $counted, 'diff_amount' => $diff, 'denominations' => $denoms ? json_encode($denoms) : null, 'note' => $note]);
        });
        $this->audit->log('shift', $id, 'Ca #' . $id, 'close', 'Sổ ' . number_format($expected, 0, ',', '.') . ' ₫, đếm ' . number_format($counted, 0, ',', '.') . ' ₫, lệch ' . number_format($diff, 0, ',', '.') . ' ₫');

        return $this->present(DB::table('cb_shifts as s')->join('cb_accounts as a', 'a.id', '=', 's.account_id')->selectRaw('s.*, a.name as account_name, a.color as account_color')->where('s.id', $id)->first());
    }

    // ───────── Kiểm kê độc lập ─────────
    public function counts(array $f, int $perPage)
    {
        $q = DB::table('cb_counts as c')->join('cb_accounts as a', 'a.id', '=', 'c.account_id')->selectRaw('c.*, a.name as account_name')->orderByDesc('c.counted_at');
        if (! empty($f['account_id'])) $q->where('c.account_id', (int) $f['account_id']);
        if (! empty($f['only_diff'])) $q->where('c.diff_amount', '<>', 0);
        if (! empty($f['from'])) $q->where('c.counted_at', '>=', $f['from'] . ' 00:00:00');
        if (! empty($f['to'])) $q->where('c.counted_at', '<=', $f['to'] . ' 23:59:59');
        $p = $q->paginate($perPage);
        $p->setCollection($p->getCollection()->map(function ($r) {
            $a = (array) $r;
            $a['denominations'] = $r->denominations ? json_decode($r->denominations, true) : null;
            foreach (['id', 'account_id', 'system_balance', 'counted_amount', 'diff_amount'] as $k) $a[$k] = (int) $a[$k];

            return $a;
        }));

        return $p;
    }

    public function createCount(int $accountId, int $counted, ?array $denoms, ?string $note): array
    {
        $acc = DB::table('cb_accounts')->where('id', $accountId)->first();
        if (! $acc) throw new CatalogException('Không tìm thấy tài khoản quỹ.', 404);
        $sys = $this->master->balance($accountId);
        $diff = $counted - $sys;
        if ($diff !== 0 && trim((string) $note) === '') throw new CatalogException('Quỹ lệch ' . number_format($diff, 0, ',', '.') . ' ₫, hãy ghi lý do.', 422, ['note' => ['Bắt buộc ghi lý do khi quỹ lệch.']]);
        $id = DB::table('cb_counts')->insertGetId(['account_id' => $accountId, 'counted_at' => now(), 'counted_by' => CashMeta::actor(), 'system_balance' => $sys, 'counted_amount' => $counted,
            'diff_amount' => $diff, 'denominations' => $denoms ? json_encode($denoms) : null, 'note' => $note]);
        $this->audit->log('count', $id, $acc->name, 'count', 'Sổ ' . number_format($sys, 0, ',', '.') . ' ₫, đếm ' . number_format($counted, 0, ',', '.') . ' ₫, lệch ' . number_format($diff, 0, ',', '.') . ' ₫');

        return ['id' => $id, 'system_balance' => $sys, 'counted_amount' => $counted, 'diff_amount' => $diff];
    }

    /** Tạo phiếu điều chỉnh cho khoản lệch quỹ (thu thừa → phiếu thu, thiếu → phiếu chi), chờ duyệt. */
    public function adjustFromCount(int $countId, VoucherService $vouchers): array
    {
        $c = DB::table('cb_counts')->where('id', $countId)->first();
        if (! $c) throw new CatalogException('Không tìm thấy biên bản kiểm kê.', 404);
        if ((int) $c->diff_amount === 0) throw new CatalogException('Biên bản không có chênh lệch.', 409);
        $in = (int) $c->diff_amount > 0;
        $cat = DB::table('cb_categories')->where('code', $in ? 'THU_KHAC' : 'CHI_KHAC')->first();
        $res = $vouchers->save(null, ['direction' => $in ? 'in' : 'out', 'account_id' => $c->account_id, 'category_id' => $cat->id, 'amount' => abs((int) $c->diff_amount), 'voucher_at' => date('Y-m-d H:i:s'),
            'counterparty' => 'Điều chỉnh kiểm kê', 'description' => 'Điều chỉnh chênh lệch kiểm kê #' . $countId . ($c->note ? ': ' . $c->note : '')], 'submit');

        return $res;
    }

    /** Đối soát: các ca đã chốt + biên bản kiểm kê lệch trong khoảng ngày. */
    public function reconcile(string $from, string $to, ?int $accountId): array
    {
        $shifts = DB::table('cb_shifts as s')->join('cb_accounts as a', 'a.id', '=', 's.account_id')->where('s.status', 'closed')->whereBetween('s.closed_at', [$from . ' 00:00:00', $to . ' 23:59:59'])
            ->when($accountId, fn ($q) => $q->where('s.account_id', $accountId))->orderByDesc('s.closed_at')->selectRaw('s.*, a.name as account_name')->get()->map(fn ($r) => $this->present($r))->all();
        $short = array_sum(array_map(fn ($s) => $s['diff_amount'] < 0 ? $s['diff_amount'] : 0, $shifts));
        $over = array_sum(array_map(fn ($s) => $s['diff_amount'] > 0 ? $s['diff_amount'] : 0, $shifts));
        $pending = DB::table('sm_payments')->where('status', 'pending')->whereBetween('paid_at', [$from . ' 00:00:00', $to . ' 23:59:59'])->selectRaw('COUNT(*) n, COALESCE(SUM(amount),0) s')->first();
        $noShift = DB::table('cb_ledger_v as l')->where('l.source', 'payment')->where('l.method', 'cash')->whereBetween('l.entry_date', [$from, $to])
            ->whereNotExists(fn ($q) => $q->selectRaw('1')->from('cb_shifts as s')->whereColumn('s.account_id', 'l.account_id')->whereRaw('l.entry_at BETWEEN s.opened_at AND COALESCE(s.closed_at, NOW())'))
            ->selectRaw('COUNT(*) n, COALESCE(SUM(l.amount),0) s')->first();

        return ['shifts' => $shifts, 'summary' => ['closed' => count($shifts), 'shortage' => $short, 'surplus' => $over, 'pending_payments' => (int) $pending->n, 'pending_amount' => (int) $pending->s,
            'cash_outside_shift' => (int) $noShift->n, 'cash_outside_amount' => (int) $noShift->s]];
    }
}
