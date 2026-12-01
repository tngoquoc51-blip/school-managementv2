<?php

namespace Modules\Assets\Controllers;

use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Modules\Accountant\Controllers\BaseController;
use Modules\Assets\Services\AssetService as S;

/** Kiểm kê tài sản định kỳ: chụp danh sách → đối chiếu thực tế → chốt và điều chỉnh sổ. */
class StocktakeController extends BaseController
{
    public function index()
    {
        $rows = DB::table('sm_as_stocktakes as s')->leftJoin('cat_rooms as r', 'r.id', '=', 's.room_id')->leftJoin('cat_departments as d', 'd.id', '=', 's.department_id')
            ->orderByDesc('s.id')->limit(100)
            ->get(['s.*', 'r.name as room_name', 'd.name as department_name',
                DB::raw('(select count(*) from sm_as_stocktake_items i where i.stocktake_id = s.id) as total'),
                DB::raw("(select count(*) from sm_as_stocktake_items i where i.stocktake_id = s.id and i.result <> 'pending') as checked"),
                DB::raw("(select count(*) from sm_as_stocktake_items i where i.stocktake_id = s.id and i.result in ('missing','misplaced','damaged')) as issues")]);
        return $this->ok($rows);
    }

    public function show(Request $r, int $id)
    {
        $s = DB::table('sm_as_stocktakes')->where('id', $id)->first();
        if (! $s) {
            return $this->fail('Không tìm thấy đợt kiểm kê.', 404);
        }
        $q = DB::table('sm_as_stocktake_items as i')->join('sm_as_assets as a', 'a.id', '=', 'i.asset_id')
            ->leftJoin('cat_rooms as er', 'er.id', '=', 'i.expected_room_id')->leftJoin('cat_rooms as fr', 'fr.id', '=', 'i.found_room_id')
            ->where('i.stocktake_id', $id)
            ->select('i.*', 'a.code as asset_code', 'a.name as asset_name', 'a.custodian_name', 'er.name as expected_room', 'fr.name as found_room');
        if ($r->filled('result')) {
            $q->where('i.result', $r->query('result'));
        }
        if ($kw = trim((string) $r->query('q'))) {
            $q->where(fn ($w) => $w->where('a.name', 'like', "%$kw%")->orWhere('a.code', 'like', "%$kw%"));
        }
        return $this->ok(['stocktake' => $s, 'items' => $q->orderBy('er.name')->orderBy('a.code')->limit(1000)->get()]);
    }

    public function store(Request $r)
    {
        $d = $this->validated($r, [
            'title' => 'required|string|max:160', 'scope' => 'required|in:all,room,department',
            'room_id' => 'required_if:scope,room|nullable|integer|exists:cat_rooms,id',
            'department_id' => 'required_if:scope,department|nullable|integer|exists:cat_departments,id', 'note' => 'nullable|string|max:255',
        ]);
        $actor = $this->actor($r);
        $id = DB::transaction(function () use ($d, $actor) {
            $assets = DB::table('sm_as_assets')->whereNotIn('status', ['liquidated', 'lost']);
            if ($d['scope'] === 'room') {
                $assets->where('room_id', $d['room_id']);
            } elseif ($d['scope'] === 'department') {
                $assets->where('department_id', $d['department_id']);
            }
            $list = $assets->get(['id', 'room_id']);
            if ($list->isEmpty()) {
                $this->stop('Phạm vi đã chọn chưa có tài sản nào để kiểm kê.');
            }
            $id = DB::table('sm_as_stocktakes')->insertGetId([
                'code' => S::nextCode('sm_as_stocktakes', 'KK'), 'title' => $d['title'], 'scope' => $d['scope'],
                'room_id' => $d['scope'] === 'room' ? $d['room_id'] : null, 'department_id' => $d['scope'] === 'department' ? $d['department_id'] : null,
                'note' => $d['note'] ?? null, 'status' => 'open', 'created_by' => $actor,
            ]);
            foreach ($list->chunk(500) as $chunk) {
                DB::table('sm_as_stocktake_items')->insert($chunk->map(fn ($a) => ['stocktake_id' => $id, 'asset_id' => $a->id, 'expected_room_id' => $a->room_id])->all());
            }
            S::log($actor, 'stocktake.create', 'sm_as_stocktakes', $id, $d['title'] . ' (' . $list->count() . ' tài sản)');
            return $id;
        });
        return $this->ok(['id' => $id], 'Đã lập đợt kiểm kê', 201);
    }

    /** Ghi kết quả một hoặc nhiều tài sản. */
    public function check(Request $r, int $id)
    {
        $d = $this->validated($r, [
            'items' => 'required|array|min:1|max:500', 'items.*.id' => 'required|integer', 'items.*.result' => 'required|in:pending,found,missing,misplaced,damaged',
            'items.*.found_room_id' => 'nullable|integer|exists:cat_rooms,id', 'items.*.note' => 'nullable|string|max:255',
        ]);
        $s = DB::table('sm_as_stocktakes')->where('id', $id)->first();
        if (! $s) {
            return $this->fail('Không tìm thấy đợt kiểm kê.', 404);
        }
        if ($s->status !== 'open') {
            return $this->fail('Đợt kiểm kê đã chốt.');
        }
        foreach ($d['items'] as $it) {
            if ($it['result'] === 'misplaced' && empty($it['found_room_id'])) {
                return $this->fail('Tài sản "sai vị trí" cần chọn phòng thực tế tìm thấy.');
            }
            DB::table('sm_as_stocktake_items')->where('id', $it['id'])->where('stocktake_id', $id)->update([
                'result' => $it['result'], 'found_room_id' => $it['result'] === 'misplaced' ? $it['found_room_id'] : null,
                'note' => $it['note'] ?? null, 'checked_at' => $it['result'] === 'pending' ? null : now()->format('Y-m-d H:i:s'),
            ]);
        }
        return $this->ok(null, 'Đã lưu kết quả kiểm kê');
    }

    /** Chốt đợt: tùy chọn điều chỉnh sổ (mất → "Mất/thất lạc", sai vị trí → cập nhật phòng, hỏng → "Hỏng"). */
    public function close(Request $r, int $id)
    {
        $d = $this->validated($r, ['apply' => 'required|boolean', 'force' => 'nullable|boolean']);
        $actor = $this->actor($r);
        return DB::transaction(function () use ($id, $d, $actor) {
            $s = DB::table('sm_as_stocktakes')->where('id', $id)->lockForUpdate()->first();
            if (! $s) {
                return $this->fail('Không tìm thấy đợt kiểm kê.', 404);
            }
            if ($s->status !== 'open') {
                return $this->fail('Đợt kiểm kê đã chốt.');
            }
            $pending = DB::table('sm_as_stocktake_items')->where('stocktake_id', $id)->where('result', 'pending')->count();
            if ($pending > 0 && empty($d['force'])) {
                return $this->fail("Còn $pending tài sản chưa kiểm. Kiểm nốt hoặc chọn \"chốt dù còn thiếu\".");
            }
            $applied = 0;
            if ($d['apply']) {
                foreach (DB::table('sm_as_stocktake_items')->where('stocktake_id', $id)->whereIn('result', ['missing', 'misplaced', 'damaged'])->get() as $it) {
                    $a = DB::table('sm_as_assets')->where('id', $it->asset_id)->first();
                    if (! $a || in_array($a->status, ['liquidated', 'lost'], true)) {
                        continue;
                    }
                    if ($it->result === 'missing') {
                        DB::table('sm_as_assets')->where('id', $a->id)->update(['status' => 'lost']);
                        S::movement($a->id, 'status', ['note' => 'Kiểm kê ' . $s->code . ': không tìm thấy', 'doc_no' => $s->code], $actor);
                    } elseif ($it->result === 'damaged') {
                        DB::table('sm_as_assets')->where('id', $a->id)->update(['status' => 'broken', 'condition_state' => 'poor']);
                        S::movement($a->id, 'status', ['note' => 'Kiểm kê ' . $s->code . ': phát hiện hỏng', 'doc_no' => $s->code], $actor);
                    } else {
                        DB::table('sm_as_assets')->where('id', $a->id)->update(['room_id' => $it->found_room_id]);
                        S::movement($a->id, 'transfer', ['from_room_id' => $a->room_id, 'to_room_id' => $it->found_room_id, 'note' => 'Kiểm kê ' . $s->code . ': điều chỉnh vị trí thực tế', 'doc_no' => $s->code], $actor);
                    }
                    $applied++;
                }
            }
            DB::table('sm_as_stocktakes')->where('id', $id)->update(['status' => 'closed', 'closed_at' => now()->format('Y-m-d H:i:s')]);
            $issues = DB::table('sm_as_stocktake_items')->where('stocktake_id', $id)->whereIn('result', ['missing', 'misplaced', 'damaged'])->count();
            S::log($actor, 'stocktake.close', 'sm_as_stocktakes', $id, "{$s->code}: $issues chênh lệch, điều chỉnh sổ $applied");
            S::notify('Đã chốt kiểm kê ' . $s->code, "{$s->title}: $issues tài sản chênh lệch" . ($d['apply'] ? ", đã điều chỉnh sổ $applied mục." : '.'), $issues ? 'high' : 'normal');
            return $this->ok(['issues' => $issues, 'applied' => $applied], 'Đã chốt đợt kiểm kê');
        });
    }

    public function destroy(Request $r, int $id)
    {
        $s = DB::table('sm_as_stocktakes')->where('id', $id)->first();
        if (! $s || $s->status !== 'open') {
            return $this->fail('Chỉ xóa được đợt kiểm kê đang mở.');
        }
        DB::table('sm_as_stocktakes')->where('id', $id)->delete();
        S::log($this->actor($r), 'stocktake.delete', 'sm_as_stocktakes', $id, $s->code);
        return $this->ok(null, 'Đã xóa đợt kiểm kê');
    }
}
