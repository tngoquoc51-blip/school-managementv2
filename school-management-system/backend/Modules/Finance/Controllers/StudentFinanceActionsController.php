<?php
// Đặt tại: backend/Modules/Finance/Controllers/StudentFinanceActionsController.php

namespace Modules\Finance\Controllers;

use Illuminate\Http\Request;
use Illuminate\Routing\Controller;
use Illuminate\Support\Facades\DB;

/**
 * Các thao tác ghi của hồ sơ tài chính học sinh:
 * thu tiền, xác nhận/từ chối/hủy phiếu thu, in phiếu thu, hủy/điều chỉnh hóa đơn, nhắc nợ hàng loạt.
 * Bảng dùng: sm_payments, sm_payment_log, sm_invoices, sm_wallets, sm_wallet_tx,
 * sm_reminder_batches, sm_reminders, sm_fee_settings, sm_fee_audit.
 */
class StudentFinanceActionsController extends Controller
{
    /* ------------------------------------------------------------ helpers */

    private function ok($data, int $code = 200, string $message = 'OK')
    {
        return response()->json(['success' => true, 'message' => $message, 'data' => $data], $code);
    }

    /** Nhân viên đang đăng nhập: $r->user(), hoặc dữ liệu middleware gắn vào request, hoặc tra theo token (sm_staff_tokens). */
    private function staffRow(Request $r): ?object
    {
        $u = $r->user();
        if (!$u) {
            foreach (['staff', 'fee_staff', 'kt_staff', 'auth_staff'] as $k) {
                if ($v = $r->attributes->get($k)) { $u = is_array($v) ? (object) $v : $v; break; }
            }
        }
        if (!$u && ($t = $r->bearerToken())) {
            $u = DB::table('sm_staff_tokens as t')->join('sm_staff_accounts as a', 'a.id', '=', 't.staff_id')
                ->where('t.token_hash', hash('sha256', $t))->first(['a.id', 'a.username', 'a.full_name']);
        }
        return $u ?: null;
    }

    private function actor(Request $r): string
    {
        $u = $this->staffRow($r);
        return $u ? (string) ($u->full_name ?? $u->name ?? $u->username ?? 'Kế toán') : 'Kế toán';
    }

    private function audit(Request $r, string $action, array $detail): void
    {
        DB::table('sm_fee_audit')->insert([
            'actor_id' => optional($this->staffRow($r))->id, 'action' => 'student_finance.' . $action,
            'detail' => json_encode($detail, JSON_UNESCAPED_UNICODE), 'ip' => $r->ip(),
        ]);
    }

    private function plog(int $paymentId, string $action, string $detail, string $actor): void
    {
        DB::table('sm_payment_log')->insert([
            'payment_id' => $paymentId, 'action' => $action, 'detail' => mb_substr($detail, 0, 500),
            'actor' => $actor, 'created_at' => now(),
        ]);
    }

    private function settings(): array
    {
        return DB::table('sm_fee_settings')->pluck('svalue', 'skey')->all();
    }

    private function yearId(Request $r): int
    {
        $v = $r->input('year', $r->query('year'));
        if ($v) return (int) $v;
        $id = DB::table('sm_school_years')->where('is_current', 1)->value('id');
        return (int) ($id ?: DB::table('sm_school_years')->max('id'));
    }

    private function money($n): string
    {
        return number_format((float) $n, 0, ',', '.') . ' đ';
    }

    /** Mã phiếu thu dạng PT + 2 số năm + 6 số thứ tự toàn hệ thống (khớp dữ liệu cũ: PT26004513). */
    private function nextReceiptCode(): string
    {
        $max = (int) DB::table('sm_payments')->lockForUpdate()->max(DB::raw('CAST(SUBSTRING(receipt_code,5) AS UNSIGNED)'));
        return 'PT' . date('y') . str_pad((string) ($max + 1), 6, '0', STR_PAD_LEFT);
    }

    /* ----------------------------------------------------------- phiếu thu */

    /** GET /payments – danh sách phiếu thu toàn trường (tab: chờ xác nhận / đã xác nhận / ...). */
    public function payments(Request $r)
    {
        $q = DB::table('sm_payments as p')
            ->join('sm_invoices as i', 'i.id', '=', 'p.invoice_id')
            ->join('sm_students as s', 's.id', '=', 'p.student_id')
            ->leftJoin('sm_enrollments as e', function ($j) { $j->on('e.student_id', '=', 's.id')->on('e.school_year_id', '=', 'i.school_year_id'); })
            ->leftJoin('sm_classes as c', 'c.id', '=', 'e.class_id');

        if (($st = $r->query('status', 'pending')) && $st !== 'all') $q->where('p.status', $st);
        if ($m = $r->query('method')) $q->where('p.method', $m);
        if ($r->filled('from')) $q->whereDate('p.paid_at', '>=', $r->query('from'));
        if ($r->filled('to'))   $q->whereDate('p.paid_at', '<=', $r->query('to'));
        if ($k = trim((string) $r->query('q', ''))) {
            $q->where(function ($w) use ($k) {
                $w->where('p.receipt_code', 'like', "%$k%")->orWhere('p.reference', 'like', "%$k%")
                  ->orWhere('s.full_name', 'like', "%$k%")->orWhere('s.code', 'like', "%$k%")->orWhere('i.code', 'like', "%$k%");
            });
        }

        $per = min(max((int) $r->query('per_page', 20), 5), 100);
        $page = max((int) $r->query('page', 1), 1);
        $total = (clone $q)->count('p.id');
        $items = $q->orderByRaw("p.status = 'pending' DESC")->orderByDesc('p.paid_at')->orderByDesc('p.id')
            ->offset(($page - 1) * $per)->limit($per)
            ->get(['p.id', 'p.receipt_code', 'p.amount', 'p.method', 'p.reference', 'p.payer_note', 'p.status', 'p.paid_at',
                   'p.confirmed_by', 'p.confirmed_at', 'p.reject_reason', 'i.code as invoice_code', 'i.total as invoice_total',
                   's.code as student_code', 's.full_name', 'c.name as class_name']);

        $counts = DB::table('sm_payments')->selectRaw('status, COUNT(*) c, COALESCE(SUM(amount),0) a')->groupBy('status')->get()->keyBy('status');
        return $this->ok([
            'items' => $items,
            'meta' => ['total' => $total, 'page' => $page, 'per_page' => $per, 'last_page' => (int) ceil($total / $per)],
            'counts' => $counts,
            'today_total' => (int) DB::table('sm_payments')->where('status', 'confirmed')->whereDate('confirmed_at', now()->toDateString())->sum('amount'),
        ]);
    }

    /** POST /{code}/payments – kế toán thu tiền trực tiếp (ghi nhận đã xác nhận ngay). */
    public function collect(Request $r, string $code)
    {
        $s = DB::table('sm_students')->where(ctype_digit($code) ? 'id' : 'code', $code)->first(); // nhận cả id số lẫn mã HS...
        abort_if(!$s, 404, 'Không tìm thấy học sinh');
        $d = $r->validate([
            'invoice_id' => 'required|integer', 'amount' => 'required|integer|min:1000',
            'method' => 'required|in:cash,bank_transfer,card,ewallet',
            'reference' => 'nullable|string|max:60', 'payer_note' => 'nullable|string|max:255',
            'paid_at' => 'nullable|date|before_or_equal:now', 'from_wallet' => 'nullable|boolean',
        ]);
        $by = $this->actor($r);
        $fromWallet = (bool) ($d['from_wallet'] ?? false);

        $res = DB::transaction(function () use ($d, $s, $by, $fromWallet) {
            $inv = DB::table('sm_invoices')->where('id', $d['invoice_id'])->where('student_id', $s->id)->lockForUpdate()->first();
            abort_if(!$inv, 404, 'Không tìm thấy hóa đơn của học sinh này');
            abort_if($inv->status !== 'issued', 422, 'Hóa đơn đã bị hủy, không thể thu tiền');

            $taken = (int) DB::table('sm_payments')->where('invoice_id', $inv->id)->whereIn('status', ['confirmed', 'pending'])->sum('amount');
            $remain = $inv->total - $taken;
            abort_if($remain <= 0, 422, 'Hóa đơn đã thu đủ (hoặc đang có phiếu chờ xác nhận đủ số tiền)');
            abort_if($d['amount'] > $remain, 422, 'Số tiền vượt quá số còn phải thu (' . $this->money($remain) . ')');

            $code = $this->nextReceiptCode();
            $method = $d['method']; $ref = $d['reference'] ?? null;

            if ($fromWallet) {
                $w = DB::table('sm_wallets')->whereRaw('LOWER(student_code)=?', [strtolower($s->code)])->lockForUpdate()->first();
                abort_if(!$w || $w->balance < $d['amount'], 422, 'Số dư ví học sinh không đủ');
                DB::table('sm_wallets')->where('id', $w->id)->update(['balance' => $w->balance - $d['amount'], 'updated_at' => now()]);
                DB::table('sm_wallet_tx')->insert([
                    'student_code' => strtolower($s->code), 'type' => 'pay_fee', 'amount' => $d['amount'], 'method' => 'wallet',
                    'status' => 'success', 'gateway_ref' => $code, 'title' => 'Đóng ' . $inv->code, 'created_at' => now(),
                ]);
                $method = 'ewallet'; $ref = 'WALLET-' . $code;
            }

            $paidAt = !empty($d['paid_at']) ? date('Y-m-d H:i:s', strtotime($d['paid_at'])) : now()->format('Y-m-d H:i:s');
            $id = DB::table('sm_payments')->insertGetId([
                'receipt_code' => $code, 'invoice_id' => $inv->id, 'student_id' => $s->id, 'amount' => $d['amount'],
                'method' => $method, 'reference' => $ref, 'payer_note' => $d['payer_note'] ?? null, 'status' => 'confirmed',
                'paid_at' => $paidAt, 'created_at' => now(), 'confirmed_by' => $by, 'confirmed_at' => now(),
            ]);
            $this->plog($id, 'collect', "Thu {$this->money($d['amount'])} cho {$inv->code} ({$method})", $by);
            return ['id' => $id, 'receipt_code' => $code];
        });

        $this->audit($r, 'payment.collect', ['student' => $code, 'payment_id' => $res['id'], 'amount' => $d['amount']]);
        return $this->ok($res, 201, 'Đã ghi nhận thu tiền – phiếu ' . $res['receipt_code']);
    }

    /** POST /payments/{id}/confirm – xác nhận phiếu chờ (học sinh tự chuyển khoản). */
    public function confirm(Request $r, int $id)
    {
        $by = $this->actor($r);
        DB::transaction(function () use ($id, $by) {
            $p = DB::table('sm_payments')->where('id', $id)->lockForUpdate()->first();
            abort_if(!$p, 404, 'Không tìm thấy phiếu thu');
            abort_if($p->status !== 'pending', 422, 'Phiếu không ở trạng thái chờ xác nhận');
            $inv = DB::table('sm_invoices')->where('id', $p->invoice_id)->lockForUpdate()->first();
            abort_if(!$inv || $inv->status !== 'issued', 422, 'Hóa đơn đã bị hủy, hãy từ chối phiếu này');
            $confirmed = (int) DB::table('sm_payments')->where('invoice_id', $inv->id)->where('status', 'confirmed')->sum('amount');
            abort_if($confirmed + $p->amount > $inv->total, 422, 'Xác nhận sẽ làm tổng thu vượt giá trị hóa đơn');
            DB::table('sm_payments')->where('id', $id)->update(['status' => 'confirmed', 'confirmed_by' => $by, 'confirmed_at' => now()]);
            $this->plog($id, 'confirm', 'Xác nhận đã nhận tiền', $by);
        });
        $this->audit($r, 'payment.confirm', ['payment_id' => $id]);
        return $this->ok(null, 200, 'Đã xác nhận phiếu thu');
    }

    /** POST /payments/{id}/reject – từ chối phiếu chờ. */
    public function reject(Request $r, int $id)
    {
        $d = $r->validate(['reason' => 'required|string|max:255']);
        $by = $this->actor($r);
        DB::transaction(function () use ($id, $d, $by) {
            $p = DB::table('sm_payments')->where('id', $id)->lockForUpdate()->first();
            abort_if(!$p, 404, 'Không tìm thấy phiếu thu');
            abort_if($p->status !== 'pending', 422, 'Chỉ từ chối được phiếu đang chờ xác nhận');
            DB::table('sm_payments')->where('id', $id)->update(['status' => 'rejected', 'reject_reason' => $d['reason']]);
            $this->plog($id, 'reject', $d['reason'], $by);
        });
        $this->audit($r, 'payment.reject', ['payment_id' => $id, 'reason' => $d['reason']]);
        return $this->ok(null, 200, 'Đã từ chối phiếu thu');
    }

    /** POST /payments/{id}/void – hủy phiếu đã xác nhận (nhập sai...). Nếu thu từ ví thì hoàn lại ví. */
    public function void(Request $r, int $id)
    {
        $d = $r->validate(['reason' => 'required|string|max:255']);
        $by = $this->actor($r);
        DB::transaction(function () use ($id, $d, $by) {
            $p = DB::table('sm_payments')->where('id', $id)->lockForUpdate()->first();
            abort_if(!$p, 404, 'Không tìm thấy phiếu thu');
            abort_if($p->status !== 'confirmed', 422, 'Chỉ hủy được phiếu đã xác nhận');
            if ($p->method === 'ewallet' && str_starts_with((string) $p->reference, 'WALLET-')) {
                $code = strtolower(DB::table('sm_students')->where('id', $p->student_id)->value('code'));
                $w = DB::table('sm_wallets')->whereRaw('LOWER(student_code)=?', [$code])->lockForUpdate()->first();
                if ($w) {
                    DB::table('sm_wallets')->where('id', $w->id)->update(['balance' => $w->balance + $p->amount, 'updated_at' => now()]);
                    DB::table('sm_wallet_tx')->insert(['student_code' => $code, 'type' => 'refund', 'amount' => $p->amount, 'method' => 'wallet',
                        'status' => 'success', 'gateway_ref' => $p->receipt_code, 'title' => 'Hoàn tiền hủy phiếu ' . $p->receipt_code, 'created_at' => now()]);
                }
            }
            DB::table('sm_payments')->where('id', $id)->update(['status' => 'cancelled', 'reject_reason' => $d['reason']]);
            $this->plog($id, 'void', $d['reason'], $by);
        });
        $this->audit($r, 'payment.void', ['payment_id' => $id, 'reason' => $d['reason']]);
        return $this->ok(null, 200, 'Đã hủy phiếu thu');
    }

    /** GET /payments/{id}/receipt – dữ liệu để in phiếu thu. */
    public function receipt(int $id)
    {
        $p = DB::table('sm_payments')->where('id', $id)->first();
        abort_if(!$p, 404, 'Không tìm thấy phiếu thu');
        $inv = DB::table('sm_invoices')->where('id', $p->invoice_id)->first();
        $s = DB::table('sm_students')->where('id', $p->student_id)->first(['id', 'code', 'full_name', 'gender', 'birth_date']);
        $class = DB::table('sm_enrollments as e')->join('sm_classes as c', 'c.id', '=', 'e.class_id')
            ->where('e.student_id', $s->id)->where('e.school_year_id', $inv->school_year_id)->value('c.name');
        $paidAll = (int) DB::table('sm_payments')->where('invoice_id', $inv->id)->where('status', 'confirmed')->sum('amount');
        return $this->ok([
            'payment' => $p, 'invoice' => $inv, 'student' => $s, 'class_name' => $class,
            'year_label' => DB::table('sm_school_years')->where('id', $inv->school_year_id)->value('label'),
            'lines' => DB::table('sm_invoice_lines')->where('invoice_id', $inv->id)->get(),
            'invoice_paid' => $paidAll, 'invoice_balance' => max($inv->total - $paidAll, 0),
            'school' => $this->settings(),
        ]);
    }

    /** GET /print/school – thông tin trường (tên, địa chỉ, tài khoản, chữ ký) cho bảng kê. */
    public function school()
    {
        return $this->ok($this->settings());
    }

    /* ------------------------------------------------------------- hóa đơn */

    /** POST /invoices/{id}/cancel */
    public function cancelInvoice(Request $r, int $id)
    {
        $d = $r->validate(['reason' => 'required|string|max:200']);
        DB::transaction(function () use ($id, $d) {
            $i = DB::table('sm_invoices')->where('id', $id)->lockForUpdate()->first();
            abort_if(!$i, 404, 'Không tìm thấy hóa đơn');
            abort_if($i->status !== 'issued', 422, 'Hóa đơn đã bị hủy trước đó');
            $n = DB::table('sm_payments')->where('invoice_id', $id)->whereIn('status', ['confirmed', 'pending'])->count();
            abort_if($n > 0, 422, 'Hóa đơn còn ' . $n . ' phiếu thu (đã xác nhận/chờ). Hãy hủy hoặc từ chối các phiếu đó trước.');
            DB::table('sm_invoices')->where('id', $id)->update([
                'status' => 'cancelled', 'note' => mb_substr('[HỦY] ' . $d['reason'] . ($i->note ? ' | ' . $i->note : ''), 0, 255),
            ]);
        });
        $this->audit($r, 'invoice.cancel', ['invoice_id' => $id, 'reason' => $d['reason']]);
        return $this->ok(null, 200, 'Đã hủy hóa đơn');
    }

    /** POST /invoices/{id}/adjust – điều chỉnh giảm giá toàn hóa đơn và/hoặc gia hạn. */
    public function adjustInvoice(Request $r, int $id)
    {
        $d = $r->validate([
            'discount' => 'required|integer|min:0', 'due_date' => 'required|date', 'note' => 'required|string|max:200',
        ]);
        $before = null; $after = null;
        DB::transaction(function () use ($id, $d, &$before, &$after) {
            $i = DB::table('sm_invoices')->where('id', $id)->lockForUpdate()->first();
            abort_if(!$i, 404, 'Không tìm thấy hóa đơn');
            abort_if($i->status !== 'issued', 422, 'Hóa đơn đã bị hủy, không thể điều chỉnh');
            abort_if($d['discount'] > $i->subtotal, 422, 'Giảm giá không được vượt tổng tiền hàng (' . $this->money($i->subtotal) . ')');
            $total = $i->subtotal - $d['discount'];
            $taken = (int) DB::table('sm_payments')->where('invoice_id', $id)->whereIn('status', ['confirmed', 'pending'])->sum('amount');
            abort_if($total < $taken, 422, 'Tổng mới (' . $this->money($total) . ') nhỏ hơn số đã thu (' . $this->money($taken) . ')');
            $before = ['discount' => $i->discount, 'total' => $i->total, 'due_date' => $i->due_date];
            $after  = ['discount' => $d['discount'], 'total' => $total, 'due_date' => $d['due_date']];
            DB::table('sm_invoices')->where('id', $id)->update([
                'discount' => $d['discount'], 'total' => $total, 'due_date' => $d['due_date'],
                'note' => mb_substr('[ĐIỀU CHỈNH] ' . $d['note'] . ($i->note ? ' | ' . $i->note : ''), 0, 255),
            ]);
        });
        $this->audit($r, 'invoice.adjust', ['invoice_id' => $id, 'before' => $before, 'after' => $after, 'note' => $d['note']]);
        return $this->ok($after, 200, 'Đã điều chỉnh hóa đơn');
    }

    /* ------------------------------------------------------ nhắc nợ hàng loạt */

    /** SQL ứng viên nhắc nợ: học sinh còn nợ trong năm học. Bindings thêm bằng mảng $b. */
    private function candidateSql(): string
    {
        return "
        SELECT s.id, s.code, s.full_name, c.name AS class_name, c.grade,
               t.debt, t.overdue_amt, t.oldest_due, t.next_due, t.inv_count,
               CASE WHEN t.oldest_due IS NULL THEN 0 ELSE DATEDIFF(CURDATE(), t.oldest_due) END AS overdue_days,
               (SELECT MAX(r.created_at) FROM sm_reminders r WHERE r.student_id=s.id AND r.status<>'cancelled') AS last_reminder,
               (SELECT COUNT(*) FROM sm_debt_notes n WHERE n.student_id=s.id AND n.kind='promise' AND n.status='open') AS open_promises,
               (SELECT n.promise_date FROM sm_debt_notes n WHERE n.student_id=s.id AND n.kind='promise' AND n.status='open' ORDER BY n.id DESC LIMIT 1) AS promise_date,
               (SELECT n.promise_amount FROM sm_debt_notes n WHERE n.student_id=s.id AND n.kind='promise' AND n.status='open' ORDER BY n.id DESC LIMIT 1) AS promise_amount
        FROM sm_students s
        JOIN sm_enrollments e ON e.student_id=s.id AND e.school_year_id=:y1
        JOIN sm_classes c ON c.id=e.class_id
        JOIN (SELECT i.student_id,
                     SUM(i.total-COALESCE(pp.paid,0)) AS debt,
                     SUM(CASE WHEN i.due_date<CURDATE() THEN i.total-COALESCE(pp.paid,0) ELSE 0 END) AS overdue_amt,
                     MIN(CASE WHEN i.due_date<CURDATE() THEN i.due_date END) AS oldest_due,
                     MIN(i.due_date) AS next_due, COUNT(*) AS inv_count
              FROM sm_invoices i
              LEFT JOIN (SELECT invoice_id, SUM(amount) paid FROM sm_payments WHERE status='confirmed' GROUP BY invoice_id) pp ON pp.invoice_id=i.id
              WHERE i.status='issued' AND i.school_year_id=:y2 AND i.total>COALESCE(pp.paid,0)
              GROUP BY i.student_id) t ON t.student_id=s.id";
    }

    /** GET /reminders/candidates */
    public function candidates(Request $r)
    {
        $y = $this->yearId($r);
        $b = ['y1' => $y, 'y2' => $y];
        $w = ['1=1'];
        if ($k = trim((string) $r->query('q', ''))) { $w[] = '(x.full_name LIKE :q1 OR x.code LIKE :q2)'; $b['q1'] = $b['q2'] = "%$k%"; }
        if ($r->filled('grade'))    { $w[] = 'x.grade = :g'; $b['g'] = (int) $r->query('grade'); }
        if ($r->filled('class_id')) { $w[] = 'x.class_name = (SELECT name FROM sm_classes WHERE id = :cid)'; $b['cid'] = (int) $r->query('class_id'); }
        if ($r->filled('min_debt')) { $w[] = 'x.debt >= :md'; $b['md'] = (int) $r->query('min_debt'); }
        if ($r->boolean('overdue_only')) $w[] = 'x.overdue_amt > 0';
        if ($r->boolean('skip_promise')) $w[] = 'x.open_promises = 0';
        $gap = (int) ($this->settings()['reminder_gap_days'] ?? 3);
        if ($r->boolean('skip_recent')) { $w[] = '(x.last_reminder IS NULL OR x.last_reminder < DATE_SUB(NOW(), INTERVAL :gap DAY))'; $b['gap'] = $gap; }

        $sql = 'SELECT * FROM (' . $this->candidateSql() . ') x WHERE ' . implode(' AND ', $w) . ' ORDER BY x.overdue_amt DESC, x.debt DESC LIMIT 1000';
        $rows = DB::select($sql, $b);
        return $this->ok(['items' => $rows, 'total' => count($rows), 'gap_days' => $gap, 'year' => $y,
            'sum_debt' => array_sum(array_map(fn ($x) => $x->debt, $rows))]);
    }

    /** Thay các biến {ten_hs}, {so_tien_no}... bằng dữ liệu của một học sinh. */
    private function render(string $text, object $row, array $st): string
    {
        $pay = trim(($st['bank_name'] ?? '') . ' – STK ' . ($st['account_no'] ?? '') . ' – ' . ($st['account_name'] ?? '') . '. ' . ($st['transfer_hint'] ?? ''));
        $contact = trim(($st['reminder_contact'] ?? 'Phòng Kế toán') . ' – ĐT ' . ($st['hotline'] ?? '') . ' – ' . ($st['office'] ?? ''));
        $map = [
            '{ten_hs}' => $row->full_name, '{ma_hs}' => $row->code, '{lop}' => $row->class_name,
            '{so_tien_no}' => $this->money($row->debt), '{tien_qua_han}' => $this->money($row->overdue_amt),
            '{so_ngay_qua_han}' => (string) $row->overdue_days,
            '{han_nop}' => $row->next_due ? date('d/m/Y', strtotime($row->next_due)) : '—',
            '{so_hoa_don}' => (string) $row->inv_count, '{ten_truong}' => $st['school_name'] ?? 'Nhà trường',
            '{thong_tin_thanh_toan}' => $pay, '{lien_he}' => $contact,
            '{ngay_hen}' => $row->promise_date ? date('d/m/Y', strtotime($row->promise_date)) : '—',
            '{tien_hen}' => $row->promise_amount ? $this->money($row->promise_amount) : '—',
        ];
        return strtr($text, $map);
    }

    private function candidateById(int $studentId, int $year): ?object
    {
        $rows = DB::select('SELECT * FROM (' . $this->candidateSql() . ') x WHERE x.id = :sid', ['y1' => $year, 'y2' => $year, 'sid' => $studentId]);
        return $rows[0] ?? null;
    }

    /** POST /reminders/preview – xem thử nội dung đã thay biến cho 1 học sinh. */
    public function previewReminder(Request $r)
    {
        $d = $r->validate(['student_id' => 'required|integer', 'subject' => 'required|string', 'body' => 'required|string']);
        $row = $this->candidateById($d['student_id'], $this->yearId($r));
        abort_if(!$row, 422, 'Học sinh này không còn công nợ');
        $st = $this->settings();
        return $this->ok(['subject' => $this->render($d['subject'], $row, $st), 'body' => $this->render($d['body'], $row, $st)]);
    }

    /** POST /reminders/bulk – tạo một đợt nhắc nợ cho nhiều học sinh. */
    public function bulkReminders(Request $r)
    {
        $d = $r->validate([
            'student_ids' => 'required|array|min:1|max:500', 'student_ids.*' => 'integer',
            'level' => 'required|integer|min:1|max:3', 'channel' => 'required|in:inapp,sms,zalo,print',
            'subject' => 'required|string|max:300', 'body' => 'required|string|max:3000',
            'name' => 'nullable|string|max:120', 'template_id' => 'nullable|integer', 'note' => 'nullable|string|max:255',
        ]);
        $y = $this->yearId($r);
        $st = $this->settings();
        $by = $this->actor($r);

        $result = DB::transaction(function () use ($d, $y, $st, $by) {
            $batchId = DB::table('sm_reminder_batches')->insertGetId([
                'name' => $d['name'] ?: ('Đợt nhắc nợ ' . date('d/m/Y H:i')), 'template_id' => $d['template_id'] ?? null,
                'level' => $d['level'], 'channel' => $d['channel'],
                'subject' => mb_substr($d['subject'], 0, 120), 'body' => mb_substr($d['body'], 0, 1500),
                'note' => $d['note'] ?? null, 'cancelled' => 0, 'created_by' => $by, 'created_at' => now(),
            ]);
            $made = 0; $skipped = 0; $rows = [];
            foreach (array_unique($d['student_ids']) as $sid) {
                $c = $this->candidateById((int) $sid, $y);
                if (!$c) { $skipped++; continue; }
                $rows[] = [
                    'batch_id' => $batchId, 'student_id' => $c->id, 'level' => $d['level'], 'channel' => $d['channel'],
                    'subject' => mb_substr($this->render($d['subject'], $c, $st), 0, 120),
                    'body' => mb_substr($this->render($d['body'], $c, $st), 0, 1500),
                    'debt_amount' => (int) $c->debt, 'overdue_days' => (int) $c->overdue_days,
                    'status' => 'queued', 'created_by' => $by, 'created_at' => now(),
                ];
                $made++;
            }
            abort_if($made === 0, 422, 'Không học sinh nào còn công nợ để nhắc');
            foreach (array_chunk($rows, 100) as $chunk) DB::table('sm_reminders')->insert($chunk);
            return ['batch_id' => $batchId, 'created' => $made, 'skipped' => $skipped];
        });

        $this->audit($r, 'reminder.bulk', $result + ['level' => $d['level'], 'channel' => $d['channel']]);
        return $this->ok($result, 201, "Đã tạo đợt nhắc nợ cho {$result['created']} học sinh");
    }

    /** GET /reminders/batches – lịch sử các đợt nhắc. */
    public function batches()
    {
        $rows = DB::select("
            SELECT b.id, b.name, b.level, b.channel, b.subject, b.cancelled, b.created_by, b.created_at, b.note,
                   COUNT(r.id) AS total, COALESCE(SUM(r.status='queued'),0) AS queued, COALESCE(SUM(r.status='sent'),0) AS sent,
                   COALESCE(SUM(r.status='read'),0) AS read_count, COALESCE(SUM(r.status='cancelled'),0) AS cancelled_count,
                   COALESCE(SUM(r.debt_amount),0) AS debt
            FROM sm_reminder_batches b LEFT JOIN sm_reminders r ON r.batch_id=b.id
            GROUP BY b.id ORDER BY b.id DESC LIMIT 50");
        return $this->ok($rows);
    }

    /** POST /reminders/batches/{id}/send – đánh dấu các thông báo chờ là đã gửi (trong ứng dụng/thủ công). */
    public function sendBatch(Request $r, int $id)
    {
        abort_if(!DB::table('sm_reminder_batches')->where('id', $id)->where('cancelled', 0)->exists(), 404, 'Đợt nhắc không tồn tại hoặc đã hủy');
        $n = DB::table('sm_reminders')->where('batch_id', $id)->where('status', 'queued')->update(['status' => 'sent', 'sent_at' => now()]);
        abort_if($n === 0, 422, 'Đợt này không còn thông báo nào chờ gửi');
        $this->audit($r, 'reminder.send', ['batch_id' => $id, 'count' => $n]);
        return $this->ok(['sent' => $n], 200, "Đã gửi $n thông báo nhắc nợ");
    }

    /** POST /reminders/batches/{id}/cancel – hủy các thông báo chưa gửi. */
    public function cancelBatch(Request $r, int $id)
    {
        $n = DB::table('sm_reminders')->where('batch_id', $id)->where('status', 'queued')->update(['status' => 'cancelled']);
        abort_if($n === 0, 422, 'Không có thông báo chờ gửi để hủy');
        if (!DB::table('sm_reminders')->where('batch_id', $id)->where('status', '<>', 'cancelled')->exists()) {
            DB::table('sm_reminder_batches')->where('id', $id)->update(['cancelled' => 1]);
        }
        $this->audit($r, 'reminder.cancel_batch', ['batch_id' => $id, 'count' => $n]);
        return $this->ok(['cancelled' => $n], 200, "Đã hủy $n thông báo chưa gửi");
    }
}
