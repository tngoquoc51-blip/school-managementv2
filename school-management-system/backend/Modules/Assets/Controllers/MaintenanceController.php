<?php

namespace Modules\Assets\Controllers;

use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Modules\Accountant\Controllers\BaseController;
use Modules\Assets\Services\AssetService as S;

/** Bảo trì định kỳ, kiểm định và sửa chữa tài sản. */
class MaintenanceController extends BaseController
{
    public function index(Request $r)
    {
        $q = DB::table('sm_as_maintenance as m')->join('sm_as_assets as a', 'a.id', '=', 'm.asset_id')
            ->leftJoin('cat_rooms as rm', 'rm.id', '=', 'a.room_id')
            ->select('m.*', 'a.code as asset_code', 'a.name as asset_name', 'rm.name as room_name');
        foreach (['status', 'kind', 'asset_id', 'priority'] as $f) {
            if ($r->filled($f)) {
                $q->where("m.$f", $r->query($f));
            }
        }
        if ($kw = trim((string) $r->query('q'))) {
            $q->where(fn ($w) => $w->where('m.title', 'like', "%$kw%")->orWhere('a.name', 'like', "%$kw%")->orWhere('a.code', 'like', "%$kw%")->orWhere('m.code', 'like', "%$kw%"));
        }
        $today = now()->toDateString();
        $rows = $q->orderByRaw("FIELD(m.status,'in_progress','open','done','cancelled')")->orderBy('m.scheduled_date')->orderByDesc('m.id')->limit(400)->get()
            ->map(function ($m) use ($today) {
                $m->overdue = in_array($m->status, ['open', 'in_progress'], true) && $m->scheduled_date && $m->scheduled_date < $today;
                return $m;
            });
        $stats = [
            'open' => DB::table('sm_as_maintenance')->where('status', 'open')->count(),
            'in_progress' => DB::table('sm_as_maintenance')->where('status', 'in_progress')->count(),
            'overdue' => $rows->where('overdue', true)->count(),
            'cost_month' => (int) DB::table('sm_as_maintenance')->where('status', 'done')->where('completed_at', '>=', now()->startOfMonth())->sum('cost'),
        ];
        return $this->ok(['items' => $rows, 'stats' => $stats]);
    }

    private function rules(): array
    {
        return [
            'asset_id' => 'required|integer|exists:sm_as_assets,id', 'kind' => 'required|in:repair,maintenance,inspection',
            'title' => 'required|string|max:160', 'description' => 'nullable|string|max:2000', 'priority' => 'nullable|in:low,normal,high,urgent',
            'reported_by' => 'nullable|string|max:80', 'vendor' => 'nullable|string|max:120', 'scheduled_date' => 'nullable|date',
            'next_due_date' => 'nullable|date',
        ];
    }

    public function store(Request $r)
    {
        $d = $this->validated($r, $this->rules());
        $a = DB::table('sm_as_assets')->where('id', $d['asset_id'])->first();
        if (in_array($a->status, ['liquidated', 'lost'], true)) {
            return $this->fail('Tài sản ' . mb_strtolower(S::STATUS[$a->status]) . ', không thể tạo phiếu bảo trì.');
        }
        $actor = $this->actor($r);
        $id = DB::transaction(function () use ($d, $actor, $a) {
            $d['code'] = S::nextCode('sm_as_maintenance', 'BT');
            $d['priority'] = $d['priority'] ?? 'normal';
            $d['status'] = 'open';
            $d['reported_by'] = $d['reported_by'] ?? $actor;
            $d['created_by'] = $actor;
            $id = DB::table('sm_as_maintenance')->insertGetId($d);
            S::log($actor, 'maintenance.create', 'sm_as_maintenance', $id, $d['code'] . ' - ' . $a->code . ' - ' . $d['title']);
            return $id;
        });
        if (($d['priority'] ?? '') === 'urgent') {
            S::notify('Yêu cầu sửa chữa khẩn', "{$a->code} - {$a->name}: {$d['title']}", 'high');
        }
        return $this->ok(['id' => $id], 'Đã tạo phiếu bảo trì', 201);
    }

    public function update(Request $r, int $id)
    {
        $m = DB::table('sm_as_maintenance')->where('id', $id)->first();
        if (! $m) {
            return $this->fail('Không tìm thấy phiếu.', 404);
        }
        if (in_array($m->status, ['done', 'cancelled'], true)) {
            return $this->fail('Phiếu đã đóng, không thể sửa.');
        }
        $d = $this->validated($r, $this->rules());
        unset($d['asset_id']);
        DB::table('sm_as_maintenance')->where('id', $id)->update($d);
        S::log($this->actor($r), 'maintenance.update', 'sm_as_maintenance', $id, $m->code);
        return $this->ok(null, 'Đã cập nhật phiếu');
    }

    /** Bắt đầu thực hiện: tài sản chuyển sang "Đang sửa chữa" (với sửa chữa). */
    public function start(Request $r, int $id)
    {
        $actor = $this->actor($r);
        return DB::transaction(function () use ($id, $actor) {
            $m = DB::table('sm_as_maintenance')->where('id', $id)->lockForUpdate()->first();
            if (! $m) {
                return $this->fail('Không tìm thấy phiếu.', 404);
            }
            if ($m->status !== 'open') {
                return $this->fail('Chỉ bắt đầu được phiếu đang ở trạng thái "Mới tạo".');
            }
            $a = DB::table('sm_as_assets')->where('id', $m->asset_id)->first();
            DB::table('sm_as_maintenance')->where('id', $id)->update(['status' => 'in_progress', 'started_at' => now()->format('Y-m-d H:i:s')]);
            if ($m->kind === 'repair' && ! in_array($a->status, ['liquidated', 'lost'], true)) {
                DB::table('sm_as_assets')->where('id', $a->id)->update(['status' => 'repair']);
                S::movement($a->id, 'repair', ['from_room_id' => $a->room_id, 'note' => 'Đưa đi sửa: ' . $m->title, 'doc_no' => $m->code], $actor);
            }
            S::log($actor, 'maintenance.start', 'sm_as_maintenance', $id, $m->code);
            return $this->ok(null, 'Đã bắt đầu thực hiện');
        });
    }

    /** Hoàn tất: ghi chi phí, trả tài sản về trạng thái dùng được, đặt lịch bảo trì kế tiếp. */
    public function complete(Request $r, int $id)
    {
        $d = $this->validated($r, [
            'cost' => 'required|integer|min:0|max:99999999999', 'result_note' => 'nullable|string|max:255', 'vendor' => 'nullable|string|max:120',
            'asset_result' => 'required|in:in_use,in_stock,broken', 'next_due_date' => 'nullable|date|after:today',
        ]);
        $actor = $this->actor($r);
        return DB::transaction(function () use ($id, $d, $actor) {
            $m = DB::table('sm_as_maintenance')->where('id', $id)->lockForUpdate()->first();
            if (! $m) {
                return $this->fail('Không tìm thấy phiếu.', 404);
            }
            if (! in_array($m->status, ['open', 'in_progress'], true)) {
                return $this->fail('Phiếu đã đóng.');
            }
            DB::table('sm_as_maintenance')->where('id', $id)->update([
                'status' => 'done', 'completed_at' => now()->format('Y-m-d H:i:s'), 'cost' => $d['cost'],
                'result_note' => $d['result_note'] ?? null, 'vendor' => $d['vendor'] ?? $m->vendor, 'next_due_date' => $d['next_due_date'] ?? $m->next_due_date,
                'started_at' => $m->started_at ?: now()->format('Y-m-d H:i:s'),
            ]);
            $a = DB::table('sm_as_assets')->where('id', $m->asset_id)->first();
            if ($a->status === 'repair') {
                $hasPlace = $a->room_id || $a->department_id || $a->custodian_name;
                $new = $d['asset_result'] === 'broken' ? 'broken' : ($d['asset_result'] === 'in_use' && ! $hasPlace ? 'in_stock' : $d['asset_result']);
                DB::table('sm_as_assets')->where('id', $a->id)->update(['status' => $new, 'condition_state' => $new === 'broken' ? 'poor' : 'good']);
                S::movement($a->id, 'repair', ['to_room_id' => $a->room_id, 'note' => 'Sửa xong, chi phí ' . S::money($d['cost']), 'doc_no' => $m->code], $actor);
            }
            S::log($actor, 'maintenance.complete', 'sm_as_maintenance', $id, $m->code . ' - ' . S::money($d['cost']));
            S::notify('Hoàn tất bảo trì ' . $m->code, "{$a->code} - {$a->name}: {$m->title}. Chi phí " . S::money($d['cost']) . '.');
            return $this->ok(null, 'Đã hoàn tất phiếu bảo trì');
        });
    }

    public function cancel(Request $r, int $id)
    {
        $m = DB::table('sm_as_maintenance')->where('id', $id)->first();
        if (! $m || ! in_array($m->status, ['open', 'in_progress'], true)) {
            return $this->fail('Không thể hủy phiếu này.');
        }
        DB::transaction(function () use ($m, $id, $r) {
            DB::table('sm_as_maintenance')->where('id', $id)->update(['status' => 'cancelled']);
            $a = DB::table('sm_as_assets')->where('id', $m->asset_id)->first();
            if ($a->status === 'repair') {
                $hasPlace = $a->room_id || $a->department_id || $a->custodian_name;
                DB::table('sm_as_assets')->where('id', $a->id)->update(['status' => $hasPlace ? 'in_use' : 'in_stock']);
            }
            S::log($this->actor($r), 'maintenance.cancel', 'sm_as_maintenance', $id, $m->code);
        });
        return $this->ok(null, 'Đã hủy phiếu');
    }
}
