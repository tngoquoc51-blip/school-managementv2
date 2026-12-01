<?php

namespace Modules\Assets\Controllers;

use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Modules\Accountant\Controllers\BaseController;
use Modules\Assets\Services\AssetService as S;

/** Khấu hao đường thẳng theo tháng: xem trước → chạy → hoàn tác kỳ gần nhất. */
class DepreciationController extends BaseController
{
    private function period(Request $r): string
    {
        $p = (string) $r->input('period', $r->query('period', now()->format('Y-m')));
        if (! preg_match('/^\d{4}-(0[1-9]|1[0-2])$/', $p)) {
            $this->stop('Kỳ khấu hao không hợp lệ (định dạng YYYY-MM).');
        }
        return $p;
    }

    /** Danh sách tài sản đủ điều kiện trích kỳ $period. */
    private function eligible(string $period)
    {
        $end = date('Y-m-t', strtotime($period . '-01'));
        return DB::table('sm_as_assets as a')->join('sm_as_categories as c', 'c.id', '=', 'a.category_id')
            ->whereIn('c.kind', ['fixed', 'tool'])->whereNotIn('a.status', ['liquidated', 'lost'])
            ->where('a.purchase_cost', '>', 0)->where('a.useful_life_months', '>', 0)
            ->whereNotNull('a.depreciation_start')->where('a.depreciation_start', '<=', $end)
            ->select('a.*', 'c.name as category_name')->orderBy('a.code')->get();
    }

    public function index(Request $r)
    {
        $period = $this->period($r);
        $posted = DB::table('sm_as_depreciation')->where('period', $period)->get()->keyBy('asset_id');
        $rows = $this->eligible($period)->map(function ($a) use ($posted) {
            $remaining = max(0, (int) $a->purchase_cost - (int) $a->salvage_value - (int) $a->accumulated_depr);
            $p = $posted->get($a->id);
            return [
                'asset_id' => $a->id, 'code' => $a->code, 'name' => $a->name, 'category_name' => $a->category_name,
                'purchase_cost' => (int) $a->purchase_cost, 'monthly' => S::monthlyDepreciation($a),
                'amount' => $p ? (int) $p->amount : min(S::monthlyDepreciation($a), $remaining),
                'accumulated' => $p ? (int) $p->accumulated : (int) $a->accumulated_depr, 'book_value' => $p ? (int) $p->book_value : S::bookValue($a),
                'state' => $p ? 'posted' : ($remaining <= 0 ? 'done' : 'pending'),
            ];
        })->values();
        return $this->ok([
            'period' => $period, 'items' => $rows,
            'total_posted' => (int) $rows->where('state', 'posted')->sum('amount'),
            'total_pending' => (int) $rows->where('state', 'pending')->sum('amount'),
            'pending_count' => $rows->where('state', 'pending')->count(),
        ]);
    }

    public function periods()
    {
        $rows = DB::table('sm_as_depreciation')->select('period', DB::raw('COUNT(*) as asset_count'), DB::raw('SUM(amount) as total'), DB::raw('MAX(created_at) as posted_at'))
            ->groupBy('period')->orderByDesc('period')->limit(36)->get();
        return $this->ok($rows);
    }

    public function run(Request $r)
    {
        $period = $this->period($r);
        if ($period > now()->format('Y-m')) {
            return $this->fail('Không thể trích khấu hao cho tháng chưa đến.');
        }
        $actor = $this->actor($r);
        return DB::transaction(function () use ($period, $actor) {
            $count = 0;
            $total = 0;
            foreach ($this->eligible($period) as $a) {
                if (DB::table('sm_as_depreciation')->where('asset_id', $a->id)->where('period', $period)->exists()) {
                    continue;
                }
                $fresh = DB::table('sm_as_assets')->where('id', $a->id)->lockForUpdate()->first();
                $remaining = (int) $fresh->purchase_cost - (int) $fresh->salvage_value - (int) $fresh->accumulated_depr;
                if ($remaining <= 0) {
                    continue;
                }
                $amount = min(S::monthlyDepreciation($fresh), $remaining);
                $acc = (int) $fresh->accumulated_depr + $amount;
                DB::table('sm_as_depreciation')->insert([
                    'asset_id' => $a->id, 'period' => $period, 'amount' => $amount, 'accumulated' => $acc,
                    'book_value' => (int) $fresh->purchase_cost - $acc, 'created_at' => now()->format('Y-m-d H:i:s'),
                ]);
                DB::table('sm_as_assets')->where('id', $a->id)->update(['accumulated_depr' => $acc]);
                $count++;
                $total += $amount;
            }
            if ($count === 0) {
                return $this->fail('Không có tài sản nào cần trích khấu hao trong kỳ ' . $period . ' (đã trích hoặc đã khấu hao hết).');
            }
            S::log($actor, 'depreciation.run', null, null, "Kỳ $period: $count tài sản, " . S::money($total));
            return $this->ok(['count' => $count, 'total' => $total], "Đã trích khấu hao kỳ $period cho $count tài sản");
        });
    }

    /** Chỉ hoàn tác được kỳ mới nhất để sổ không bị lệch. */
    public function undo(Request $r)
    {
        $period = $this->period($r);
        $latest = DB::table('sm_as_depreciation')->max('period');
        if ($latest !== $period) {
            return $this->fail($latest ? "Chỉ hoàn tác được kỳ gần nhất ($latest)." : 'Chưa có kỳ khấu hao nào.');
        }
        $actor = $this->actor($r);
        DB::transaction(function () use ($period, $actor) {
            foreach (DB::table('sm_as_depreciation')->where('period', $period)->get() as $row) {
                DB::table('sm_as_assets')->where('id', $row->asset_id)->decrement('accumulated_depr', (int) $row->amount);
            }
            DB::table('sm_as_depreciation')->where('period', $period)->delete();
            S::log($actor, 'depreciation.undo', null, null, "Hoàn tác kỳ $period");
        });
        return $this->ok(null, "Đã hoàn tác khấu hao kỳ $period");
    }
}
