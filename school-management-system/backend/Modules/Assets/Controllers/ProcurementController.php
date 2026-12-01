<?php

namespace Modules\Assets\Controllers;

use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Modules\Accountant\Controllers\BaseController;
use Modules\Assets\Services\AssetService as S;

/** Đề xuất mua sắm và thanh lý tài sản - trình BGH qua Trung tâm phê duyệt. */
class ProcurementController extends BaseController
{
    // ======================= ĐỀ XUẤT MUA SẮM =======================
    public function requests(Request $r)
    {
        S::syncApprovals();
        $q = DB::table('sm_as_requests as q')->leftJoin('cat_departments as d', 'd.id', '=', 'q.department_id')
            ->leftJoin('sm_approval_requests as p', 'p.id', '=', 'q.approval_request_id')
            ->select('q.*', 'd.name as department_name', 'p.code as approval_code', 'p.status as approval_status',
                DB::raw('(select count(*) from sm_as_request_lines l where l.request_id = q.id) as line_count'));
        if ($r->filled('status')) {
            $q->where('q.status', $r->query('status'));
        }
        if ($kw = trim((string) $r->query('q'))) {
            $q->where(fn ($w) => $w->where('q.title', 'like', "%$kw%")->orWhere('q.code', 'like', "%$kw%")->orWhere('q.requester_name', 'like', "%$kw%"));
        }
        return $this->ok($q->orderByDesc('q.id')->limit(300)->get());
    }

    public function showRequest(int $id)
    {
        $q = DB::table('sm_as_requests')->where('id', $id)->first();
        if (! $q) {
            return $this->fail('Không tìm thấy đề xuất.', 404);
        }
        $lines = DB::table('sm_as_request_lines as l')->leftJoin('sm_as_categories as c', 'c.id', '=', 'l.category_id')->where('l.request_id', $id)->get(['l.*', 'c.name as category_name']);
        return $this->ok(['request' => $q, 'lines' => $lines]);
    }

    private function reqRules(): array
    {
        return [
            'title' => 'required|string|max:160', 'department_id' => 'nullable|integer|exists:cat_departments,id', 'requester_name' => 'nullable|string|max:80',
            'reason' => 'nullable|string|max:500', 'needed_date' => 'nullable|date',
            'lines' => 'required|array|min:1|max:50', 'lines.*.item_name' => 'required|string|max:160', 'lines.*.category_id' => 'nullable|integer|exists:sm_as_categories,id',
            'lines.*.qty' => 'required|numeric|min:0.01', 'lines.*.unit' => 'nullable|string|max:20', 'lines.*.est_price' => 'required|integer|min:0', 'lines.*.note' => 'nullable|string|max:255',
        ];
    }

    private function saveReqLines(int $id, array $lines): int
    {
        $total = 0;
        foreach ($lines as $l) {
            $total += (int) round($l['qty'] * $l['est_price']);
            DB::table('sm_as_request_lines')->insert([
                'request_id' => $id, 'item_name' => $l['item_name'], 'category_id' => $l['category_id'] ?? null, 'qty' => $l['qty'],
                'unit' => $l['unit'] ?? 'cái', 'est_price' => $l['est_price'], 'note' => $l['note'] ?? null,
            ]);
        }
        return $total;
    }

    public function storeRequest(Request $r)
    {
        $d = $this->validated($r, $this->reqRules());
        $actor = $this->actor($r);
        $id = DB::transaction(function () use ($d, $actor) {
            $id = DB::table('sm_as_requests')->insertGetId([
                'code' => S::nextCode('sm_as_requests', 'DX'), 'title' => $d['title'], 'department_id' => $d['department_id'] ?? null,
                'requester_name' => $d['requester_name'] ?? $actor, 'reason' => $d['reason'] ?? null, 'needed_date' => $d['needed_date'] ?? null,
                'status' => 'draft', 'created_by' => $actor,
            ]);
            $total = $this->saveReqLines($id, $d['lines']);
            DB::table('sm_as_requests')->where('id', $id)->update(['total_amount' => $total]);
            S::log($actor, 'request.create', 'sm_as_requests', $id, $d['title'] . ' - ' . S::money($total));
            return $id;
        });
        return $this->ok(['id' => $id], 'Đã lưu đề xuất nháp', 201);
    }

    public function updateRequest(Request $r, int $id)
    {
        $q = DB::table('sm_as_requests')->where('id', $id)->first();
        if (! $q) {
            return $this->fail('Không tìm thấy đề xuất.', 404);
        }
        if ($q->status !== 'draft') {
            return $this->fail('Chỉ sửa được đề xuất nháp.');
        }
        $d = $this->validated($r, $this->reqRules());
        DB::transaction(function () use ($id, $d) {
            DB::table('sm_as_request_lines')->where('request_id', $id)->delete();
            $total = $this->saveReqLines($id, $d['lines']);
            DB::table('sm_as_requests')->where('id', $id)->update([
                'title' => $d['title'], 'department_id' => $d['department_id'] ?? null, 'requester_name' => $d['requester_name'] ?? null,
                'reason' => $d['reason'] ?? null, 'needed_date' => $d['needed_date'] ?? null, 'total_amount' => $total,
            ]);
        });
        S::log($this->actor($r), 'request.update', 'sm_as_requests', $id, $q->code);
        return $this->ok(null, 'Đã cập nhật đề xuất');
    }

    public function destroyRequest(Request $r, int $id)
    {
        $q = DB::table('sm_as_requests')->where('id', $id)->first();
        if (! $q || ! in_array($q->status, ['draft', 'cancelled'], true)) {
            return $this->fail('Chỉ xóa được đề xuất nháp hoặc đã hủy.');
        }
        DB::table('sm_as_requests')->where('id', $id)->delete();
        S::log($this->actor($r), 'request.delete', 'sm_as_requests', $id, $q->code);
        return $this->ok(null, 'Đã xóa đề xuất');
    }

    /** Trình BGH: tạo hồ sơ trong sm_approval_requests (loại "budget"). */
    public function submitRequest(Request $r, int $id)
    {
        $actor = $this->actor($r);
        return DB::transaction(function () use ($id, $actor) {
            $q = DB::table('sm_as_requests')->where('id', $id)->lockForUpdate()->first();
            if (! $q) {
                return $this->fail('Không tìm thấy đề xuất.', 404);
            }
            if ($q->status !== 'draft') {
                return $this->fail('Đề xuất này đã được trình hoặc đã đóng.');
            }
            $lines = DB::table('sm_as_request_lines')->where('request_id', $id)->get();
            if ($lines->isEmpty()) {
                return $this->fail('Đề xuất chưa có hạng mục nào.');
            }
            $payload = [['label' => 'Mã đề xuất', 'value' => $q->code], ['label' => 'Số hạng mục', 'value' => (string) $lines->count()],
                ['label' => 'Tổng dự toán', 'value' => S::money($q->total_amount)], ['label' => 'Cần trước ngày', 'value' => $q->needed_date ?: 'Không nêu']];
            foreach ($lines->take(8) as $l) {
                $payload[] = ['label' => $l->item_name, 'value' => rtrim(rtrim((string) $l->qty, '0'), '.') . ' ' . $l->unit . ' × ' . S::money($l->est_price)];
            }
            $aid = S::submitApproval('Đề xuất mua sắm: ' . $q->title, (string) ($q->reason ?: $q->title), (int) $q->total_amount, 'sm_as_requests', $id, $actor, $payload);
            DB::table('sm_as_requests')->where('id', $id)->update(['status' => 'submitted', 'approval_request_id' => $aid]);
            S::log($actor, 'request.submit', 'sm_as_requests', $id, $q->code . ' → Trung tâm phê duyệt');
            S::notify('Đề xuất mua sắm chờ duyệt', "{$q->code}: {$q->title} - " . S::money($q->total_amount), 'high');
            return $this->ok(['approval_request_id' => $aid], 'Đã trình Ban Giám hiệu phê duyệt');
        });
    }

    public function cancelRequest(Request $r, int $id)
    {
        $q = DB::table('sm_as_requests')->where('id', $id)->first();
        if (! $q || ! in_array($q->status, ['draft', 'submitted'], true)) {
            return $this->fail('Không thể hủy đề xuất ở trạng thái này.');
        }
        DB::transaction(function () use ($q, $id, $r) {
            DB::table('sm_as_requests')->where('id', $id)->update(['status' => 'cancelled']);
            if ($q->approval_request_id) {
                DB::table('sm_approval_requests')->where('id', $q->approval_request_id)->where('status', 'pending')->update(['status' => 'cancelled', 'updated_at' => now()]);
            }
            S::log($this->actor($r), 'request.cancel', 'sm_as_requests', $id, $q->code);
        });
        return $this->ok(null, 'Đã hủy đề xuất');
    }

    /** Sau khi BGH duyệt và mua xong: ghi số chứng từ chi. */
    public function markPurchased(Request $r, int $id)
    {
        $d = $this->validated($r, ['voucher_no' => 'required|string|max:40']);
        S::syncApprovals();
        $q = DB::table('sm_as_requests')->where('id', $id)->first();
        if (! $q || $q->status !== 'approved') {
            return $this->fail('Chỉ ghi nhận mua sắm cho đề xuất đã được BGH duyệt.');
        }
        DB::table('sm_as_requests')->where('id', $id)->update(['status' => 'purchased', 'voucher_no' => $d['voucher_no']]);
        S::log($this->actor($r), 'request.purchased', 'sm_as_requests', $id, $q->code . ' - chứng từ ' . $d['voucher_no']);
        return $this->ok(null, 'Đã ghi nhận đã mua sắm. Hãy ghi tăng tài sản / nhập kho vật tư tương ứng.');
    }

    // ======================= THANH LÝ =======================
    public function disposals(Request $r)
    {
        S::syncApprovals();
        $q = DB::table('sm_as_disposals as x')->join('sm_as_assets as a', 'a.id', '=', 'x.asset_id')
            ->leftJoin('sm_approval_requests as p', 'p.id', '=', 'x.approval_request_id')
            ->select('x.*', 'a.code as asset_code', 'a.name as asset_name', 'p.code as approval_code', 'p.status as approval_status');
        if ($r->filled('status')) {
            $q->where('x.status', $r->query('status'));
        }
        return $this->ok($q->orderByDesc('x.id')->limit(300)->get());
    }

    public function storeDisposal(Request $r)
    {
        $d = $this->validated($r, [
            'asset_id' => 'required|integer|exists:sm_as_assets,id', 'kind' => 'required|in:liquidate,destroy', 'reason' => 'required|string|max:500',
            'proceeds' => 'nullable|integer|min:0', 'buyer' => 'nullable|string|max:120',
        ]);
        $a = DB::table('sm_as_assets')->where('id', $d['asset_id'])->first();
        if ($a->status === 'liquidated') {
            return $this->fail('Tài sản này đã thanh lý.');
        }
        if (DB::table('sm_as_disposals')->where('asset_id', $a->id)->whereIn('status', ['proposed', 'approved'])->exists()) {
            return $this->fail('Tài sản này đã có hồ sơ thanh lý đang xử lý.');
        }
        if ($a->status === 'repair') {
            return $this->fail('Tài sản đang sửa chữa, hoàn tất sửa chữa trước khi thanh lý.');
        }
        $actor = $this->actor($r);
        $id = DB::transaction(function () use ($d, $a, $actor) {
            $id = DB::table('sm_as_disposals')->insertGetId([
                'code' => S::nextCode('sm_as_disposals', 'TL'), 'asset_id' => $a->id, 'kind' => $d['kind'], 'reason' => $d['reason'],
                'book_value' => S::bookValue($a), 'proceeds' => $d['proceeds'] ?? 0, 'buyer' => $d['buyer'] ?? null, 'status' => 'proposed', 'created_by' => $actor,
            ]);
            $payload = [['label' => 'Tài sản', 'value' => $a->code . ' - ' . $a->name], ['label' => 'Nguyên giá', 'value' => S::money($a->purchase_cost)],
                ['label' => 'Giá trị còn lại', 'value' => S::money(S::bookValue($a))], ['label' => 'Hình thức', 'value' => $d['kind'] === 'destroy' ? 'Tiêu hủy' : 'Thanh lý (bán)'],
                ['label' => 'Dự kiến thu', 'value' => S::money($d['proceeds'] ?? 0)]];
            $aid = S::submitApproval('Thanh lý tài sản: ' . $a->name, $d['reason'], (int) ($d['proceeds'] ?? 0), 'sm_as_disposals', $id, $actor, $payload);
            DB::table('sm_as_disposals')->where('id', $id)->update(['approval_request_id' => $aid]);
            S::log($actor, 'disposal.create', 'sm_as_disposals', $id, $a->code . ' - ' . $d['reason']);
            S::notify('Đề nghị thanh lý tài sản', "{$a->code} - {$a->name} chờ BGH phê duyệt.", 'high');
            return $id;
        });
        return $this->ok(['id' => $id], 'Đã lập hồ sơ thanh lý và trình BGH', 201);
    }

    /** Thực hiện thanh lý sau khi BGH đã duyệt: ghi giảm tài sản. */
    public function executeDisposal(Request $r, int $id)
    {
        $d = $this->validated($r, ['proceeds' => 'required|integer|min:0', 'buyer' => 'nullable|string|max:120', 'voucher_no' => 'nullable|string|max:40']);
        S::syncApprovals();
        $actor = $this->actor($r);
        return DB::transaction(function () use ($id, $d, $actor) {
            $x = DB::table('sm_as_disposals')->where('id', $id)->lockForUpdate()->first();
            if (! $x || $x->status !== 'approved') {
                return $this->fail('Chỉ thực hiện được hồ sơ đã được BGH phê duyệt.');
            }
            $a = DB::table('sm_as_assets')->where('id', $x->asset_id)->lockForUpdate()->first();
            DB::table('sm_as_assets')->where('id', $a->id)->update(['status' => 'liquidated', 'room_id' => null, 'department_id' => null, 'custodian_id' => null, 'custodian_name' => null]);
            S::movement($a->id, 'liquidate', ['from_room_id' => $a->room_id, 'from_dept_id' => $a->department_id, 'from_custodian' => $a->custodian_name,
                'doc_no' => $x->code, 'note' => ($x->kind === 'destroy' ? 'Tiêu hủy' : 'Thanh lý') . ', thu ' . S::money($d['proceeds'])], $actor);
            DB::table('sm_as_disposals')->where('id', $id)->update([
                'status' => 'done', 'proceeds' => $d['proceeds'], 'buyer' => $d['buyer'] ?? $x->buyer, 'voucher_no' => $d['voucher_no'] ?? null,
                'book_value' => S::bookValue($a), 'done_at' => now()->format('Y-m-d H:i:s'),
            ]);
            S::log($actor, 'disposal.execute', 'sm_as_disposals', $id, $a->code . ' đã ghi giảm');
            S::notify('Đã thanh lý tài sản ' . $a->code, $a->name . ' đã được ghi giảm khỏi sổ. Thu ' . S::money($d['proceeds']) . '.');
            return $this->ok(null, 'Đã ghi giảm tài sản khỏi sổ');
        });
    }

    public function cancelDisposal(Request $r, int $id)
    {
        $x = DB::table('sm_as_disposals')->where('id', $id)->first();
        if (! $x || ! in_array($x->status, ['proposed', 'approved'], true)) {
            return $this->fail('Không thể hủy hồ sơ ở trạng thái này.');
        }
        DB::table('sm_as_disposals')->where('id', $id)->update(['status' => 'cancelled']);
        if ($x->approval_request_id) {
            DB::table('sm_approval_requests')->where('id', $x->approval_request_id)->where('status', 'pending')->update(['status' => 'cancelled', 'updated_at' => now()]);
        }
        S::log($this->actor($r), 'disposal.cancel', 'sm_as_disposals', $id, $x->code);
        return $this->ok(null, 'Đã hủy hồ sơ thanh lý');
    }
}
