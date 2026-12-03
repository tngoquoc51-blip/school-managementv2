<?php

namespace Modules\StudentWallet\Services;

use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;
use Modules\StudentWallet\Support\WalletException;

/** Đóng học phí bằng số dư ví: trừ ví + tạo phiếu thu đã xác nhận trong cùng một giao dịch CSDL. */
class PayService
{
    public const MIN = 10000;

    public function __construct(private LedgerService $ledger) {}

    private function openInvoices(int $sid, ?int $only = null, bool $lock = false): array
    {
        $sql = "SELECT i.id, i.code, i.title, i.term, i.due_date, i.total, i.status, y.label AS year_label,
                  (SELECT COALESCE(SUM(p.amount),0) FROM sm_payments p WHERE p.invoice_id = i.id AND p.status = 'confirmed') AS paid,
                  (SELECT COALESCE(SUM(p.amount),0) FROM sm_payments p WHERE p.invoice_id = i.id AND p.status = 'pending') AS pending
                FROM sm_invoices i JOIN sm_school_years y ON y.id = i.school_year_id
                WHERE i.student_id = ? AND i.status <> 'cancelled'" . ($only ? ' AND i.id = ?' : '') . ' ORDER BY i.due_date, i.id' . ($lock ? ' FOR UPDATE' : '');
        $rows = DB::select($sql, $only ? [$sid, $only] : [$sid]);
        $today = now()->toDateString();
        $out = [];
        foreach ($rows as $r) {
            $total = (int) $r->total; $paid = (int) $r->paid; $pend = (int) $r->pending;
            $balance = max(0, $total - $paid);
            $payable = max(0, $balance - $pend);
            $due = substr((string) $r->due_date, 0, 10);
            $out[] = ['id' => (int) $r->id, 'code' => $r->code, 'title' => $r->title, 'term' => $r->term, 'year' => $r->year_label, 'due_date' => $due,
                'total' => $total, 'paid' => $paid, 'pending' => $pend, 'balance' => $balance, 'payable' => $payable, 'overdue' => $balance > 0 && $due !== '' && $due < $today];
        }
        return $out;
    }

    public function payable(array $stu): array
    {
        $list = array_values(array_filter($this->openInvoices($stu['id']), fn ($v) => $v['balance'] > 0));
        $bal = $this->ledger->balance($stu['code']);
        return ['items' => $list, 'balance' => $bal, 'total_balance' => array_sum(array_column($list, 'balance')), 'overdue_count' => count(array_filter($list, fn ($v) => $v['overdue'])), 'min' => self::MIN];
    }

    public function pay(array $stu, int $invoiceId, int $amount): array
    {
        if ($amount < 1) throw new WalletException('Số tiền không hợp lệ.');
        $code = $stu['code'];
        return DB::transaction(function () use ($stu, $invoiceId, $amount, $code) {
            // Khóa hóa đơn để hai lần bấm đồng thời không đóng vượt số phải nộp
            $inv = DB::selectOne('SELECT id, status FROM sm_invoices WHERE id = ? AND student_id = ? FOR UPDATE', [$invoiceId, $stu['id']]);
            if (!$inv) throw new WalletException('Không tìm thấy hóa đơn.', 404);
            if ($inv->status === 'cancelled') throw new WalletException('Hóa đơn đã bị hủy.');
            try {
                $ps = DB::selectOne('SELECT p.status, p.name FROM sm_invoices i JOIN sm_fee_periods p ON p.id = i.period_id WHERE i.id = ?', [$invoiceId]);
                if ($ps && $ps->status === 'closed') throw new WalletException('Đợt thu "' . $ps->name . '" đã kết thúc. Vui lòng liên hệ phòng Kế toán.');
            } catch (WalletException $e) {
                throw $e;
            } catch (\Throwable) {
                // chưa có bảng đợt thu
            }
            $v = $this->openInvoices($stu['id'], $invoiceId)[0] ?? null;
            if (!$v || $v['payable'] <= 0) throw new WalletException($v && $v['balance'] <= 0 ? 'Hóa đơn này đã thanh toán đủ.' : 'Hóa đơn không còn khoản nào có thể thanh toán (đang chờ kế toán xác nhận).');
            if ($amount > $v['payable']) throw new WalletException('Số tiền vượt quá số còn phải đóng (' . number_format($v['payable'], 0, ',', '.') . ' đ).');
            if ($amount < self::MIN && $amount !== $v['payable']) throw new WalletException('Số tiền tối thiểu ' . number_format(self::MIN, 0, ',', '.') . ' đ (hoặc đóng nốt phần còn lại).');

            // Trừ ví nguyên tử: chỉ trừ khi đủ số dư
            $n = DB::table('sm_wallets')->whereRaw('LOWER(student_code) = ?', [mb_strtolower($code)])->where('balance', '>=', $amount)
                ->update(['balance' => DB::raw('balance - ' . (int) $amount), 'updated_at' => now()]);
            if (!$n) throw new WalletException('Số dư ví không đủ. Hãy nạp thêm tiền rồi thử lại.');

            $ref = 'PAY' . strtoupper(Str::random(3)) . date('ymdHis') . random_int(10, 99);
            DB::table('sm_wallet_tx')->insert(['student_code' => $code, 'type' => 'pay_fee', 'amount' => -$amount, 'method' => 'wallet', 'status' => 'success',
                'gateway_ref' => $ref, 'title' => 'Đóng học phí ' . $v['code'], 'created_at' => now()]);
            $pid = DB::table('sm_payments')->insertGetId(['receipt_code' => 'TMP' . bin2hex(random_bytes(6)), 'invoice_id' => $invoiceId, 'student_id' => $stu['id'], 'amount' => $amount,
                'method' => 'ewallet', 'reference' => $ref, 'payer_note' => 'Thanh toán bằng ví học phí', 'status' => 'confirmed', 'paid_at' => now(),
                'confirmed_by' => 'Ví học phí (tự động)', 'confirmed_at' => now(), 'created_at' => now()]);
            $receipt = 'VI' . date('ymd') . str_pad((string) $pid, 6, '0', STR_PAD_LEFT);
            DB::table('sm_payments')->where('id', $pid)->update(['receipt_code' => $receipt]);

            return ['reference' => $ref, 'receipt_code' => $receipt, 'amount' => $amount, 'invoice_code' => $v['code'], 'remaining' => $v['balance'] - $amount, 'balance' => $this->ledger->balance($code)];
        });
    }
}
