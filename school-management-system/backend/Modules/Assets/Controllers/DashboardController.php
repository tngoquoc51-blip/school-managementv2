<?php

namespace Modules\Assets\Controllers;

use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Modules\Accountant\Controllers\BaseController;
use Modules\Assets\Services\AssetService as S;

/** Tổng quan, cảnh báo thông minh, nhật ký và xuất báo cáo CSV. */
class DashboardController extends BaseController
{
    public function overview()
    {
        S::syncApprovals();
        $live = DB::table('sm_as_assets')->whereNotIn('status', ['liquidated']);
        $cost = (int) (clone $live)->sum('purchase_cost');
        $depr = (int) (clone $live)->sum('accumulated_depr');
        $byStatus = DB::table('sm_as_assets')->select('status', DB::raw('COUNT(*) n'))->groupBy('status')->pluck('n', 'status');
        $byCategory = DB::table('sm_as_assets as a')->join('sm_as_categories as c', 'c.id', '=', 'a.category_id')
            ->where('a.status', '!=', 'liquidated')->groupBy('c.id', 'c.name', 'c.color')
            ->orderByDesc(DB::raw('SUM(a.purchase_cost)'))
            ->get(['c.name', 'c.color', DB::raw('COUNT(*) as n'), DB::raw('SUM(a.purchase_cost) as cost'), DB::raw('SUM(a.purchase_cost - a.accumulated_depr) as book')]);
        $byRoom = DB::table('sm_as_assets as a')->join('cat_rooms as r', 'r.id', '=', 'a.room_id')->where('a.status', '!=', 'liquidated')
            ->groupBy('r.id', 'r.name')->orderByDesc(DB::raw('COUNT(*)'))->limit(8)
            ->get(['r.name', DB::raw('COUNT(*) as n'), DB::raw('SUM(a.purchase_cost) as cost')]);
        $monthly = DB::table('sm_as_maintenance')->where('status', 'done')->where('completed_at', '>=', now()->subMonths(5)->startOfMonth())
            ->select(DB::raw("DATE_FORMAT(completed_at,'%Y-%m') as period"), DB::raw('SUM(cost) as cost'), DB::raw('COUNT(*) as n'))
            ->groupBy('period')->orderBy('period')->get();
        $supplyValue = (int) round((float) DB::table('sm_as_supplies')->where('is_active', 1)->sum(DB::raw('stock_qty * avg_cost')));
        return $this->ok([
            'totals' => [
                'asset_count' => (clone $live)->count(), 'original_cost' => $cost, 'accumulated_depr' => $depr, 'book_value' => max(0, $cost - $depr),
                'supply_count' => DB::table('sm_as_supplies')->where('is_active', 1)->count(), 'supply_value' => $supplyValue,
                'open_maintenance' => DB::table('sm_as_maintenance')->whereIn('status', ['open', 'in_progress'])->count(),
                'pending_requests' => DB::table('sm_as_requests')->where('status', 'submitted')->count(),
                'approved_requests' => DB::table('sm_as_requests')->where('status', 'approved')->count(),
                'pending_disposals' => DB::table('sm_as_disposals')->whereIn('status', ['proposed', 'approved'])->count(),
                'open_stocktakes' => DB::table('sm_as_stocktakes')->where('status', 'open')->count(),
                'last_depr_period' => DB::table('sm_as_depreciation')->max('period'),
            ],
            'by_status' => $byStatus, 'by_category' => $byCategory, 'by_room' => $byRoom, 'maintenance_monthly' => $monthly,
            'recent_movements' => DB::table('sm_as_movements as m')->join('sm_as_assets as a', 'a.id', '=', 'm.asset_id')
                ->orderByDesc('m.id')->limit(8)->get(['m.kind', 'm.moved_at', 'm.to_custodian', 'm.note', 'a.code', 'a.name']),
            'alerts' => $this->buildAlerts(),
        ]);
    }

    public function alerts()
    {
        S::syncApprovals();
        return $this->ok($this->buildAlerts());
    }

    /** Cảnh báo tính trực tiếp từ dữ liệu: mức độ high / medium / info, kèm tab để chuyển tới xử lý. */
    private function buildAlerts(): array
    {
        $out = [];
        $today = now()->toDateString();
        $n = fn ($q) => $q->count();

        $low = DB::table('sm_as_supplies')->where('is_active', 1)->where('min_stock', '>', 0)->whereColumn('stock_qty', '<=', 'min_stock')->get(['name', 'stock_qty', 'unit']);
        if ($low->count()) {
            $out[] = ['level' => 'high', 'tab' => 'supplies', 'title' => $low->count() . ' vật tư dưới mức tồn tối thiểu',
                'detail' => $low->take(3)->map(fn ($s) => "{$s->name} (còn " . (float) $s->stock_qty . " {$s->unit})")->implode('; ')];
        }
        $overdue = DB::table('sm_as_maintenance')->whereIn('status', ['open', 'in_progress'])->where('scheduled_date', '<', $today)->count();
        if ($overdue) {
            $out[] = ['level' => 'high', 'tab' => 'maintenance', 'title' => "$overdue phiếu bảo trì / sửa chữa quá hạn", 'detail' => 'Cần xử lý hoặc dời lịch.'];
        }
        $due = DB::table('sm_as_maintenance')->where('status', 'done')->whereNotNull('next_due_date')->whereBetween('next_due_date', [$today, now()->addDays(14)->toDateString()])->count();
        if ($due) {
            $out[] = ['level' => 'medium', 'tab' => 'maintenance', 'title' => "$due tài sản đến hạn bảo trì định kỳ trong 14 ngày", 'detail' => 'Tạo phiếu bảo trì trước khi đến hạn.'];
        }
        $war = DB::table('sm_as_assets')->whereNotIn('status', ['liquidated', 'lost'])->whereBetween('warranty_until', [$today, now()->addDays(30)->toDateString()])->count();
        if ($war) {
            $out[] = ['level' => 'medium', 'tab' => 'assets', 'title' => "$war tài sản sắp hết bảo hành (30 ngày)", 'detail' => 'Kiểm tra tình trạng để yêu cầu bảo hành kịp thời.'];
        }
        $longRepair = DB::table('sm_as_maintenance')->where('status', 'in_progress')->where('started_at', '<', now()->subDays(14))->count();
        if ($longRepair) {
            $out[] = ['level' => 'medium', 'tab' => 'maintenance', 'title' => "$longRepair tài sản sửa chữa quá 14 ngày", 'detail' => 'Liên hệ đơn vị sửa chữa.'];
        }
        $unassigned = DB::table('sm_as_assets')->where('status', 'in_use')->whereNull('room_id')->whereNull('department_id')->count();
        if ($unassigned) {
            $out[] = ['level' => 'info', 'tab' => 'assets', 'title' => "$unassigned tài sản đang dùng nhưng chưa có phòng / tổ", 'detail' => 'Cập nhật nơi đặt để kiểm kê chính xác.'];
        }
        $broken = DB::table('sm_as_assets')->where('status', 'broken')->count();
        if ($broken) {
            $out[] = ['level' => 'medium', 'tab' => 'maintenance', 'title' => "$broken tài sản đang hỏng chưa xử lý", 'detail' => 'Lập phiếu sửa chữa hoặc đề nghị thanh lý.'];
        }
        $appr = DB::table('sm_as_requests')->where('status', 'approved')->count();
        if ($appr) {
            $out[] = ['level' => 'info', 'tab' => 'requests', 'title' => "$appr đề xuất mua sắm đã được duyệt", 'detail' => 'Tiến hành mua và ghi nhận chứng từ.'];
        }
        $apprD = DB::table('sm_as_disposals')->where('status', 'approved')->count();
        if ($apprD) {
            $out[] = ['level' => 'info', 'tab' => 'disposals', 'title' => "$apprD hồ sơ thanh lý đã được duyệt", 'detail' => 'Thực hiện ghi giảm tài sản.'];
        }
        $fully = DB::table('sm_as_assets')->whereIn('status', ['in_use', 'in_stock'])->where('purchase_cost', '>', 0)->whereColumn('accumulated_depr', '>=', DB::raw('purchase_cost - salvage_value'))->count();
        if ($fully) {
            $out[] = ['level' => 'info', 'tab' => 'depreciation', 'title' => "$fully tài sản đã khấu hao hết nhưng còn sử dụng", 'detail' => 'Theo dõi để lập kế hoạch thay thế.'];
        }
        $cur = now()->format('Y-m');
        $last = DB::table('sm_as_depreciation')->max('period');
        if (DB::table('sm_as_assets')->whereNotNull('depreciation_start')->exists() && $last !== null && $last < date('Y-m', strtotime('-1 month'))) {
            $out[] = ['level' => 'medium', 'tab' => 'depreciation', 'title' => 'Chưa trích khấu hao từ kỳ ' . $last, 'detail' => "Kỳ hiện tại là $cur."];
        }
        $order = ['high' => 0, 'medium' => 1, 'info' => 2];
        usort($out, fn ($a, $b) => $order[$a['level']] <=> $order[$b['level']]);
        return $out;
    }

    public function logs(Request $r)
    {
        $q = DB::table('sm_as_logs')->orderByDesc('id');
        if ($kw = trim((string) $r->query('q'))) {
            $q->where(fn ($w) => $w->where('action', 'like', "%$kw%")->orWhere('detail', 'like', "%$kw%")->orWhere('actor', 'like', "%$kw%"));
        }
        if ($r->filled('ref_table')) {
            $q->where('ref_table', $r->query('ref_table'));
        }
        $per = min(100, max(10, (int) $r->query('per_page', 30)));
        $page = max(1, (int) $r->query('page', 1));
        return $this->ok(['items' => (clone $q)->forPage($page, $per)->get(), 'total' => (clone $q)->count(), 'page' => $page, 'per_page' => $per]);
    }

    /** Xuất CSV (UTF-8 có BOM để Excel đọc đúng tiếng Việt). */
    public function export(Request $r, string $type)
    {
        $rows = [];
        $name = "tai-san-$type-" . now()->format('Ymd');
        if ($type === 'assets') {
            $head = ['Mã', 'Tên tài sản', 'Loại', 'Hãng', 'Model', 'Serial', 'Ngày mua', 'Nguyên giá', 'Khấu hao lũy kế', 'Giá trị còn lại', 'Trạng thái', 'Phòng', 'Tổ bộ môn', 'Người quản lý', 'Hết bảo hành', 'Nhà cung cấp'];
            $q = DB::table('sm_as_assets as a')->join('sm_as_categories as c', 'c.id', '=', 'a.category_id')->leftJoin('cat_rooms as r', 'r.id', '=', 'a.room_id')
                ->leftJoin('cat_departments as d', 'd.id', '=', 'a.department_id')->leftJoin('sm_as_suppliers as s', 's.id', '=', 'a.supplier_id')->orderBy('a.code');
            foreach (['category_id', 'status', 'room_id', 'department_id'] as $f) {
                if ($r->filled($f)) {
                    $q->where("a.$f", $r->query($f));
                }
            }
            foreach ($q->get(['a.*', 'c.name as cat', 'r.name as room', 'd.name as dept', 's.name as sup']) as $a) {
                $rows[] = [$a->code, $a->name, $a->cat, $a->brand, $a->model, $a->serial_no, $a->purchase_date, $a->purchase_cost, $a->accumulated_depr, S::bookValue($a),
                    S::STATUS[$a->status] ?? $a->status, $a->room, $a->dept, $a->custodian_name, $a->warranty_until, $a->sup];
            }
        } elseif ($type === 'supplies') {
            $head = ['Mã', 'Tên vật tư', 'Loại', 'Đơn vị', 'Tồn kho', 'Tồn tối thiểu', 'Đơn giá bình quân', 'Giá trị tồn', 'Vị trí kho'];
            foreach (DB::table('sm_as_supplies as s')->leftJoin('sm_as_categories as c', 'c.id', '=', 's.category_id')->orderBy('s.name')->get(['s.*', 'c.name as cat']) as $s) {
                $rows[] = [$s->code, $s->name, $s->cat, $s->unit, (float) $s->stock_qty, (float) $s->min_stock, (float) $s->avg_cost, round($s->stock_qty * $s->avg_cost), $s->location];
            }
        } elseif ($type === 'depreciation') {
            $p = (string) $r->query('period', now()->format('Y-m'));
            $name .= "-$p";
            $head = ['Kỳ', 'Mã', 'Tên tài sản', 'Nguyên giá', 'Khấu hao kỳ', 'Lũy kế', 'Giá trị còn lại'];
            foreach (DB::table('sm_as_depreciation as d')->join('sm_as_assets as a', 'a.id', '=', 'd.asset_id')->where('d.period', $p)->orderBy('a.code')->get(['d.*', 'a.code', 'a.name', 'a.purchase_cost']) as $d) {
                $rows[] = [$d->period, $d->code, $d->name, $d->purchase_cost, $d->amount, $d->accumulated, $d->book_value];
            }
        } elseif ($type === 'maintenance') {
            $head = ['Mã phiếu', 'Tài sản', 'Loại', 'Nội dung', 'Trạng thái', 'Ngày hẹn', 'Hoàn tất', 'Chi phí', 'Đơn vị sửa'];
            foreach (DB::table('sm_as_maintenance as m')->join('sm_as_assets as a', 'a.id', '=', 'm.asset_id')->orderByDesc('m.id')->get(['m.*', 'a.code as ac', 'a.name as an']) as $m) {
                $rows[] = [$m->code, $m->ac . ' - ' . $m->an, $m->kind, $m->title, $m->status, $m->scheduled_date, $m->completed_at, $m->cost, $m->vendor];
            }
        } else {
            return $this->fail('Loại báo cáo không hợp lệ.', 404);
        }
        S::log($this->actor($r), 'export.' . $type, null, null, count($rows) . ' dòng');
        return response()->streamDownload(function () use ($head, $rows) {
            $f = fopen('php://output', 'w');
            fwrite($f, "\xEF\xBB\xBF");
            fputcsv($f, $head);
            foreach ($rows as $row) {
                fputcsv($f, $row);
            }
            fclose($f);
        }, "$name.csv", ['Content-Type' => 'text/csv; charset=UTF-8']);
    }
}
