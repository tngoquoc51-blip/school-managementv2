<?php

namespace Modules\Assets\Controllers;

use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Modules\Accountant\Controllers\BaseController;
use Modules\Assets\Services\AssetService as S;

/** Danh mục vật tư tiêu hao & phiếu nhập - xuất - điều chỉnh kho. */
class SupplyController extends BaseController
{
    // ======================= VẬT TƯ =======================
    public function index(Request $r)
    {
        $q = DB::table('sm_as_supplies as s')->leftJoin('sm_as_categories as c', 'c.id', '=', 's.category_id')
            ->select('s.*', 'c.name as category_name', 'c.color as category_color');
        if ($kw = trim((string) $r->query('q'))) {
            $q->where(fn ($w) => $w->where('s.name', 'like', "%$kw%")->orWhere('s.code', 'like', "%$kw%"));
        }
        if ($r->filled('category_id')) {
            $q->where('s.category_id', $r->query('category_id'));
        }
        if ($r->query('stock') === 'low') {
            $q->whereColumn('s.stock_qty', '<=', 's.min_stock')->where('s.min_stock', '>', 0);
        } elseif ($r->query('stock') === 'out') {
            $q->where('s.stock_qty', '<=', 0);
        }
        $rows = $q->orderBy('s.name')->get()->map(function ($s) {
            $s->stock_value = (int) round($s->stock_qty * $s->avg_cost);
            $s->level = $s->stock_qty <= 0 ? 'out' : (($s->min_stock > 0 && $s->stock_qty <= $s->min_stock) ? 'low' : 'ok');
            return $s;
        });
        return $this->ok(['items' => $rows, 'total_value' => (int) $rows->sum('stock_value'),
            'low' => $rows->where('level', 'low')->count(), 'out' => $rows->where('level', 'out')->count()]);
    }

    private function rules(?int $id = null): array
    {
        return [
            'code' => 'required|string|max:20|regex:/^[A-Za-z0-9_\-]+$/|unique:sm_as_supplies,code' . ($id ? ",$id" : ''),
            'name' => 'required|string|max:150', 'category_id' => 'nullable|integer|exists:sm_as_categories,id',
            'unit' => 'required|string|max:20', 'min_stock' => 'required|numeric|min:0', 'location' => 'nullable|string|max:80',
            'note' => 'nullable|string|max:255', 'is_active' => 'nullable|boolean',
        ];
    }

    public function store(Request $r)
    {
        $d = $this->validated($r, $this->rules());
        $d['code'] = strtoupper($d['code']);
        $id = DB::table('sm_as_supplies')->insertGetId($d);
        S::log($this->actor($r), 'supply.create', 'sm_as_supplies', $id, $d['name']);
        return $this->ok(['id' => $id], 'Đã thêm vật tư', 201);
    }

    public function update(Request $r, int $id)
    {
        if (! DB::table('sm_as_supplies')->where('id', $id)->exists()) {
            return $this->fail('Không tìm thấy vật tư.', 404);
        }
        $d = $this->validated($r, $this->rules($id));
        $d['code'] = strtoupper($d['code']);
        DB::table('sm_as_supplies')->where('id', $id)->update($d);
        S::log($this->actor($r), 'supply.update', 'sm_as_supplies', $id, $d['name']);
        return $this->ok(null, 'Đã cập nhật vật tư');
    }

    public function destroy(Request $r, int $id)
    {
        if (DB::table('sm_as_stock_lines')->where('supply_id', $id)->exists()) {
            return $this->fail('Vật tư đã có phiếu kho, không thể xóa. Hãy tắt hoạt động thay vì xóa.');
        }
        DB::table('sm_as_supplies')->where('id', $id)->delete();
        S::log($this->actor($r), 'supply.delete', 'sm_as_supplies', $id);
        return $this->ok(null, 'Đã xóa vật tư');
    }

    /** Thẻ kho: mọi dòng nhập - xuất đã ghi sổ của một vật tư. */
    public function card(int $id)
    {
        $sp = DB::table('sm_as_supplies')->where('id', $id)->first();
        if (! $sp) {
            return $this->fail('Không tìm thấy vật tư.', 404);
        }
        $rows = DB::table('sm_as_stock_lines as l')->join('sm_as_stock_docs as d', 'd.id', '=', 'l.doc_id')
            ->where('l.supply_id', $id)->where('d.status', 'posted')->orderByDesc('d.posted_at')->orderByDesc('l.id')->limit(100)
            ->get(['d.doc_no', 'd.kind', 'd.doc_date', 'd.reason', 'd.receiver_name', 'l.qty', 'l.unit_price', 'l.amount', 'l.qty_before']);
        return $this->ok(['supply' => $sp, 'rows' => $rows]);
    }

    // ======================= PHIẾU KHO =======================
    public function docs(Request $r)
    {
        $q = DB::table('sm_as_stock_docs as d')->leftJoin('sm_as_suppliers as s', 's.id', '=', 'd.supplier_id')
            ->leftJoin('cat_departments as dp', 'dp.id', '=', 'd.department_id')->leftJoin('cat_rooms as r', 'r.id', '=', 'd.room_id')
            ->select('d.*', 's.name as supplier_name', 'dp.name as department_name', 'r.name as room_name',
                DB::raw('(select count(*) from sm_as_stock_lines l where l.doc_id = d.id) as line_count'));
        foreach (['kind', 'status'] as $f) {
            if ($r->filled($f)) {
                $q->where("d.$f", $r->query($f));
            }
        }
        if ($kw = trim((string) $r->query('q'))) {
            $q->where(fn ($w) => $w->where('d.doc_no', 'like', "%$kw%")->orWhere('d.receiver_name', 'like', "%$kw%")->orWhere('d.reason', 'like', "%$kw%"));
        }
        if ($r->filled('from')) {
            $q->where('d.doc_date', '>=', $r->query('from'));
        }
        if ($r->filled('to')) {
            $q->where('d.doc_date', '<=', $r->query('to'));
        }
        return $this->ok($q->orderByDesc('d.doc_date')->orderByDesc('d.id')->limit(300)->get());
    }

    public function showDoc(int $id)
    {
        $d = DB::table('sm_as_stock_docs')->where('id', $id)->first();
        if (! $d) {
            return $this->fail('Không tìm thấy phiếu kho.', 404);
        }
        $lines = DB::table('sm_as_stock_lines as l')->join('sm_as_supplies as s', 's.id', '=', 'l.supply_id')
            ->where('l.doc_id', $id)->get(['l.*', 's.code', 's.name', 's.unit', 's.stock_qty as current_qty']);
        return $this->ok(['doc' => $d, 'lines' => $lines]);
    }

    private function docRules(): array
    {
        return [
            'kind' => 'required|in:in,out,adjust', 'doc_date' => 'required|date', 'supplier_id' => 'nullable|integer|exists:sm_as_suppliers,id',
            'department_id' => 'nullable|integer|exists:cat_departments,id', 'room_id' => 'nullable|integer|exists:cat_rooms,id',
            'receiver_name' => 'nullable|string|max:80', 'reason' => 'nullable|string|max:255', 'voucher_no' => 'nullable|string|max:40',
            'lines' => 'required|array|min:1|max:100', 'lines.*.supply_id' => 'required|integer|exists:sm_as_supplies,id',
            'lines.*.qty' => 'required|numeric|min:0', 'lines.*.unit_price' => 'nullable|numeric|min:0',
        ];
    }

    private function saveLines(int $docId, array $d): int
    {
        $total = 0;
        $seen = [];
        foreach ($d['lines'] as $ln) {
            if (isset($seen[$ln['supply_id']])) {
                $this->stop('Một vật tư chỉ được xuất hiện một lần trong phiếu.');
            }
            $seen[$ln['supply_id']] = 1;
            if ($d['kind'] !== 'adjust' && (float) $ln['qty'] <= 0) {
                $this->stop('Số lượng phải lớn hơn 0.');
            }
            $price = (float) ($ln['unit_price'] ?? 0);
            $amount = (int) round($ln['qty'] * $price);
            $total += $amount;
            DB::table('sm_as_stock_lines')->insert(['doc_id' => $docId, 'supply_id' => $ln['supply_id'], 'qty' => $ln['qty'], 'unit_price' => $price, 'amount' => $amount]);
        }
        return $total;
    }

    public function storeDoc(Request $r)
    {
        $d = $this->validated($r, $this->docRules());
        if ($d['kind'] === 'out' && empty($d['department_id']) && empty($d['room_id']) && empty($d['receiver_name'])) {
            return $this->fail('Phiếu xuất cần có nơi nhận: tổ bộ môn, phòng hoặc người nhận.');
        }
        $actor = $this->actor($r);
        $id = DB::transaction(function () use ($d, $actor) {
            $prefix = ['in' => 'PN', 'out' => 'PX', 'adjust' => 'DC'][$d['kind']];
            $id = DB::table('sm_as_stock_docs')->insertGetId([
                'doc_no' => S::nextCode('sm_as_stock_docs', $prefix), 'kind' => $d['kind'], 'doc_date' => $d['doc_date'],
                'supplier_id' => $d['kind'] === 'in' ? ($d['supplier_id'] ?? null) : null, 'department_id' => $d['department_id'] ?? null,
                'room_id' => $d['room_id'] ?? null, 'receiver_name' => $d['receiver_name'] ?? null, 'reason' => $d['reason'] ?? null,
                'voucher_no' => $d['voucher_no'] ?? null, 'status' => 'draft', 'created_by' => $actor,
            ]);
            $total = $this->saveLines($id, $d);
            DB::table('sm_as_stock_docs')->where('id', $id)->update(['total_amount' => $total]);
            S::log($actor, 'stockdoc.create', 'sm_as_stock_docs', $id, $prefix . ' ' . S::money($total));
            return $id;
        });
        return $this->ok(['id' => $id], 'Đã lưu phiếu nháp', 201);
    }

    public function updateDoc(Request $r, int $id)
    {
        $doc = DB::table('sm_as_stock_docs')->where('id', $id)->first();
        if (! $doc) {
            return $this->fail('Không tìm thấy phiếu kho.', 404);
        }
        if ($doc->status !== 'draft') {
            return $this->fail('Chỉ sửa được phiếu nháp.');
        }
        $d = $this->validated($r, $this->docRules());
        DB::transaction(function () use ($id, $d, $doc) {
            DB::table('sm_as_stock_lines')->where('doc_id', $id)->delete();
            $total = $this->saveLines($id, $d);
            DB::table('sm_as_stock_docs')->where('id', $id)->update([
                'kind' => $doc->kind, 'doc_date' => $d['doc_date'], 'supplier_id' => $doc->kind === 'in' ? ($d['supplier_id'] ?? null) : null,
                'department_id' => $d['department_id'] ?? null, 'room_id' => $d['room_id'] ?? null,
                'receiver_name' => $d['receiver_name'] ?? null, 'reason' => $d['reason'] ?? null,
                'voucher_no' => $d['voucher_no'] ?? null, 'total_amount' => $total,
            ]);
        });
        S::log($this->actor($r), 'stockdoc.update', 'sm_as_stock_docs', $id, $doc->doc_no);
        return $this->ok(null, 'Đã cập nhật phiếu nháp');
    }

    public function destroyDoc(Request $r, int $id)
    {
        $doc = DB::table('sm_as_stock_docs')->where('id', $id)->first();
        if (! $doc) {
            return $this->fail('Không tìm thấy phiếu kho.', 404);
        }
        if ($doc->status !== 'draft') {
            return $this->fail('Phiếu đã ghi sổ, chỉ có thể hủy (đảo sổ) chứ không xóa.');
        }
        DB::table('sm_as_stock_docs')->where('id', $id)->delete();
        S::log($this->actor($r), 'stockdoc.delete', 'sm_as_stock_docs', $id, $doc->doc_no);
        return $this->ok(null, 'Đã xóa phiếu nháp');
    }

    /** Ghi sổ: cập nhật tồn kho, giá bình quân gia quyền. */
    public function post(Request $r, int $id)
    {
        $actor = $this->actor($r);
        return DB::transaction(function () use ($id, $actor) {
            $doc = DB::table('sm_as_stock_docs')->where('id', $id)->lockForUpdate()->first();
            if (! $doc) {
                return $this->fail('Không tìm thấy phiếu kho.', 404);
            }
            if ($doc->status !== 'draft') {
                return $this->fail('Phiếu này đã được xử lý.');
            }
            $lines = DB::table('sm_as_stock_lines')->where('doc_id', $id)->get();
            $low = [];
            foreach ($lines as $l) {
                $sp = DB::table('sm_as_supplies')->where('id', $l->supply_id)->lockForUpdate()->first();
                $before = (float) $sp->stock_qty;
                $avg = (float) $sp->avg_cost;
                if ($doc->kind === 'in') {
                    $after = $before + (float) $l->qty;
                    $avg = $after > 0 ? (($before * $avg) + ($l->qty * $l->unit_price)) / $after : $l->unit_price;
                } elseif ($doc->kind === 'out') {
                    if ($l->qty > $before) {
                        $this->stop("Không đủ tồn kho \"{$sp->name}\": cần {$l->qty}, còn $before {$sp->unit}.");
                    }
                    $after = $before - (float) $l->qty;
                    DB::table('sm_as_stock_lines')->where('id', $l->id)->update(['unit_price' => $avg, 'amount' => (int) round($l->qty * $avg)]);
                } else {
                    $after = (float) $l->qty;   // điều chỉnh: qty = số lượng kiểm đếm thực tế
                }
                DB::table('sm_as_supplies')->where('id', $sp->id)->update(['stock_qty' => $after, 'avg_cost' => round($avg, 2)]);
                DB::table('sm_as_stock_lines')->where('id', $l->id)->update(['qty_before' => $before]);
                if ($doc->kind !== 'in' && $sp->min_stock > 0 && $after <= $sp->min_stock) {
                    $low[] = "{$sp->name} (còn $after {$sp->unit})";
                }
            }
            $total = (int) DB::table('sm_as_stock_lines')->where('doc_id', $id)->sum('amount');
            DB::table('sm_as_stock_docs')->where('id', $id)->update([
                'status' => 'posted', 'posted_by' => $actor, 'posted_at' => now()->format('Y-m-d H:i:s'), 'total_amount' => $total,
            ]);
            S::log($actor, 'stockdoc.post', 'sm_as_stock_docs', $id, $doc->doc_no . ' ' . S::money($total));
            if ($low) {
                S::notify('Vật tư sắp hết', 'Cần bổ sung: ' . implode('; ', $low), 'high');
            }
            return $this->ok(null, 'Đã ghi sổ phiếu ' . $doc->doc_no);
        });
    }

    /** Hủy phiếu đã ghi sổ bằng cách đảo ngược tồn kho. */
    public function cancel(Request $r, int $id)
    {
        $d = $this->validated($r, ['reason' => 'required|string|max:255']);
        $actor = $this->actor($r);
        return DB::transaction(function () use ($id, $d, $actor) {
            $doc = DB::table('sm_as_stock_docs')->where('id', $id)->lockForUpdate()->first();
            if (! $doc) {
                return $this->fail('Không tìm thấy phiếu kho.', 404);
            }
            if ($doc->status === 'cancelled') {
                return $this->fail('Phiếu đã hủy trước đó.');
            }
            if ($doc->status === 'posted') {
                foreach (DB::table('sm_as_stock_lines')->where('doc_id', $id)->get() as $l) {
                    $sp = DB::table('sm_as_supplies')->where('id', $l->supply_id)->lockForUpdate()->first();
                    if ($doc->kind === 'in') {
                        $after = (float) $sp->stock_qty - (float) $l->qty;
                        if ($after < 0) {
                            $this->stop("Không thể hủy: \"{$sp->name}\" đã xuất bớt, tồn hiện tại không đủ để đảo phiếu nhập.");
                        }
                    } elseif ($doc->kind === 'out') {
                        $after = (float) $sp->stock_qty + (float) $l->qty;
                    } else {
                        $after = (float) ($l->qty_before ?? $sp->stock_qty);
                    }
                    DB::table('sm_as_supplies')->where('id', $sp->id)->update(['stock_qty' => $after]);
                }
            }
            DB::table('sm_as_stock_docs')->where('id', $id)->update(['status' => 'cancelled', 'reason' => mb_substr(trim(($doc->reason ?? '') . ' [Hủy: ' . $d['reason'] . ']'), 0, 255)]);
            S::log($actor, 'stockdoc.cancel', 'sm_as_stock_docs', $id, $doc->doc_no . ' - ' . $d['reason']);
            return $this->ok(null, 'Đã hủy phiếu ' . $doc->doc_no);
        });
    }
}
