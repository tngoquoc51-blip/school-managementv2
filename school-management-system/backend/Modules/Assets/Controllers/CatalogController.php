<?php

namespace Modules\Assets\Controllers;

use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Modules\Accountant\Controllers\BaseController;
use Modules\Assets\Services\AssetService as S;

/** Danh mục loại tài sản, nhà cung cấp và dữ liệu tra cứu (phòng, tổ, giáo viên). */
class CatalogController extends BaseController
{
    public function meta()
    {
        return $this->ok([
            'categories' => DB::table('sm_as_categories')->where('is_active', 1)->orderBy('kind')->orderBy('name')->get(),
            'suppliers' => DB::table('sm_as_suppliers')->where('is_active', 1)->orderBy('name')->get(['id', 'code', 'name']),
            'rooms' => DB::table('cat_rooms')->where('is_active', 1)->orderBy('sort_order')->orderBy('code')->get(['id', 'code', 'name', 'building', 'room_type']),
            'departments' => DB::table('cat_departments')->where('is_active', 1)->orderBy('sort_order')->get(['id', 'code', 'name']),
            'teachers' => DB::table('sm_teachers')->where('status', 'active')->orderBy('full_name')->get(['id', 'code', 'full_name']),
            'statuses' => S::STATUS,
        ]);
    }

    // ---------- Loại tài sản ----------
    public function categories()
    {
        $rows = DB::table('sm_as_categories as c')
            ->leftJoin('sm_as_assets as a', 'a.category_id', '=', 'c.id')
            ->groupBy('c.id', 'c.code', 'c.name', 'c.kind', 'c.useful_life_months', 'c.color', 'c.is_active', 'c.created_at')
            ->orderBy('c.kind')->orderBy('c.name')
            ->get(['c.*', DB::raw('COUNT(a.id) as asset_count')]);
        return $this->ok($rows);
    }

    private function catRules(?int $id = null): array
    {
        return [
            'code' => 'required|string|max:20|regex:/^[A-Za-z0-9_\-]+$/|unique:sm_as_categories,code' . ($id ? ",$id" : ''),
            'name' => 'required|string|max:120',
            'kind' => 'required|in:fixed,tool,supply',
            'useful_life_months' => 'required|integer|min:0|max:600',
            'color' => ['nullable', 'regex:/^#[0-9a-fA-F]{6}$/'],
            'is_active' => 'nullable|boolean',
        ];
    }

    public function storeCategory(Request $r)
    {
        $d = $this->validated($r, $this->catRules());
        $d['code'] = strtoupper($d['code']);
        $id = DB::table('sm_as_categories')->insertGetId($d + ['color' => $d['color'] ?? '#0369a1']);
        S::log($this->actor($r), 'category.create', 'sm_as_categories', $id, $d['name']);
        return $this->ok(['id' => $id], 'Đã thêm loại tài sản', 201);
    }

    public function updateCategory(Request $r, int $id)
    {
        if (! DB::table('sm_as_categories')->where('id', $id)->exists()) {
            return $this->fail('Không tìm thấy loại tài sản.', 404);
        }
        $d = $this->validated($r, $this->catRules($id));
        $d['code'] = strtoupper($d['code']);
        DB::table('sm_as_categories')->where('id', $id)->update($d);
        S::log($this->actor($r), 'category.update', 'sm_as_categories', $id, $d['name']);
        return $this->ok(null, 'Đã cập nhật loại tài sản');
    }

    public function destroyCategory(Request $r, int $id)
    {
        $used = DB::table('sm_as_assets')->where('category_id', $id)->count() + DB::table('sm_as_supplies')->where('category_id', $id)->count();
        if ($used > 0) {
            return $this->fail("Loại này đang được dùng bởi $used mục, không thể xóa. Hãy tắt hoạt động thay vì xóa.");
        }
        DB::table('sm_as_categories')->where('id', $id)->delete();
        S::log($this->actor($r), 'category.delete', 'sm_as_categories', $id);
        return $this->ok(null, 'Đã xóa loại tài sản');
    }

    // ---------- Nhà cung cấp ----------
    public function suppliers(Request $r)
    {
        $q = DB::table('sm_as_suppliers as s')->orderBy('s.name');
        if ($kw = trim((string) $r->query('q'))) {
            $q->where(fn ($w) => $w->where('s.name', 'like', "%$kw%")->orWhere('s.code', 'like', "%$kw%")->orWhere('s.phone', 'like', "%$kw%"));
        }
        $rows = $q->get()->map(function ($s) {
            $s->asset_count = DB::table('sm_as_assets')->where('supplier_id', $s->id)->count();
            $s->total_spent = (int) DB::table('sm_as_assets')->where('supplier_id', $s->id)->sum('purchase_cost')
                + (int) DB::table('sm_as_stock_docs')->where('supplier_id', $s->id)->where('kind', 'in')->where('status', 'posted')->sum('total_amount');
            return $s;
        });
        return $this->ok($rows);
    }

    private function supRules(?int $id = null): array
    {
        return [
            'code' => 'required|string|max:20|regex:/^[A-Za-z0-9_\-]+$/|unique:sm_as_suppliers,code' . ($id ? ",$id" : ''),
            'name' => 'required|string|max:150', 'tax_code' => 'nullable|string|max:20', 'contact' => 'nullable|string|max:80',
            'phone' => 'nullable|string|max:20', 'email' => 'nullable|email|max:120', 'address' => 'nullable|string|max:255',
            'note' => 'nullable|string|max:255', 'is_active' => 'nullable|boolean',
        ];
    }

    public function storeSupplier(Request $r)
    {
        $d = $this->validated($r, $this->supRules());
        $d['code'] = strtoupper($d['code']);
        $id = DB::table('sm_as_suppliers')->insertGetId($d);
        S::log($this->actor($r), 'supplier.create', 'sm_as_suppliers', $id, $d['name']);
        return $this->ok(['id' => $id], 'Đã thêm nhà cung cấp', 201);
    }

    public function updateSupplier(Request $r, int $id)
    {
        if (! DB::table('sm_as_suppliers')->where('id', $id)->exists()) {
            return $this->fail('Không tìm thấy nhà cung cấp.', 404);
        }
        $d = $this->validated($r, $this->supRules($id));
        $d['code'] = strtoupper($d['code']);
        DB::table('sm_as_suppliers')->where('id', $id)->update($d);
        S::log($this->actor($r), 'supplier.update', 'sm_as_suppliers', $id, $d['name']);
        return $this->ok(null, 'Đã cập nhật nhà cung cấp');
    }

    public function destroySupplier(Request $r, int $id)
    {
        if (DB::table('sm_as_assets')->where('supplier_id', $id)->exists() || DB::table('sm_as_stock_docs')->where('supplier_id', $id)->exists()) {
            return $this->fail('Nhà cung cấp đã có giao dịch, không thể xóa. Hãy tắt hoạt động thay vì xóa.');
        }
        DB::table('sm_as_suppliers')->where('id', $id)->delete();
        S::log($this->actor($r), 'supplier.delete', 'sm_as_suppliers', $id);
        return $this->ok(null, 'Đã xóa nhà cung cấp');
    }
}
