<?php

namespace Modules\AccountantFinance\Controllers;

use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;
use Modules\AccountantFinance\Services\FinanceService as F;
use Modules\AccountantFinance\Services\RefundService as R;

class RefundController extends BaseController
{
    /** Lọc dùng chung cho danh sách / KPI / xuất file. */
    private function scoped(Request $req, bool $withStatus)
    {
        $q = R::baseQuery();
        if ($sid = (int) $req->query('student_id')) {
            $q->where('r.student_id', $sid);
        }
        if ($k = trim((string) $req->query('q'))) {
            $q->where(function ($w) use ($k) {
                $w->where('s.full_name', 'like', "%{$k}%")->orWhere('s.code', 'like', "%{$k}%")
                    ->orWhere('r.code', 'like', "%{$k}%")->orWhere('p.receipt_code', 'like', "%{$k}%")
                    ->orWhere('v.code', 'like', "%{$k}%");
            });
        }
        if (($reason = $req->query('reason')) && isset(R::REASONS[$reason])) {
            $q->where('r.reason', $reason);
        }
        if (($m = $req->query('method')) && isset(R::METHODS[$m])) {
            $q->where('r.method', $m);
        }
        if ($from = $req->query('from')) {
            $q->whereDate('r.requested_at', '>=', $from);
        }
        if ($to = $req->query('to')) {
            $q->whereDate('r.requested_at', '<=', $to);
        }
        if ($withStatus && ($st = $req->query('status')) && in_array($st, R::STATUSES, true)) {
            $q->where('r.status', $st);
        }
        return $q;
    }

    public function index(Request $req)
    {
        $staff = $this->staff($req);
        $per = max(5, min(100, (int) $req->query('per_page', 20)));
        $page = max(1, (int) $req->query('page', 1));

        $list = $this->scoped($req, true);
        $total = (clone $list)->count();
        $rows = $list->orderByRaw("FIELD(r.status,'pending','approved','paid','rejected','cancelled')")
            ->orderByDesc('r.id')->forPage($page, $per)->get();

        // KPI theo phạm vi lọc (không phụ thuộc lọc trạng thái)
        $byStatus = $this->scoped($req, false)->reorder()
            ->select(DB::raw('r.status AS st, COUNT(*) AS n, SUM(r.amount) AS amt'))->groupBy('r.status')->get()->keyBy('st');
        $cnt = ['all' => 0];
        $amt = [];
        foreach (R::STATUSES as $st) {
            $cnt[$st] = (int) ($byStatus[$st]->n ?? 0);
            $amt[$st] = (int) ($byStatus[$st]->amt ?? 0);
            $cnt['all'] += $cnt[$st];
        }

        $monthStart = now()->startOfMonth()->format('Y-m-d H:i:s');
        $yearStart = now()->startOfYear()->format('Y-m-d H:i:s');
        $paidMonth = (int) DB::table('sm_refunds')->where('status', 'paid')->where('paid_at', '>=', $monthStart)->sum('amount');
        $paidYear = (int) DB::table('sm_refunds')->where('status', 'paid')->where('paid_at', '>=', $yearStart)->sum('amount');

        // 6 tháng gần nhất
        $first = now()->startOfMonth()->subMonths(5);
        $mon = DB::table('sm_refunds')->where('status', 'paid')->where('paid_at', '>=', $first->format('Y-m-d H:i:s'))
            ->selectRaw("DATE_FORMAT(paid_at, '%Y-%m') AS ym, SUM(amount) AS s, COUNT(*) AS n")->groupBy('ym')->get()->keyBy('ym');
        $monthly = [];
        for ($i = 0; $i < 6; $i++) {
            $d = $first->copy()->addMonths($i);
            $k = $d->format('Y-m');
            $monthly[] = ['ym' => $k, 'label' => 'T' . $d->format('n'), 'amount' => (int) ($mon[$k]->s ?? 0), 'count' => (int) ($mon[$k]->n ?? 0)];
        }
        $reasons = DB::table('sm_refunds')->whereIn('status', ['approved', 'paid'])
            ->selectRaw('reason, COUNT(*) AS n, SUM(amount) AS s')->groupBy('reason')->orderByDesc('s')->get()
            ->map(fn ($x) => ['reason' => $x->reason, 'label' => R::REASONS[$x->reason] ?? $x->reason, 'count' => (int) $x->n, 'amount' => (int) $x->s]);

        return $this->ok([
            'items' => $rows->map(function ($r) use ($staff) {
                $c = R::cast($r);
                $c['abilities'] = R::abilities($staff, $c);
                return $c;
            })->values(),
            'meta' => ['page' => $page, 'per_page' => $per, 'total' => $total, 'last_page' => (int) max(1, ceil($total / $per))],
            'kpi' => ['counts' => $cnt, 'amounts' => $amt, 'paid_month' => $paidMonth, 'paid_year' => $paidYear,
                'monthly' => $monthly, 'reasons' => $reasons],
        ]);
    }

    public function show(Request $req, int $id)
    {
        $r = R::baseQuery()->where('r.id', $id)->first();
        if (! $r) {
            return $this->fail('Không tìm thấy yêu cầu hoàn trả.', 404);
        }
        $c = R::cast($r);
        $c['abilities'] = R::abilities($this->staff($req), $c);

        $inv = collect(F::invoiceRows($c['student_id']))->firstWhere('id', $c['invoice_id']);
        $logs = DB::table('sm_refund_logs')->where('refund_id', $id)->orderBy('id')->get(['action', 'detail', 'actor', 'created_at']);

        return $this->ok([
            'refund' => $c, 'invoice' => $inv, 'logs' => $logs,
            'refundable_now' => R::refundable($c['payment_id'], $id),
            'self_approve_limit' => R::selfApproveLimit(),
        ]);
    }

    /** Tìm học sinh để tạo yêu cầu. */
    public function students(Request $req)
    {
        $k = trim((string) $req->query('q'));
        if (mb_strlen($k) < 2) {
            return $this->ok([]);
        }
        $y = F::currentYearId();
        $rows = DB::table('sm_students as s')
            ->leftJoin('sm_enrollments as e', function ($j) use ($y) {
                $j->on('e.student_id', '=', 's.id')->where('e.school_year_id', '=', $y);
            })
            ->leftJoin('sm_classes as c', 'c.id', '=', 'e.class_id')
            ->where(function ($w) use ($k) {
                $w->where('s.full_name', 'like', "%{$k}%")->orWhere('s.code', 'like', "%{$k}%");
            })
            ->orderBy('s.full_name')->limit(12)->get(['s.id', 's.code', 's.full_name', 'c.name as class_name']);
        return $this->ok($rows);
    }

    /** Các phiếu thu của học sinh còn hoàn được. */
    public function candidates(int $studentId)
    {
        F::findStudent($studentId);
        $pays = DB::table('sm_payments as p')->join('sm_invoices as v', 'v.id', '=', 'p.invoice_id')
            ->join('sm_school_years as y', 'y.id', '=', 'v.school_year_id')
            ->where('p.student_id', $studentId)->where('p.status', 'confirmed')
            ->orderByDesc('p.paid_at')
            ->get(['p.id', 'p.receipt_code', 'p.amount', 'p.method', 'p.paid_at', 'p.invoice_id', 'v.code as invoice_code',
                'v.title as invoice_title', 'v.status as invoice_status', 'v.total as invoice_total', 'v.school_year_id', 'y.label as year_label']);
        $used = DB::table('sm_refunds')->whereIn('payment_id', $pays->pluck('id'))->whereIn('status', R::ACTIVE)
            ->groupBy('payment_id')->selectRaw('payment_id, SUM(amount) AS s')->pluck('s', 'payment_id');

        $out = [];
        foreach ($pays as $p) {
            $left = max((int) $p->amount - (int) ($used[$p->id] ?? 0), 0);
            $out[] = [
                'id' => (int) $p->id, 'receipt_code' => $p->receipt_code, 'amount' => (int) $p->amount, 'method' => $p->method,
                'paid_at' => $p->paid_at, 'invoice_id' => (int) $p->invoice_id, 'invoice_code' => $p->invoice_code,
                'invoice_title' => $p->invoice_title, 'invoice_status' => $p->invoice_status, 'invoice_total' => (int) $p->invoice_total,
                'invoice_net_paid' => F::netPaid((int) $p->invoice_id),
                'school_year_id' => (int) $p->school_year_id, 'year_label' => $p->year_label,
                'refunded' => (int) ($used[$p->id] ?? 0), 'refundable' => $left,
            ];
        }
        return $this->ok($out);
    }

    public function store(Request $req)
    {
        $d = $this->validated($req, [
            'student_id' => 'required|integer',
            'payment_id' => 'required|integer',
            'amount' => 'required|integer|min:1000|max:2000000000',
            'reason' => 'required|in:' . implode(',', array_keys(R::REASONS)),
            'reason_note' => 'nullable|string|max:500|required_if:reason,other',
            'method' => 'required|in:' . implode(',', array_keys(R::METHODS)),
            'bank_name' => 'nullable|string|max:120|required_if:method,bank_transfer',
            'bank_account' => 'nullable|string|max:40|required_if:method,bank_transfer',
            'account_holder' => 'nullable|string|max:80|required_if:method,bank_transfer',
            'cancel_invoice' => 'nullable|boolean',
        ], [
            'amount.min' => 'Số tiền hoàn tối thiểu là 1.000đ.',
            'reason_note.required_if' => 'Vui lòng ghi rõ lý do khác.',
            'bank_name.required_if' => 'Vui lòng nhập tên ngân hàng nhận tiền.',
            'bank_account.required_if' => 'Vui lòng nhập số tài khoản nhận tiền.',
            'account_holder.required_if' => 'Vui lòng nhập tên chủ tài khoản.',
        ]);
        F::findStudent((int) $d['student_id']);
        $actor = $this->actor($req);

        $out = DB::transaction(function () use ($d, $actor) {
            $p = DB::table('sm_payments')->where('id', $d['payment_id'])->lockForUpdate()->first();
            if (! $p || (int) $p->student_id !== (int) $d['student_id']) {
                $this->stop('Phiếu thu không thuộc học sinh này.');
            }
            if ($p->status !== 'confirmed') {
                $this->stop('Chỉ hoàn trả được phiếu thu đã xác nhận.');
            }
            $left = R::refundable((int) $p->id);
            if ($left <= 0) {
                $this->stop('Phiếu thu này đã được hoàn hết (hoặc đang có yêu cầu hoàn đủ số tiền).');
            }
            if ($d['amount'] > $left) {
                $this->stop('Số tiền hoàn vượt quá số còn hoàn được của phiếu thu (' . F::vnd($left) . ').');
            }
            $inv = DB::table('sm_invoices')->where('id', $p->invoice_id)->first();
            $now = now();
            $bank = $d['method'] === 'bank_transfer';

            $id = DB::table('sm_refunds')->insertGetId([
                'code' => 'TMP' . strtoupper(Str::random(12)),
                'student_id' => $d['student_id'], 'school_year_id' => $inv->school_year_id,
                'invoice_id' => $inv->id, 'payment_id' => $p->id, 'amount' => $d['amount'],
                'reason' => $d['reason'], 'reason_note' => $d['reason_note'] ?? null, 'method' => $d['method'],
                'bank_name' => $bank ? $d['bank_name'] : null, 'bank_account' => $bank ? $d['bank_account'] : null,
                'account_holder' => $bank ? $d['account_holder'] : null,
                'cancel_invoice' => ! empty($d['cancel_invoice']) ? 1 : 0, 'status' => 'pending',
                'requested_by' => $actor, 'requested_at' => $now->format('Y-m-d H:i:s'),
            ]);
            $code = 'HT' . $now->format('y') . str_pad((string) $id, 6, '0', STR_PAD_LEFT);
            DB::table('sm_refunds')->where('id', $id)->update(['code' => $code]);
            R::log($id, 'create', 'Đề nghị hoàn ' . F::vnd($d['amount']) . ' từ phiếu ' . $p->receipt_code . ' - ' . (R::REASONS[$d['reason']] ?? ''), $actor);
            return ['id' => $id, 'code' => $code];
        });

        return $this->ok($out, 'Đã tạo yêu cầu hoàn trả ' . $out['code'], 201);
    }

    public function approve(Request $req, int $id)
    {
        $d = $this->validated($req, ['note' => 'nullable|string|max:255']);
        $staff = $this->staff($req);
        $actor = $this->actor($req);
        DB::transaction(function () use ($id, $d, $staff, $actor) {
            $r = DB::table('sm_refunds')->where('id', $id)->lockForUpdate()->first();
            if (! $r) {
                $this->stop('Không tìm thấy yêu cầu.', 404);
            }
            if ($r->status !== 'pending') {
                $this->stop('Chỉ duyệt được yêu cầu đang chờ duyệt.');
            }
            if (! R::canApprove($staff, (int) $r->amount)) {
                $this->stop('Khoản hoàn ' . F::vnd($r->amount) . ' vượt hạn mức kế toán tự duyệt (' . F::vnd(R::selfApproveLimit()) . '). Cần Ban giám hiệu duyệt.', 403);
            }
            if (R::refundable((int) $r->payment_id, $id) < (int) $r->amount) {
                $this->stop('Phiếu thu gốc không còn đủ số tiền để hoàn (có thể đã bị hủy).');
            }
            DB::table('sm_refunds')->where('id', $id)->update([
                'status' => 'approved', 'decided_by' => $actor, 'decided_at' => now()->format('Y-m-d H:i:s'), 'decision_note' => $d['note'] ?? null,
            ]);
            R::log($id, 'approve', $d['note'] ?? 'Đồng ý hoàn trả', $actor);
        });
        return $this->ok(null, 'Đã duyệt yêu cầu hoàn trả');
    }

    public function reject(Request $req, int $id)
    {
        $d = $this->validated($req, ['reason' => 'required|string|min:3|max:255'], ['reason.required' => 'Vui lòng nhập lý do từ chối.']);
        $staff = $this->staff($req);
        $actor = $this->actor($req);
        DB::transaction(function () use ($id, $d, $staff, $actor) {
            $r = DB::table('sm_refunds')->where('id', $id)->lockForUpdate()->first();
            if (! $r) {
                $this->stop('Không tìm thấy yêu cầu.', 404);
            }
            if ($r->status !== 'pending') {
                $this->stop('Chỉ từ chối được yêu cầu đang chờ duyệt.');
            }
            if (! R::canApprove($staff, (int) $r->amount)) {
                $this->stop('Bạn không có quyền từ chối yêu cầu này.', 403);
            }
            DB::table('sm_refunds')->where('id', $id)->update([
                'status' => 'rejected', 'decided_by' => $actor, 'decided_at' => now()->format('Y-m-d H:i:s'), 'decision_note' => $d['reason'],
            ]);
            R::log($id, 'reject', $d['reason'], $actor);
        });
        return $this->ok(null, 'Đã từ chối yêu cầu hoàn trả');
    }

    public function cancel(Request $req, int $id)
    {
        $d = $this->validated($req, ['reason' => 'required|string|min:3|max:255'], ['reason.required' => 'Vui lòng nhập lý do hủy.']);
        $actor = $this->actor($req);
        DB::transaction(function () use ($id, $d, $actor) {
            $r = DB::table('sm_refunds')->where('id', $id)->lockForUpdate()->first();
            if (! $r) {
                $this->stop('Không tìm thấy yêu cầu.', 404);
            }
            if (! in_array($r->status, ['pending', 'approved'], true)) {
                $this->stop('Chỉ hủy được yêu cầu đang chờ duyệt hoặc đã duyệt nhưng chưa chi tiền.');
            }
            DB::table('sm_refunds')->where('id', $id)->update([
                'status' => 'cancelled', 'cancelled_by' => $actor, 'cancelled_at' => now()->format('Y-m-d H:i:s'), 'cancel_reason' => $d['reason'],
            ]);
            R::log($id, 'cancel', $d['reason'], $actor);
        });
        return $this->ok(null, 'Đã hủy yêu cầu hoàn trả');
    }

    /** Chi tiền hoàn trả: ghi nhận đã chi, cập nhật công nợ, ví, hóa đơn. */
    public function pay(Request $req, int $id)
    {
        $d = $this->validated($req, ['reference' => 'nullable|string|max:80']);
        $actor = $this->actor($req);

        $res = DB::transaction(function () use ($id, $d, $actor) {
            $r = DB::table('sm_refunds')->where('id', $id)->lockForUpdate()->first();
            if (! $r) {
                $this->stop('Không tìm thấy yêu cầu.', 404);
            }
            if ($r->status !== 'approved') {
                $this->stop('Chỉ chi tiền được yêu cầu đã duyệt.');
            }
            if ($r->method === 'bank_transfer' && empty(trim((string) ($d['reference'] ?? '')))) {
                $this->stop('Vui lòng nhập mã giao dịch chuyển khoản.');
            }
            $pay = DB::table('sm_payments')->where('id', $r->payment_id)->lockForUpdate()->first();
            if (! $pay || $pay->status !== 'confirmed') {
                $this->stop('Phiếu thu gốc không còn hiệu lực, không thể chi hoàn trả.');
            }
            if (R::refundable((int) $r->payment_id, $id) < (int) $r->amount) {
                $this->stop('Số tiền hoàn vượt quá số còn hoàn được của phiếu thu gốc.');
            }
            $now = now()->format('Y-m-d H:i:s');
            $ref = isset($d['reference']) ? trim($d['reference']) : null;

            DB::table('sm_refunds')->where('id', $id)->update([
                'status' => 'paid', 'paid_by' => $actor, 'paid_at' => $now, 'paid_reference' => $ref ?: null,
            ]);

            $note = null;
            if ($r->method === 'wallet') {
                $code = strtolower((string) DB::table('sm_students')->where('id', $r->student_id)->value('code'));
                $w = DB::table('sm_wallets')->whereRaw('LOWER(student_code) = ?', [$code])->lockForUpdate()->first();
                if ($w) {
                    DB::table('sm_wallets')->where('id', $w->id)->update(['balance' => (int) $w->balance + (int) $r->amount, 'updated_at' => $now]);
                } else {
                    DB::table('sm_wallets')->insert(['student_code' => $code, 'balance' => (int) $r->amount, 'updated_at' => $now]);
                }
                DB::table('sm_wallet_tx')->insert([
                    'student_code' => $code, 'type' => 'refund', 'amount' => (int) $r->amount, 'method' => 'wallet', 'status' => 'success',
                    'gateway_ref' => $r->code, 'title' => 'Hoàn trả học phí ' . $r->code, 'created_at' => $now,
                ]);
                $note = 'đã cộng vào ví học sinh';
            }

            if ($r->cancel_invoice) {
                if (F::netPaid((int) $r->invoice_id) > 0) {
                    $this->stop('Không thể hủy hóa đơn vì học sinh vẫn còn số tiền đã thu trên hóa đơn này. Hãy hoàn hết hoặc bỏ tùy chọn hủy hóa đơn.');
                }
                $inv = DB::table('sm_invoices')->where('id', $r->invoice_id)->lockForUpdate()->first();
                $text = mb_substr(trim(($inv->note ? $inv->note . ' | ' : '') . 'Hủy do hoàn trả ' . $r->code), 0, 255);
                DB::table('sm_invoices')->where('id', $r->invoice_id)->update(['status' => 'cancelled', 'note' => $text]);
                $note = trim(($note ? $note . '; ' : '') . 'đã hủy hóa đơn ' . $inv->code);
            }
            R::log($id, 'pay', 'Đã chi ' . F::vnd($r->amount) . ' (' . (R::METHODS[$r->method] ?? $r->method) . ')' . ($ref ? ' - ' . $ref : '') . ($note ? ' - ' . $note : ''), $actor);
            return ['code' => $r->code];
        });

        return $this->ok($res, 'Đã ghi nhận chi hoàn trả ' . $res['code'] . ', công nợ được cập nhật');
    }

    /** Dữ liệu in phiếu chi hoàn trả. */
    public function voucher(Request $req, int $id)
    {
        $r = R::baseQuery()->where('r.id', $id)->first();
        if (! $r) {
            return $this->fail('Không tìm thấy yêu cầu.', 404);
        }
        $set = F::settings();
        return $this->ok([
            'refund' => R::cast($r),
            'school' => ['name' => $set['school_name'] ?? '', 'address' => $set['school_address'] ?? '', 'hotline' => $set['hotline'] ?? '',
                'accountant' => $set['receipt_accountant'] ?? 'Kế toán', 'treasurer' => $set['receipt_treasurer'] ?? 'Thủ quỹ'],
        ]);
    }

    public function export(Request $req)
    {
        $rows = $this->scoped($req, true)->orderByDesc('r.id')->limit(5000)->get();
        $st = ['pending' => 'Chờ duyệt', 'approved' => 'Đã duyệt', 'paid' => 'Đã chi', 'rejected' => 'Từ chối', 'cancelled' => 'Đã hủy'];
        return response()->streamDownload(function () use ($rows, $st) {
            $o = fopen('php://output', 'w');
            fwrite($o, "\xEF\xBB\xBF");
            fputcsv($o, ['Mã hoàn trả', 'Mã HS', 'Họ tên', 'Lớp', 'Phiếu thu gốc', 'Hóa đơn', 'Số tiền', 'Lý do', 'Hình thức', 'Trạng thái', 'Người đề nghị', 'Ngày đề nghị', 'Người duyệt', 'Ngày chi', 'Mã giao dịch']);
            foreach ($rows as $x) {
                $c = R::cast($x);
                fputcsv($o, [$c['code'], $c['student_code'], $c['student_name'], $c['class_name'], $c['receipt_code'], $c['invoice_code'], $c['amount'],
                    $c['reason_label'], $c['method_label'], $st[$c['status']] ?? $c['status'], $c['requested_by'], $c['requested_at'], $c['decided_by'], $c['paid_at'], $c['paid_reference']]);
            }
            fclose($o);
        }, 'hoan-tra-' . date('Ymd') . '.csv', ['Content-Type' => 'text/csv; charset=UTF-8']);
    }
}
