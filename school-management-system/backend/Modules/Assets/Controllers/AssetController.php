<?php

namespace Modules\Assets\Controllers;

use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Modules\Accountant\Controllers\BaseController;
use Modules\Assets\Services\AssetService as S;

/** Sổ tài sản cố định & công cụ dụng cụ: hồ sơ, cấp phát, điều chuyển, thu hồi. */
class AssetController extends BaseController
{
    private function base()
    {
        return DB::table('sm_as_assets as a')
            ->join('sm_as_categories as c', 'c.id', '=', 'a.category_id')
            ->leftJoin('cat_rooms as r', 'r.id', '=', 'a.room_id')
            ->leftJoin('cat_departments as d', 'd.id', '=', 'a.department_id')
            ->leftJoin('sm_as_suppliers as s', 's.id', '=', 'a.supplier_id')
            ->select('a.*', 'c.name as category_name', 'c.color as category_color', 'c.kind as category_kind',
                'r.name as room_name', 'r.building as room_building', 'd.name as department_name', 's.name as supplier_name');
    }

    private function decorate(object $a): object
    {
        $a->book_value = S::bookValue($a);
        $a->monthly_depr = S::monthlyDepreciation($a);
        $a->status_label = S::STATUS[$a->status] ?? $a->status;
        return $a;
    }

    public function index(Request $r)
    {
        $q = $this->base();
        if ($kw = trim((string) $r->query('q'))) {
            $q->where(fn ($w) => $w->where('a.name', 'like', "%$kw%")->orWhere('a.code', 'like', "%$kw%")
                ->orWhere('a.serial_no', 'like', "%$kw%")->orWhere('a.custodian_name', 'like', "%$kw%"));
        }
        foreach (['category_id', 'status', 'room_id', 'department_id', 'supplier_id'] as $f) {
            if ($r->filled($f)) {
                $q->where("a.$f", $r->query($f));
            }
        }
        if ($r->filled('kind')) {
            $q->where('c.kind', $r->query('kind'));
        }
        if ($r->boolean('unassigned')) {
            $q->whereNull('a.room_id')->whereNull('a.department_id')->whereNotIn('a.status', ['liquidated', 'lost']);
        }
        if ($r->boolean('warranty_soon')) {
            $q->whereBetween('a.warranty_until', [now()->toDateString(), now()->addDays(30)->toDateString()]);
        }
        $total = (clone $q)->count();
        $sum = (clone $q)->reorder()->select(DB::raw('COALESCE(SUM(a.purchase_cost),0) as cost, COALESCE(SUM(a.accumulated_depr),0) as depr'))->first();
        $per = min(100, max(5, (int) $r->query('per_page', 20)));
        $page = max(1, (int) $r->query('page', 1));
        $sort = in_array($r->query('sort'), ['code', 'name', 'purchase_cost', 'purchase_date', 'status', 'created_at'], true) ? $r->query('sort') : 'created_at';
        $dir = $r->query('dir') === 'asc' ? 'asc' : 'desc';
        $items = $q->orderBy("a.$sort", $dir)->orderByDesc('a.id')->forPage($page, $per)->get()->map(fn ($a) => $this->decorate($a));
        return $this->ok(['items' => $items, 'total' => $total, 'page' => $page, 'per_page' => $per,
            'sum_cost' => (int) $sum->cost, 'sum_book' => (int) ($sum->cost - $sum->depr)]);
    }

    public function show(int $id)
    {
        $a = $this->base()->where('a.id', $id)->first();
        if (! $a) {
            return $this->fail('Không tìm thấy tài sản.', 404);
        }
        $moves = DB::table('sm_as_movements as m')
            ->leftJoin('cat_rooms as fr', 'fr.id', '=', 'm.from_room_id')->leftJoin('cat_rooms as tr', 'tr.id', '=', 'm.to_room_id')
            ->where('m.asset_id', $id)->orderByDesc('m.id')
            ->get(['m.*', 'fr.name as from_room', 'tr.name as to_room']);
        return $this->ok([
            'asset' => $this->decorate($a),
            'movements' => $moves,
            'maintenance' => DB::table('sm_as_maintenance')->where('asset_id', $id)->orderByDesc('id')->get(),
            'depreciation' => DB::table('sm_as_depreciation')->where('asset_id', $id)->orderByDesc('period')->limit(36)->get(),
            'disposals' => DB::table('sm_as_disposals')->where('asset_id', $id)->orderByDesc('id')->get(),
            'logs' => DB::table('sm_as_logs')->where('ref_table', 'sm_as_assets')->where('ref_id', $id)->orderByDesc('id')->limit(30)->get(),
        ]);
    }

    private function rules(): array
    {
        return [
            'name' => 'required|string|max:160', 'category_id' => 'required|integer|exists:sm_as_categories,id',
            'brand' => 'nullable|string|max:60', 'model' => 'nullable|string|max:60', 'serial_no' => 'nullable|string|max:60',
            'origin' => 'nullable|string|max:40', 'supplier_id' => 'nullable|integer|exists:sm_as_suppliers,id',
            'purchase_date' => 'nullable|date', 'purchase_cost' => 'required|integer|min:0|max:99999999999',
            'useful_life_months' => 'nullable|integer|min:0|max:600', 'salvage_value' => 'nullable|integer|min:0',
            'depreciation_start' => 'nullable|date', 'warranty_until' => 'nullable|date',
            'condition_state' => 'nullable|in:new,good,fair,poor', 'funding_source' => 'nullable|in:budget,fee,donation,other',
            'voucher_no' => 'nullable|string|max:40', 'note' => 'nullable|string|max:500',
            'room_id' => 'nullable|integer|exists:cat_rooms,id', 'department_id' => 'nullable|integer|exists:cat_departments,id',
            'custodian_id' => 'nullable|integer|exists:sm_teachers,id', 'custodian_name' => 'nullable|string|max:80',
        ];
    }

    private function normalize(array $d, ?object $old = null): array
    {
        $cat = DB::table('sm_as_categories')->find($d['category_id']);
        $d['useful_life_months'] = $d['useful_life_months'] ?? ($old->useful_life_months ?? $cat->useful_life_months);
        $d['salvage_value'] = $d['salvage_value'] ?? 0;
        if (($d['salvage_value'] ?? 0) > $d['purchase_cost']) {
            $this->stop('Giá trị thanh lý ước tính không được lớn hơn nguyên giá.');
        }
        if (empty($d['depreciation_start']) && ! empty($d['purchase_date'])) {
            $d['depreciation_start'] = date('Y-m-01', strtotime($d['purchase_date'] . ' +1 month'));
        }
        if (! empty($d['custodian_id'])) {
            $d['custodian_name'] = DB::table('sm_teachers')->where('id', $d['custodian_id'])->value('full_name');
        }
        return $d;
    }

    public function store(Request $r)
    {
        $d = $this->normalize($this->validated($r, $this->rules()));
        $actor = $this->actor($r);
        $id = DB::transaction(function () use ($d, $actor) {
            $assigned = ! empty($d['room_id']) || ! empty($d['department_id']) || ! empty($d['custodian_name']);
            $d['code'] = S::nextCode('sm_as_assets', 'TS');
            $d['status'] = $assigned ? 'in_use' : 'in_stock';
            $d['condition_state'] = $d['condition_state'] ?? 'new';
            $d['funding_source'] = $d['funding_source'] ?? 'budget';
            $d['created_by'] = $actor;
            $id = DB::table('sm_as_assets')->insertGetId($d);
            S::movement($id, 'purchase', ['to_room_id' => $d['room_id'] ?? null, 'to_dept_id' => $d['department_id'] ?? null,
                'to_custodian' => $d['custodian_name'] ?? null, 'doc_no' => $d['voucher_no'] ?? null, 'note' => 'Ghi tăng tài sản'], $actor);
            S::log($actor, 'asset.create', 'sm_as_assets', $id, $d['code'] . ' - ' . $d['name'] . ' - ' . S::money($d['purchase_cost']));
            return $id;
        });
        return $this->ok(['id' => $id], 'Đã ghi tăng tài sản', 201);
    }

    public function update(Request $r, int $id)
    {
        $old = DB::table('sm_as_assets')->where('id', $id)->first();
        if (! $old) {
            return $this->fail('Không tìm thấy tài sản.', 404);
        }
        if ($old->status === 'liquidated') {
            return $this->fail('Tài sản đã thanh lý, không thể chỉnh sửa.');
        }
        $d = $this->normalize($this->validated($r, $this->rules()), $old);
        // Vị trí / người quản lý chỉ đổi qua nghiệp vụ cấp phát - điều chuyển để có lịch sử.
        unset($d['room_id'], $d['department_id'], $d['custodian_id'], $d['custodian_name']);
        if ($old->accumulated_depr > 0 && (int) $d['purchase_cost'] !== (int) $old->purchase_cost) {
            return $this->fail('Tài sản đã trích khấu hao, không được sửa nguyên giá.');
        }
        DB::table('sm_as_assets')->where('id', $id)->update($d);
        S::log($this->actor($r), 'asset.update', 'sm_as_assets', $id, $old->code . ' - ' . $d['name']);
        return $this->ok(null, 'Đã cập nhật hồ sơ tài sản');
    }

    public function destroy(Request $r, int $id)
    {
        $a = DB::table('sm_as_assets')->where('id', $id)->first();
        if (! $a) {
            return $this->fail('Không tìm thấy tài sản.', 404);
        }
        $blocked = DB::table('sm_as_depreciation')->where('asset_id', $id)->exists()
            || DB::table('sm_as_maintenance')->where('asset_id', $id)->exists()
            || DB::table('sm_as_movements')->where('asset_id', $id)->where('kind', '!=', 'purchase')->exists();
        if ($blocked) {
            return $this->fail('Tài sản đã phát sinh khấu hao / bảo trì / điều chuyển. Hãy làm thủ tục thanh lý thay vì xóa.');
        }
        DB::table('sm_as_assets')->where('id', $id)->delete();
        S::log($this->actor($r), 'asset.delete', 'sm_as_assets', $id, $a->code . ' - ' . $a->name);
        return $this->ok(null, 'Đã xóa tài sản');
    }

    /** Cấp phát lần đầu hoặc điều chuyển (tự nhận biết). */
    public function assign(Request $r, int $id)
    {
        $d = $this->validated($r, [
            'room_id' => 'nullable|integer|exists:cat_rooms,id', 'department_id' => 'nullable|integer|exists:cat_departments,id',
            'custodian_id' => 'nullable|integer|exists:sm_teachers,id', 'custodian_name' => 'nullable|string|max:80',
            'doc_no' => 'nullable|string|max:30', 'note' => 'nullable|string|max:255',
        ]);
        if (empty($d['room_id']) && empty($d['department_id']) && empty($d['custodian_id']) && empty($d['custodian_name'])) {
            return $this->fail('Hãy chọn ít nhất một nơi nhận: phòng, tổ bộ môn hoặc người quản lý.');
        }
        $actor = $this->actor($r);
        return DB::transaction(function () use ($id, $d, $actor) {
            $a = DB::table('sm_as_assets')->where('id', $id)->lockForUpdate()->first();
            if (! $a) {
                return $this->fail('Không tìm thấy tài sản.', 404);
            }
            if (in_array($a->status, ['liquidated', 'lost'], true)) {
                return $this->fail('Tài sản ' . mb_strtolower(S::STATUS[$a->status]) . ', không thể cấp phát.');
            }
            if ($a->status === 'repair') {
                return $this->fail('Tài sản đang sửa chữa, hãy hoàn tất sửa chữa trước khi điều chuyển.');
            }
            $name = ! empty($d['custodian_id']) ? DB::table('sm_teachers')->where('id', $d['custodian_id'])->value('full_name') : ($d['custodian_name'] ?? null);
            $had = $a->room_id || $a->department_id || $a->custodian_name;
            DB::table('sm_as_assets')->where('id', $id)->update([
                'room_id' => $d['room_id'] ?? null, 'department_id' => $d['department_id'] ?? null,
                'custodian_id' => $d['custodian_id'] ?? null, 'custodian_name' => $name,
                'status' => $a->status === 'broken' ? 'broken' : 'in_use',
            ]);
            S::movement($id, $had ? 'transfer' : 'assign', [
                'from_room_id' => $a->room_id, 'to_room_id' => $d['room_id'] ?? null, 'from_dept_id' => $a->department_id,
                'to_dept_id' => $d['department_id'] ?? null, 'from_custodian' => $a->custodian_name, 'to_custodian' => $name,
                'doc_no' => $d['doc_no'] ?? null, 'note' => $d['note'] ?? null,
            ], $actor);
            S::log($actor, $had ? 'asset.transfer' : 'asset.assign', 'sm_as_assets', $id, $a->code . ' → ' . ($name ?: 'đơn vị nhận'));
            return $this->ok(null, $had ? 'Đã điều chuyển tài sản' : 'Đã cấp phát tài sản');
        });
    }

    public function giveBack(Request $r, int $id)
    {
        $d = $this->validated($r, ['note' => 'nullable|string|max:255', 'doc_no' => 'nullable|string|max:30']);
        $actor = $this->actor($r);
        return DB::transaction(function () use ($id, $d, $actor) {
            $a = DB::table('sm_as_assets')->where('id', $id)->lockForUpdate()->first();
            if (! $a) {
                return $this->fail('Không tìm thấy tài sản.', 404);
            }
            if (in_array($a->status, ['liquidated', 'lost', 'repair'], true)) {
                return $this->fail('Không thể thu hồi tài sản ở trạng thái "' . S::STATUS[$a->status] . '".');
            }
            DB::table('sm_as_assets')->where('id', $id)->update([
                'room_id' => null, 'department_id' => null, 'custodian_id' => null, 'custodian_name' => null,
                'status' => $a->status === 'broken' ? 'broken' : 'in_stock',
            ]);
            S::movement($id, 'return', ['from_room_id' => $a->room_id, 'from_dept_id' => $a->department_id,
                'from_custodian' => $a->custodian_name, 'doc_no' => $d['doc_no'] ?? null, 'note' => $d['note'] ?? 'Thu hồi về kho'], $actor);
            S::log($actor, 'asset.return', 'sm_as_assets', $id, $a->code . ' về kho');
            return $this->ok(null, 'Đã thu hồi tài sản về kho');
        });
    }

    /** Báo hỏng / báo mất / đánh dấu dùng lại. */
    public function setStatus(Request $r, int $id)
    {
        $d = $this->validated($r, [
            'status' => 'required|in:in_use,in_stock,broken,lost', 'note' => 'nullable|string|max:255',
            'condition_state' => 'nullable|in:new,good,fair,poor',
        ]);
        $a = DB::table('sm_as_assets')->where('id', $id)->first();
        if (! $a) {
            return $this->fail('Không tìm thấy tài sản.', 404);
        }
        if ($a->status === 'liquidated') {
            return $this->fail('Tài sản đã thanh lý.');
        }
        if ($a->status === 'repair') {
            return $this->fail('Tài sản đang sửa chữa. Hãy cập nhật trong mục Bảo trì & sửa chữa.');
        }
        DB::table('sm_as_assets')->where('id', $id)->update(array_filter([
            'status' => $d['status'], 'condition_state' => $d['condition_state'] ?? null,
        ]));
        S::movement($id, 'status', ['note' => ($d['note'] ?? '') ?: S::STATUS[$a->status] . ' → ' . S::STATUS[$d['status']]], $this->actor($r));
        S::log($this->actor($r), 'asset.status', 'sm_as_assets', $id, $a->code . ': ' . S::STATUS[$d['status']]);
        if (in_array($d['status'], ['broken', 'lost'], true)) {
            S::notify('Tài sản ' . S::STATUS[$d['status']] . ': ' . $a->code, $a->name . ' được ghi nhận ' . mb_strtolower(S::STATUS[$d['status']]) . '. ' . ($d['note'] ?? ''), 'high');
        }
        return $this->ok(null, 'Đã cập nhật trạng thái');
    }
}
