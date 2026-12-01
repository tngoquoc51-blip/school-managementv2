<?php

namespace Modules\AccountingClose\Controllers;

use App\Http\Controllers\Controller;
use Carbon\Carbon;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\DB;
use Modules\AccountingClose\Services\CloseService;

/** API khóa sổ kỳ kế toán: /api/kt/closing/... (token nhân viên Kế toán / Ban giám hiệu). */
class ClosingController extends Controller
{
    public function __construct(private CloseService $s) {}

    private function ok($data, int $code = 200) { return response()->json(['success' => true, 'data' => $data], $code); }
    private function deny(string $msg, int $code = 403) { return response()->json(['success' => false, 'message' => $msg], $code); }

    /* ---------------------------------------------------------------- TỔNG QUAN */
    public function overview(Request $r)
    {
        $this->s->ensurePeriods(); $st = $this->s->staff($r); $set = $this->s->settings();
        $periods = DB::table('sm_acc_periods')->orderByDesc('code')->get();
        $coll = DB::table('sm_payments')->whereIn('status', ['confirmed', 'pending'])->groupBy(DB::raw("DATE_FORMAT(paid_at,'%Y-%m')"), 'status')
            ->selectRaw("DATE_FORMAT(paid_at,'%Y-%m') m, status, COUNT(*) n, SUM(amount) s")->get()->groupBy('m');

        $rows = $periods->map(function ($p) use ($coll) {
            $c = $coll[$p->code] ?? collect(); $cf = $c->firstWhere('status', 'confirmed'); $pd = $c->firstWhere('status', 'pending');
            $checks = $p->status === 'open' ? $this->s->verdict($this->s->checks($p)) : null;
            return $this->s->view($p) + ['collected' => (int) ($cf->s ?? 0), 'payments' => (int) ($cf->n ?? 0), 'pending' => (int) ($pd->n ?? 0),
                'blockers' => $checks ? count($checks['blockers']) : 0, 'warnings' => $checks ? count($checks['warnings']) : 0,
                'blocker_labels' => $checks ? array_map(fn ($x) => $x['label'], $checks['blockers']) : []];
        })->values();

        $open = $rows->where('status', 'open'); $closed = $rows->where('status', 'closed');
        $ready = $open->filter(fn ($x) => in_array($x['phase'], ['ready', 'overdue'], true) && $x['blockers'] === 0);
        $fiscal = $rows->groupBy('fiscal_label')->map(fn ($g, $k) => ['label' => $k, 'periods' => $g->count(), 'closed' => $g->where('status', 'closed')->count(), 'collected' => $g->sum('collected')])->values();
        $log = DB::table('sm_acc_close_log')->orderByDesc('id')->limit(8)->get();

        return $this->ok([
            'kpi' => ['periods' => $rows->count(), 'open' => $open->count(), 'closed' => $closed->count(), 'overdue' => $open->where('phase', 'overdue')->count(), 'ready' => $ready->count(),
                'collected_total' => $rows->sum('collected'), 'pending_total' => $rows->sum('pending'), 'last_closed' => optional($closed->sortByDesc('code')->first())['name'] ?? null],
            'periods' => $rows, 'fiscal' => $fiscal, 'log' => $log, 'settings' => $set,
            'can' => ['close' => $this->s->can($st, 'close'), 'reopen' => $this->s->can($st, 'reopen'), 'settings' => $this->s->can($st, 'settings'), 'adjust' => $this->s->can($st, 'adjust')],
            'staff' => $st,
        ]);
    }

    /* ---------------------------------------------------------------- CHI TIẾT KỲ */
    public function show(Request $r, string $code)
    {
        $this->s->ensurePeriods(); $p = $this->s->period($code); $st = $this->s->staff($r);
        $checks = $this->s->checks($p); $v = $this->s->verdict($checks);
        $snap = $p->snapshot ? json_decode((string) $p->snapshot, true) : null;
        $later = DB::table('sm_acc_periods')->where('start_date', '>', $p->end_date)->where('status', 'closed')->count();
        $prev = DB::table('sm_acc_periods')->where('end_date', '<', $p->start_date)->orderByDesc('end_date')->first(['code', 'name', 'status']);
        $next = DB::table('sm_acc_periods')->where('start_date', '>', $p->end_date)->orderBy('start_date')->first(['code', 'name', 'status']);
        return $this->ok([
            'period' => $this->s->view($p), 'checks' => $checks, 'verdict' => ['blockers' => count($v['blockers']), 'warnings' => count($v['warnings']), 'passed' => $v['passed'], 'total' => $v['total']],
            'can_close' => $p->status === 'open' && ! $v['blockers'], 'summary' => $this->s->summary($p), 'snapshot' => $snap, 'verify' => $this->s->verify($p),
            'adjustments' => DB::table('sm_acc_adjustments')->where('period_id', $p->id)->orWhere('ref_period_id', $p->id)->orderByDesc('id')->limit(50)->get(),
            'log' => DB::table('sm_acc_close_log')->where('period_id', $p->id)->orderByDesc('id')->limit(30)->get(),
            'prev' => $prev, 'next' => $next, 'reopen_blocked_by_later' => $later > 0,
            'can' => ['close' => $this->s->can($st, 'close'), 'reopen' => $this->s->can($st, 'reopen') && $later === 0, 'adjust' => $this->s->can($st, 'adjust')], 'staff' => $st,
        ]);
    }

    /** Phiếu thu của kỳ (lọc theo trạng thái / phương thức / tìm kiếm). */
    public function payments(Request $r, string $code)
    {
        $p = $this->s->period($code); $a = $p->start_date . ' 00:00:00'; $b = $p->end_date . ' 23:59:59';
        $q = DB::table('sm_payments as p')->join('sm_students as s', 's.id', '=', 'p.student_id')->leftJoin('sm_invoices as i', 'i.id', '=', 'p.invoice_id')->leftJoin('sm_payment_recon as rc', 'rc.payment_id', '=', 'p.id')->whereBetween('p.paid_at', [$a, $b]);
        if ($v = $r->query('status')) $q->where('p.status', $v);
        if ($v = $r->query('method')) $q->where('p.method', $v);
        if ($r->boolean('unreconciled')) $q->where('p.method', 'bank_transfer')->where('p.status', 'confirmed')->whereNull('rc.payment_id');
        if ($v = trim((string) $r->query('q'))) $q->where(fn ($w) => $w->where('s.full_name', 'like', "%$v%")->orWhere('s.code', 'like', "%$v%")->orWhere('p.receipt_code', 'like', "%$v%"));
        $per = max(10, min(1000, (int) $r->query('per_page', 20))); $total = (clone $q)->count(); $sum = (int) (clone $q)->sum('p.amount');
        $page = max(1, (int) $r->query('page', 1));
        $items = $q->orderByDesc('p.paid_at')->orderByDesc('p.id')->forPage($page, $per)->get(['p.id', 'p.receipt_code', 'p.amount', 'p.method', 'p.status', 'p.paid_at', 'p.reference', 'p.reject_reason', 'p.confirmed_by', 's.id as student_id', 's.code as student_code', 's.full_name', 'i.code as invoice_code', 'i.term', DB::raw('rc.payment_id IS NOT NULL as reconciled')]);
        return $this->ok(['items' => $items, 'total' => $total, 'page' => $page, 'pages' => (int) ceil($total / $per), 'sum' => $sum]);
    }

    /* ---------------------------------------------------------------- KHÓA SỔ / MỞ LẠI */
    public function close(Request $r, string $code)
    {
        $st = $this->s->staff($r);
        if (! $this->s->can($st, 'close')) return $this->deny('Bạn không có quyền khóa sổ. Hãy liên hệ Hiệu trưởng / Phó hiệu trưởng.');
        $v = $r->validate(['note' => 'nullable|string|max:500', 'ack' => 'array', 'ack.*' => 'string|max:40', 'ack_note' => 'nullable|string|max:300']);
        $this->s->ensurePeriods();

        return DB::transaction(function () use ($code, $st, $v, $r) {
            $p = DB::table('sm_acc_periods')->where('code', $code)->lockForUpdate()->first();
            abort_if(! $p, 404, 'Không tìm thấy kỳ kế toán.');
            if ($p->status === 'closed') return $this->deny('Kỳ này đã được khóa sổ trước đó.', 409);
            $checks = $this->s->checks($p); $ver = $this->s->verdict($checks);
            if ($ver['blockers']) {
                $this->s->log($p, 'close_blocked', 'Không thể khóa: ' . implode('; ', array_map(fn ($x) => $x['label'], $ver['blockers'])), $st, $r->ip());
                return response()->json(['success' => false, 'message' => 'Còn ' . count($ver['blockers']) . ' mục chặn khóa sổ. Hãy xử lý xong rồi thử lại.', 'blockers' => $ver['blockers']], 422);
            }
            $ack = $v['ack'] ?? []; $need = array_values(array_diff(array_column($ver['warnings'], 'key'), $ack));
            if ($need) return response()->json(['success' => false, 'message' => 'Có cảnh báo chưa được xác nhận: ' . implode(', ', $need) . '.', 'unacknowledged' => $need], 422);
            if ($ver['warnings'] && mb_strlen(trim((string) ($v['ack_note'] ?? ''))) < 10) return response()->json(['success' => false, 'message' => 'Khi khóa sổ còn cảnh báo, hãy ghi lý do chấp nhận (ít nhất 10 ký tự).'], 422);

            $sum = $this->s->summary($p); $fp = $this->s->fingerprint($p);
            $snap = ['closed_at' => now()->toDateTimeString(), 'summary' => $sum, 'fingerprint' => $fp, 'checks' => array_map(fn ($c) => array_intersect_key($c, array_flip(['key', 'label', 'severity', 'status', 'count', 'amount'])), $checks),
                'accepted_warnings' => array_map(fn ($x) => ['key' => $x['key'], 'label' => $x['label'], 'count' => $x['count']], $ver['warnings']), 'ack_note' => $v['ack_note'] ?? null];
            DB::table('sm_acc_periods')->where('id', $p->id)->update(['status' => 'closed', 'closed_at' => now(), 'closed_by_id' => $st['id'] ?: null, 'closed_by_name' => $st['name'], 'close_note' => $v['note'] ?? null,
                'fingerprint' => $fp['hash'], 'snapshot' => json_encode($snap, JSON_UNESCAPED_UNICODE), 'updated_at' => now()]);
            $this->s->log($p, 'close', "Khóa sổ {$p->name}: thu {$sum['collected']['count']} phiếu / " . number_format($sum['collected']['amount'], 0, ',', '.') . 'đ' . ($ver['warnings'] ? '; chấp nhận ' . count($ver['warnings']) . ' cảnh báo' : ''), $st, $r->ip());
            Cache::flush();
            return $this->ok(['code' => $code, 'status' => 'closed', 'fingerprint' => $fp['hash'], 'message' => "Đã khóa sổ {$p->name}."]);
        });
    }

    public function reopen(Request $r, string $code)
    {
        $st = $this->s->staff($r);
        if (! $this->s->can($st, 'reopen')) return $this->deny('Chỉ Hiệu trưởng / Phó hiệu trưởng / Quản trị mới được mở lại kỳ đã khóa.');
        $v = $r->validate(['reason' => 'required|string|min:10|max:500']);
        return DB::transaction(function () use ($code, $st, $v, $r) {
            $p = DB::table('sm_acc_periods')->where('code', $code)->lockForUpdate()->first(); abort_if(! $p, 404, 'Không tìm thấy kỳ kế toán.');
            if ($p->status !== 'closed') return $this->deny('Kỳ này đang mở.', 409);
            if (DB::table('sm_acc_periods')->where('start_date', '>', $p->end_date)->where('status', 'closed')->exists()) return $this->deny('Phải mở lại các kỳ sau trước (mở theo thứ tự ngược).', 409);
            DB::table('sm_acc_periods')->where('id', $p->id)->update(['status' => 'open', 'reopen_count' => $p->reopen_count + 1, 'reopened_at' => now(), 'reopened_by_name' => $st['name'], 'reopen_reason' => $v['reason'], 'updated_at' => now()]);
            $this->s->log($p, 'reopen', "Mở lại {$p->name}. Lý do: {$v['reason']}", $st, $r->ip());
            Cache::flush();
            return $this->ok(['code' => $code, 'status' => 'open', 'message' => "Đã mở lại {$p->name}. Khóa sổ lại sau khi sửa xong."]);
        });
    }

    public function verify(Request $r, string $code)
    {
        $p = $this->s->period($code); $res = $this->s->verify($p);
        $this->s->log($p, 'verify', $res['message'], $this->s->staff($r), $r->ip());
        return $this->ok($res);
    }

    /* ---------------------------------------------------------------- BÚT TOÁN ĐIỀU CHỈNH */
    public function adjustments(Request $r)
    {
        $q = DB::table('sm_acc_adjustments as a')->join('sm_acc_periods as p', 'p.id', '=', 'a.period_id')->leftJoin('sm_acc_periods as rp', 'rp.id', '=', 'a.ref_period_id')->leftJoin('sm_students as s', 's.id', '=', 'a.student_id');
        if ($v = $r->query('period')) $q->where('p.code', $v);
        if ($v = $r->query('status')) $q->where('a.status', $v);
        $rows = $q->orderByDesc('a.id')->limit(300)->get(['a.*', 'p.code as period_code', 'p.name as period_name', 'rp.code as ref_code', 'rp.name as ref_name', 's.full_name as student_name', 's.code as student_code']);
        $act = DB::table('sm_acc_adjustments')->where('status', 'active');
        return $this->ok(['items' => $rows, 'summary' => ['count' => (clone $act)->count(), 'net' => (int) (clone $act)->where('type', '<>', 'write_off')->sum('amount'), 'write_off' => (int) (clone $act)->where('type', 'write_off')->sum('amount')],
            'open_periods' => DB::table('sm_acc_periods')->where('status', 'open')->orderByDesc('code')->get(['code', 'name']), 'periods' => DB::table('sm_acc_periods')->orderByDesc('code')->get(['code', 'name', 'status'])]);
    }

    public function storeAdjustment(Request $r)
    {
        $st = $this->s->staff($r);
        if (! $this->s->can($st, 'adjust')) return $this->deny('Bạn không có quyền tạo bút toán điều chỉnh.');
        $v = $r->validate(['period' => 'required|string', 'ref_period' => 'nullable|string', 'type' => 'required|in:correction,refund,write_off,other', 'amount' => 'required|integer|not_in:0', 'reason' => 'required|string|min:10|max:500', 'student_code' => 'nullable|string|max:30', 'receipt_code' => 'nullable|string|max:40']);
        $p = $this->s->period($v['period']);
        if ($p->status !== 'open') return $this->deny('Bút toán điều chỉnh chỉ được ghi vào kỳ đang mở.', 422);
        if ($v['type'] === 'write_off' && $v['amount'] < 0) return $this->deny('Số tiền xóa nợ phải là số dương.', 422);
        if ($v['type'] === 'refund' && $v['amount'] > 0) return $this->deny('Hoàn trả làm giảm thu nên số tiền phải là số âm.', 422);
        $ref = ! empty($v['ref_period']) ? $this->s->period($v['ref_period']) : null;
        if ($ref && $ref->status !== 'closed') return $this->deny('Kỳ được điều chỉnh chưa khóa: hãy sửa trực tiếp, không cần bút toán.', 422);
        $stu = ! empty($v['student_code']) ? DB::table('sm_students')->where('code', $v['student_code'])->first() : null;
        if (! empty($v['student_code']) && ! $stu) return $this->deny('Không tìm thấy học sinh có mã ' . $v['student_code'] . '.', 422);
        $pay = ! empty($v['receipt_code']) ? DB::table('sm_payments')->where('receipt_code', $v['receipt_code'])->first() : null;
        if (! empty($v['receipt_code']) && ! $pay) return $this->deny('Không tìm thấy phiếu thu ' . $v['receipt_code'] . '.', 422);

        $id = DB::transaction(function () use ($v, $p, $ref, $stu, $pay, $st, $r) {
            $n = DB::table('sm_acc_adjustments')->lockForUpdate()->count() + 1; $code = 'DC-' . str_replace('-', '', $p->code) . '-' . str_pad((string) $n, 4, '0', STR_PAD_LEFT);
            $id = DB::table('sm_acc_adjustments')->insertGetId(['code' => $code, 'period_id' => $p->id, 'ref_period_id' => $ref->id ?? null, 'payment_id' => $pay->id ?? null, 'student_id' => $stu->id ?? ($pay->student_id ?? null),
                'type' => $v['type'], 'amount' => $v['amount'], 'reason' => $v['reason'], 'created_by_id' => $st['id'] ?: null, 'created_by_name' => $st['name'], 'created_at' => now()]);
            $this->s->log($p, 'adjust', "Bút toán $code ({$v['type']}): " . number_format($v['amount'], 0, ',', '.') . 'đ. ' . $v['reason'], $st, $r->ip());
            return $id;
        });
        Cache::flush();
        return $this->ok(DB::table('sm_acc_adjustments')->find($id), 201);
    }

    public function voidAdjustment(Request $r, int $id)
    {
        $st = $this->s->staff($r);
        if (! $this->s->can($st, 'adjust')) return $this->deny('Bạn không có quyền hủy bút toán điều chỉnh.');
        $v = $r->validate(['reason' => 'required|string|min:10|max:500']);
        $a = DB::table('sm_acc_adjustments')->find($id); abort_if(! $a, 404, 'Không tìm thấy bút toán.');
        $p = DB::table('sm_acc_periods')->find($a->period_id);
        if ($a->status === 'voided') return $this->deny('Bút toán đã được hủy.', 409);
        if ($p->status !== 'open') return $this->deny('Kỳ ghi nhận bút toán đã khóa: hãy mở lại kỳ rồi mới hủy.', 422);
        DB::table('sm_acc_adjustments')->where('id', $id)->update(['status' => 'voided', 'voided_by_name' => $st['name'], 'voided_at' => now(), 'void_reason' => $v['reason']]);
        $this->s->log($p, 'void_adjust', "Hủy bút toán {$a->code}. Lý do: {$v['reason']}", $st, $r->ip());
        Cache::flush();
        return $this->ok(['id' => $id, 'status' => 'voided']);
    }

    /* ---------------------------------------------------------------- NHẬT KÝ & CẤU HÌNH */
    public function log(Request $r)
    {
        $q = DB::table('sm_acc_close_log');
        if ($v = $r->query('action')) $q->where('action', $v);
        if ($v = $r->query('period')) $q->where('period_code', $v);
        $per = 30; $total = (clone $q)->count(); $page = max(1, (int) $r->query('page', 1));
        return $this->ok(['items' => $q->orderByDesc('id')->forPage($page, $per)->get(), 'total' => $total, 'page' => $page, 'pages' => (int) ceil($total / $per),
            'actions' => DB::table('sm_acc_close_log')->select('action')->distinct()->pluck('action')]);
    }

    public function settings(Request $r)
    {
        $st = $this->s->staff($r);
        return $this->ok(['settings' => $this->s->settings(), 'can_edit' => $this->s->can($st, 'settings')]);
    }

    public function updateSettings(Request $r)
    {
        $st = $this->s->staff($r);
        if (! $this->s->can($st, 'settings')) return $this->deny('Chỉ Hiệu trưởng / Phó hiệu trưởng / Quản trị mới được đổi cấu hình khóa sổ.');
        $v = $r->validate(['close_require_recon' => 'required|in:0,1', 'close_sequential' => 'required|in:0,1', 'close_grace_days' => 'required|integer|min:0|max:31', 'close_overdue_days' => 'required|integer|min:1|max:60', 'close_who' => 'required|in:accountant,principal']);
        $old = $this->s->settings();
        foreach ($v as $k => $val) DB::table('sm_fee_settings')->updateOrInsert(['skey' => $k], ['svalue' => (string) $val]);
        $diff = collect($v)->filter(fn ($val, $k) => (string) ($old[$k] ?? '') !== (string) $val)->map(fn ($val, $k) => "$k: " . ($old[$k] ?? '') . ' → ' . $val)->implode('; ');
        $this->s->log(null, 'settings', 'Đổi cấu hình khóa sổ' . ($diff ? ": $diff" : ' (không thay đổi)'), $st, $r->ip());
        Cache::flush();
        return $this->ok($this->s->settings());
    }
}
