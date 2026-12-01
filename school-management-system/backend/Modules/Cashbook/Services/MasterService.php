<?php

namespace Modules\Cashbook\Services;

use Illuminate\Support\Facades\DB;
use Modules\Catalog\Exceptions\CatalogException;

/** Danh mục: tài khoản quỹ, hạng mục thu/chi, hạn mức chi. */
class MasterService
{
    public function __construct(private AuditService $audit) {}

    // ───────── Tài khoản quỹ ─────────
    /** Danh sách tài khoản kèm số dư hiện tại (đầu kỳ + tổng thu − tổng chi trong sổ cái). */
    public function accounts(bool $onlyActive = false): array
    {
        $sums = DB::table('cb_ledger_v')->selectRaw("account_id, SUM(CASE WHEN direction = 'in' THEN amount ELSE 0 END) as total_in, SUM(CASE WHEN direction = 'out' THEN amount ELSE 0 END) as total_out, COUNT(*) as entries, MAX(entry_at) as last_at")->groupBy('account_id')->get()->keyBy('account_id');
        $q = DB::table('cb_accounts')->orderBy('sort_order')->orderBy('id');
        if ($onlyActive) $q->where('is_active', 1);

        return $q->get()->map(function ($a) use ($sums) {
            $s = $sums[$a->id] ?? null;
            $in = (int) ($s->total_in ?? 0);
            $out = (int) ($s->total_out ?? 0);

            return ['id' => (int) $a->id, 'code' => $a->code, 'name' => $a->name, 'type' => $a->type, 'bank_name' => $a->bank_name, 'account_no' => $a->account_no,
                'account_holder' => $a->account_holder, 'methods' => array_values(array_filter(explode(',', (string) $a->methods))), 'opening_balance' => (int) $a->opening_balance,
                'opening_date' => $a->opening_date, 'color' => $a->color, 'note' => $a->note, 'sort_order' => (int) $a->sort_order, 'is_active' => (bool) $a->is_active,
                'total_in' => $in, 'total_out' => $out, 'balance' => (int) $a->opening_balance + $in - $out, 'entries' => (int) ($s->entries ?? 0), 'last_at' => $s->last_at ?? null];
        })->all();
    }

    public function balance(int $accountId): int
    {
        $a = DB::table('cb_accounts')->where('id', $accountId)->first();
        if (! $a) throw new CatalogException('Không tìm thấy tài khoản quỹ.', 404);
        $net = (int) DB::table('cb_ledger_v')->where('account_id', $accountId)->selectRaw("COALESCE(SUM(CASE WHEN direction = 'in' THEN amount ELSE -amount END), 0) as n")->value('n');

        return (int) $a->opening_balance + $net;
    }

    public function saveAccount(?int $id, array $d): array
    {
        $methods = implode(',', array_values(array_intersect(array_keys(\Modules\Cashbook\Support\CashMeta::METHODS), $d['methods'] ?? [])));
        $row = ['name' => trim($d['name']), 'type' => $d['type'], 'bank_name' => $d['bank_name'] ?? null, 'account_no' => $d['account_no'] ?? null, 'account_holder' => $d['account_holder'] ?? null,
            'methods' => $methods, 'opening_balance' => (int) ($d['opening_balance'] ?? 0), 'opening_date' => $d['opening_date'], 'color' => $d['color'] ?? null, 'note' => $d['note'] ?? null,
            'sort_order' => (int) ($d['sort_order'] ?? 0), 'is_active' => (int) ($d['is_active'] ?? 1), 'updated_at' => now()];
        if ($id) {
            if (! DB::table('cb_accounts')->where('id', $id)->exists()) throw new CatalogException('Không tìm thấy tài khoản quỹ.', 404);
            DB::table('cb_accounts')->where('id', $id)->update($row);
            $this->audit->log('account', $id, $row['name'], 'update');
        } else {
            $code = strtoupper(trim((string) ($d['code'] ?? '')));
            if ($code === '' || DB::table('cb_accounts')->where('code', $code)->exists()) {
                throw new CatalogException('Mã tài khoản quỹ đã tồn tại hoặc bị trống.', 422, ['code' => ['Mã đã tồn tại hoặc bị trống.']]);
            }
            $id = DB::table('cb_accounts')->insertGetId($row + ['code' => $code, 'created_at' => now()]);
            $this->audit->log('account', $id, $row['name'], 'create');
        }

        return collect($this->accounts())->firstWhere('id', $id);
    }

    public function toggleAccount(int $id): array
    {
        $a = DB::table('cb_accounts')->where('id', $id)->first();
        if (! $a) throw new CatalogException('Không tìm thấy tài khoản quỹ.', 404);
        if ($a->is_active && DB::table('cb_shifts')->where('account_id', $id)->where('status', 'open')->exists()) {
            throw new CatalogException('Quỹ đang có ca thu chưa chốt, hãy chốt ca trước khi tắt.', 409);
        }
        DB::table('cb_accounts')->where('id', $id)->update(['is_active' => $a->is_active ? 0 : 1, 'updated_at' => now()]);
        $this->audit->log('account', $id, $a->name, $a->is_active ? 'lock' : 'unlock');

        return collect($this->accounts())->firstWhere('id', $id);
    }

    // ───────── Hạng mục ─────────
    public function categories(): array
    {
        $used = DB::table('cb_vouchers')->selectRaw('category_id, COUNT(*) c')->groupBy('category_id')->pluck('c', 'category_id');

        return DB::table('cb_categories')->orderBy('direction', 'desc')->orderBy('sort_order')->orderBy('id')->get()->map(fn ($c) => [
            'id' => (int) $c->id, 'code' => $c->code, 'name' => $c->name, 'direction' => $c->direction, 'color' => $c->color, 'is_system' => (bool) $c->is_system,
            'is_active' => (bool) $c->is_active, 'sort_order' => (int) $c->sort_order, 'vouchers' => (int) ($used[$c->id] ?? 0),
        ])->all();
    }

    public function saveCategory(?int $id, array $d): array
    {
        $row = ['name' => trim($d['name']), 'color' => $d['color'] ?? null, 'sort_order' => (int) ($d['sort_order'] ?? 0), 'is_active' => (int) ($d['is_active'] ?? 1)];
        if ($id) {
            $c = DB::table('cb_categories')->where('id', $id)->first();
            if (! $c) throw new CatalogException('Không tìm thấy hạng mục.', 404);
            if ($c->is_system && ! $row['is_active']) throw new CatalogException('Hạng mục hệ thống không tắt được.', 409);
            DB::table('cb_categories')->where('id', $id)->update($row);
            $this->audit->log('category', $id, $row['name'], 'update');
        } else {
            $code = strtoupper(preg_replace('/[^A-Za-z0-9]+/', '_', \Illuminate\Support\Str::ascii($d['code'] ?? $d['name'])));
            $code = substr(trim($code, '_'), 0, 30) ?: 'MUC';
            if (DB::table('cb_categories')->where('code', $code)->exists()) $code = substr($code, 0, 24) . '_' . strtoupper(\Illuminate\Support\Str::random(4));
            $id = DB::table('cb_categories')->insertGetId($row + ['code' => $code, 'direction' => $d['direction'], 'is_system' => 0, 'created_at' => now()]);
            $this->audit->log('category', $id, $row['name'], 'create');
        }

        return collect($this->categories())->firstWhere('id', $id);
    }

    public function deleteCategory(int $id): void
    {
        $c = DB::table('cb_categories')->where('id', $id)->first();
        if (! $c) throw new CatalogException('Không tìm thấy hạng mục.', 404);
        if ($c->is_system) throw new CatalogException('Hạng mục hệ thống không xóa được.', 409);
        if (DB::table('cb_vouchers')->where('category_id', $id)->exists()) throw new CatalogException('Hạng mục đã có phiếu, chỉ có thể tắt.', 409);
        DB::table('cb_categories')->where('id', $id)->delete();
        $this->audit->log('category', $id, $c->name, 'remove');
    }

    // ───────── Hạn mức chi ─────────
    /** Hạn mức và số đã chi trong tháng cho từng hạng mục chi. */
    public function budgets(string $month): array
    {
        $spent = DB::table('cb_ledger_v')->where('direction', 'out')->where('source', 'voucher')->whereRaw("DATE_FORMAT(entry_date, '%Y-%m') = ?", [$month])
            ->selectRaw('category_code, SUM(amount) s')->groupBy('category_code')->pluck('s', 'category_code');
        $limits = DB::table('cb_budgets')->where('month', $month)->pluck('limit_amount', 'category_id');

        return DB::table('cb_categories')->where('direction', 'out')->where('is_active', 1)->orderBy('sort_order')->get()->map(function ($c) use ($spent, $limits) {
            $lim = (int) ($limits[$c->id] ?? 0);
            $sp = (int) ($spent[$c->code] ?? 0);

            return ['category_id' => (int) $c->id, 'code' => $c->code, 'name' => $c->name, 'color' => $c->color, 'limit' => $lim, 'spent' => $sp, 'percent' => $lim ? round($sp / $lim * 100, 1) : null];
        })->all();
    }

    public function saveBudgets(string $month, array $items): void
    {
        foreach ($items as $it) {
            $limit = (int) ($it['limit'] ?? 0);
            if ($limit <= 0) { DB::table('cb_budgets')->where('category_id', $it['category_id'])->where('month', $month)->delete(); continue; }
            DB::table('cb_budgets')->updateOrInsert(['category_id' => (int) $it['category_id'], 'month' => $month], ['limit_amount' => $limit, 'updated_at' => now()]);
        }
        $this->audit->log('budget', null, "Hạn mức chi $month", 'update', count($items) . ' hạng mục');
    }
}
