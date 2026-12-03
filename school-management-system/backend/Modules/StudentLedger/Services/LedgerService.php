<?php

namespace Modules\StudentLedger\Services;

use Carbon\Carbon;
use DomainException;
use Illuminate\Support\Facades\DB;
use Throwable;

/**
 * Sổ giao dịch của học sinh: gộp hai nguồn dữ liệu thật thành một dòng thời gian duy nhất.
 *  - 'p' = sm_payments  : học phí đã nộp cho hóa đơn (tiền mặt, chuyển khoản, thẻ, ví điện tử) – cần kế toán xác nhận.
 *  - 'w' = sm_wallet_tx : ví học phí (nạp qua MoMo/VNPay, trừ ví khi nộp học phí, hoàn tiền).
 * Tổng "học phí đã nộp" chỉ tính từ sm_payments; các dòng ví chỉ phản ánh dòng tiền của ví, nên không bao giờ cộng trùng.
 */
class LedgerService
{
    public const METHODS = ['cash' => 'Tiền mặt', 'bank_transfer' => 'Chuyển khoản', 'card' => 'Thẻ', 'ewallet' => 'Ví điện tử', 'momo' => 'MoMo', 'vnpay' => 'VNPay', 'wallet' => 'Ví học phí'];
    public const KINDS = ['fee' => 'Nộp học phí', 'topup' => 'Nạp ví', 'wallet_pay' => 'Trừ ví học phí', 'refund' => 'Hoàn tiền', 'other' => 'Khác'];
    private const STATUS_LABEL = ['success' => 'Thành công', 'pending' => 'Chờ xác nhận', 'failed' => 'Thất bại', 'cancelled' => 'Đã hủy'];

    /* ===================================================================
     *  CHUẨN HÓA DỮ LIỆU
     * =================================================================== */

    private function payStatus(string $s): string
    {
        return ['confirmed' => 'success', 'pending' => 'pending', 'rejected' => 'failed', 'cancelled' => 'cancelled'][$s] ?? 'pending';
    }

    private function walletStatus(string $s): string
    {
        $s = strtolower($s);
        if (in_array($s, ['success', 'completed', 'paid', 'done', 'confirmed'], true)) {
            return 'success';
        }
        if (in_array($s, ['failed', 'fail', 'error', 'rejected'], true)) {
            return 'failed';
        }
        if (in_array($s, ['cancelled', 'canceled', 'cancel', 'expired'], true)) {
            return 'cancelled';
        }
        return 'pending';
    }

    private function methodLabel(?string $m): string
    {
        return $m ? (self::METHODS[$m] ?? ucfirst($m)) : '—';
    }

    private function notesOf(string $code): array
    {
        try {
            $m = [];
            foreach (DB::table('sm_ledger_notes')->where('student_code', $code)->get() as $n) {
                $m[$n->src . $n->ref_id] = ['note' => $n->note, 'starred' => (bool) $n->starred];
            }
            return $m;
        } catch (Throwable $e) {
            return []; // chưa import SQL ghi chú: vẫn xem được sổ giao dịch
        }
    }

    /** Toàn bộ giao dịch của học sinh, mới nhất trước. */
    private function rows(int $sid, string $code): array
    {
        $notes = $this->notesOf($code);
        $out = [];
        $pays = DB::table('sm_payments as p')->join('sm_invoices as i', 'i.id', '=', 'p.invoice_id')->where('p.student_id', $sid)->orderByDesc('p.paid_at')->orderByDesc('p.id')->limit(3000)
            ->get(['p.id', 'p.receipt_code', 'p.amount', 'p.method', 'p.reference', 'p.payer_note', 'p.status', 'p.paid_at', 'p.created_at', 'p.reject_reason', 'i.id as invoice_id', 'i.code as invoice_code', 'i.title as invoice_title']);
        foreach ($pays as $p) {
            $k = 'p' . $p->id;
            $out[] = [
                'key' => $k, 'source' => 'payment', 'id' => (int) $p->id, 'kind' => 'fee', 'direction' => 'out', 'amount' => (int) $p->amount, 'method' => $p->method, 'method_label' => $this->methodLabel($p->method),
                'status' => $this->payStatus((string) $p->status), 'status_label' => self::STATUS_LABEL[$this->payStatus((string) $p->status)], 'title' => 'Nộp ' . $p->invoice_title,
                'subtitle' => $this->methodLabel($p->method) . ($p->reference ? ' · ' . $p->reference : ''), 'ref' => $p->receipt_code, 'invoice_id' => (int) $p->invoice_id, 'invoice_code' => $p->invoice_code,
                'at' => (string) ($p->paid_at ?: $p->created_at), 'reason' => $p->reject_reason, 'note' => $notes[$k]['note'] ?? null, 'starred' => $notes[$k]['starred'] ?? false,
            ];
        }
        $tx = DB::table('sm_wallet_tx')->where('student_code', $code)->orderByDesc('id')->limit(3000)->get();
        foreach ($tx as $t) {
            $kind = ['topup' => 'topup', 'pay_fee' => 'wallet_pay', 'refund' => 'refund'][$t->type] ?? 'other';
            $dir = $kind === 'wallet_pay' ? 'out' : ($kind === 'other' ? ((int) $t->amount < 0 ? 'out' : 'in') : 'in');
            $st = $this->walletStatus((string) $t->status);
            $k = 'w' . $t->id;
            $out[] = [
                'key' => $k, 'source' => 'wallet', 'id' => (int) $t->id, 'kind' => $kind, 'direction' => $dir, 'amount' => abs((int) $t->amount), 'method' => $t->method, 'method_label' => $this->methodLabel($t->method),
                'status' => $st, 'status_label' => self::STATUS_LABEL[$st], 'title' => $t->title ?: (self::KINDS[$kind] ?? 'Giao dịch ví'), 'subtitle' => $this->methodLabel($t->method) . ' · Ví học phí',
                'ref' => $t->gateway_ref, 'invoice_id' => null, 'invoice_code' => null, 'at' => (string) $t->created_at, 'reason' => null, 'note' => $notes[$k]['note'] ?? null, 'starred' => $notes[$k]['starred'] ?? false,
            ];
        }
        usort($out, fn ($a, $b) => [$b['at'], $b['id']] <=> [$a['at'], $a['id']]);
        return $out;
    }

    private function balance(string $code): int
    {
        return (int) (DB::table('sm_wallets')->where('student_code', $code)->value('balance') ?? 0);
    }

    private function delta(array $r): int
    {
        return $r['direction'] === 'in' ? $r['amount'] : -$r['amount'];
    }

    /* ===================================================================
     *  TỔNG QUAN
     * =================================================================== */

    public function overview(int $sid, string $code, ?string $end = null): array
    {
        $rows = $this->rows($sid, $code);
        $sum = fn (callable $f) => array_sum(array_map(fn ($r) => $f($r) ? $r['amount'] : 0, $rows));
        $cnt = fn (callable $f) => count(array_filter($rows, $f));
        $fee = fn ($r) => $r['source'] === 'payment';

        // Cửa sổ 12 tháng của biểu đồ: mặc định kết thúc ở tháng hiện tại; nếu giao dịch gần nhất đã cũ hơn 12 tháng thì kết thúc ở tháng đó để luôn có số liệu.
        $okMonths = array_map(fn ($r) => substr($r['at'], 0, 7), array_filter($rows, fn ($r) => $r['status'] === 'success'));
        $latest = $okMonths ? max($okMonths) : null;
        $earliest = $okMonths ? min($okMonths) : null;
        $curMonth = Carbon::today()->format('Y-m');
        $endMonth = $end ?: (($latest && $latest < Carbon::today()->startOfMonth()->subMonths(11)->format('Y-m')) ? $latest : $curMonth);
        if ($endMonth > $curMonth) {
            $endMonth = $curMonth;
        }
        $endDate = Carbon::createFromFormat('Y-m-d', $endMonth . '-01')->startOfMonth();
        $months = [];
        for ($i = 11; $i >= 0; $i--) {
            $d = $endDate->copy()->subMonths($i);
            $months[$d->format('Y-m')] = ['month' => $d->format('m/Y'), 'fee' => 0, 'topup' => 0, 'spent' => 0];
        }
        $keys = array_keys($months);
        $range = ['from' => $keys[0], 'to' => $keys[11], 'end' => $endMonth, 'label' => $months[$keys[0]]['month'] . ' – ' . $months[$keys[11]]['month'], 'has_prev' => (bool) ($earliest && $earliest < $keys[0]), 'has_next' => $keys[11] < $curMonth];
        $byMethod = [];
        foreach ($rows as $r) {
            if ($r['status'] !== 'success') {
                continue;
            }
            $m = substr($r['at'], 0, 7);
            if (isset($months[$m])) {
                if ($r['source'] === 'payment') {
                    $months[$m]['fee'] += $r['amount'];
                } elseif ($r['direction'] === 'in') {
                    $months[$m]['topup'] += $r['amount'];
                } else {
                    $months[$m]['spent'] += $r['amount'];
                }
            }
            $byMethod[$r['method_label']] = ($byMethod[$r['method_label']] ?? 0) + $r['amount'];
        }
        arsort($byMethod);

        $inv = DB::table('sm_invoices as i')->leftJoin('sm_payments as p', 'p.invoice_id', '=', 'i.id')->where('i.student_id', $sid)->where('i.status', 'issued')->groupBy('i.id', 'i.code', 'i.title', 'i.due_date', 'i.total')
            ->selectRaw("i.id, i.code, i.title, i.due_date, i.total, COALESCE(SUM(CASE WHEN p.status = 'confirmed' THEN p.amount END), 0) AS paid, COALESCE(SUM(CASE WHEN p.status = 'pending' THEN p.amount END), 0) AS pending")
            ->orderBy('i.due_date')->get();
        $today = Carbon::today();
        $due = [];
        $billed = 0;
        $paid = 0;
        $overdueAmt = 0;
        foreach ($inv as $i) {
            $billed += (int) $i->total;
            $paid += (int) $i->paid;
            $remain = (int) $i->total - (int) $i->paid;
            if ($remain <= 0) {
                continue;
            }
            $days = (int) $today->diffInDays(Carbon::parse($i->due_date), false);
            // Khoản đã gửi và đang chờ kế toán xác nhận phủ hết số còn nợ thì không tính là quá hạn.
            $awaiting = (int) $i->pending >= $remain;
            $isLate = $days < 0 && !$awaiting;
            if ($isLate) {
                $overdueAmt += max(0, $remain - (int) $i->pending);
            }
            $due[] = ['id' => (int) $i->id, 'code' => $i->code, 'title' => $i->title, 'due_date' => $i->due_date, 'total' => (int) $i->total, 'paid' => (int) $i->paid, 'pending' => (int) $i->pending, 'remaining' => $remain, 'days_left' => $days, 'overdue' => $isLate, 'awaiting' => $awaiting];
        }

        return [
            'student' => ['id' => $sid, 'code' => $code], 'balance' => $this->balance($code),
            'fee' => ['paid' => $sum(fn ($r) => $fee($r) && $r['status'] === 'success'), 'pending_amount' => $sum(fn ($r) => $fee($r) && $r['status'] === 'pending'), 'pending_count' => $cnt(fn ($r) => $fee($r) && $r['status'] === 'pending'),
                'rejected_count' => $cnt(fn ($r) => $fee($r) && $r['status'] === 'failed'), 'billed' => $billed, 'outstanding' => max(0, $billed - $paid), 'overdue' => $overdueAmt, 'overdue_count' => count(array_filter($due, fn ($d) => $d['overdue']))],
            'wallet' => ['topup' => $sum(fn ($r) => $r['source'] === 'wallet' && $r['kind'] === 'topup' && $r['status'] === 'success'), 'spent' => $sum(fn ($r) => $r['kind'] === 'wallet_pay' && $r['status'] === 'success'),
                'refund' => $sum(fn ($r) => $r['kind'] === 'refund' && $r['status'] === 'success'), 'pending_topup' => $cnt(fn ($r) => $r['kind'] === 'topup' && $r['status'] === 'pending')],
            'total_count' => count($rows), 'starred_count' => $cnt(fn ($r) => $r['starred']),
            'months' => array_values($months), 'range' => $range, 'by_method' => array_map(fn ($k, $v) => ['method' => $k, 'amount' => $v], array_keys($byMethod), $byMethod), 'due' => $due, 'recent' => array_slice($rows, 0, 6),
        ];
    }

    /* ===================================================================
     *  DANH SÁCH
     * =================================================================== */

    public function list(int $sid, string $code, array $f): array
    {
        $rows = $this->rows($sid, $code);
        $q = mb_strtolower(trim((string) ($f['q'] ?? '')));
        $from = !empty($f['from']) ? (string) $f['from'] : null;
        $to = !empty($f['to']) ? (string) $f['to'] . ' 23:59:59' : null;
        $rows = array_values(array_filter($rows, function ($r) use ($f, $q, $from, $to) {
            if (!empty($f['kind']) && $r['kind'] !== $f['kind']) {
                return false;
            }
            if (!empty($f['status']) && $r['status'] !== $f['status']) {
                return false;
            }
            if (!empty($f['method']) && $r['method'] !== $f['method']) {
                return false;
            }
            if (!empty($f['starred']) && !$r['starred']) {
                return false;
            }
            if ($from && $r['at'] < $from) {
                return false;
            }
            if ($to && $r['at'] > $to) {
                return false;
            }
            if (isset($f['min']) && $f['min'] !== '' && $r['amount'] < (int) $f['min']) {
                return false;
            }
            if (isset($f['max']) && $f['max'] !== '' && $r['amount'] > (int) $f['max']) {
                return false;
            }
            if ($q !== '' && !str_contains(mb_strtolower($r['title'] . ' ' . $r['ref'] . ' ' . $r['invoice_code'] . ' ' . $r['note'] . ' ' . $r['subtitle']), $q)) {
                return false;
            }
            return true;
        }));
        $sort = $f['sort'] ?? 'new';
        if ($sort === 'old') {
            $rows = array_reverse($rows);
        } elseif ($sort === 'amount_desc') {
            usort($rows, fn ($a, $b) => $b['amount'] <=> $a['amount']);
        } elseif ($sort === 'amount_asc') {
            usort($rows, fn ($a, $b) => $a['amount'] <=> $b['amount']);
        }
        $ok = array_filter($rows, fn ($r) => $r['status'] === 'success');
        $totals = ['in' => array_sum(array_map(fn ($r) => $r['direction'] === 'in' ? $r['amount'] : 0, $ok)), 'out' => array_sum(array_map(fn ($r) => $r['direction'] === 'out' ? $r['amount'] : 0, $ok)), 'count' => count($rows)];
        $all = !empty($f['all']);
        $per = $all ? 2000 : max(1, min(100, (int) ($f['per_page'] ?? 15)));
        $page = $all ? 1 : max(1, (int) ($f['page'] ?? 1));
        return ['rows' => array_slice($rows, ($page - 1) * $per, $per), 'meta' => ['total' => count($rows), 'page' => $page, 'per_page' => $per, 'last_page' => max(1, (int) ceil(count($rows) / $per))], 'totals' => $totals];
    }

    /** Tình trạng 40 giao dịch gần nhất: giao diện dùng để phát hiện giao dịch vừa được kế toán xác nhận/từ chối và báo cho học sinh. */
    public function pulse(int $sid, string $code): array
    {
        return ['items' => array_map(fn ($r) => ['key' => $r['key'], 'status' => $r['status'], 'status_label' => $r['status_label'], 'title' => $r['title'], 'amount' => $r['amount'], 'direction' => $r['direction']], array_slice($this->rows($sid, $code), 0, 40)), 'balance' => $this->balance($code)];
    }

    /* ===================================================================
     *  CHI TIẾT
     * =================================================================== */

    public function detail(int $sid, string $code, string $source, int $id): ?array
    {
        $rows = array_values(array_filter($this->rows($sid, $code), fn ($r) => $r['source'] === $source && $r['id'] === $id));
        if (!$rows) {
            return null;
        }
        $r = $rows[0];
        $timeline = [['at' => $r['at'], 'text' => $r['source'] === 'payment' ? 'Em gửi giao dịch nộp học phí' : 'Giao dịch được tạo', 'actor' => 'Em']];
        $actions = ['can_cancel' => false, 'can_print' => false, 'continue_url' => null, 'invoice_url' => null];
        $invoice = null;
        $student = DB::table('sm_students')->where('id', $sid)->first(['code', 'full_name']);

        if ($source === 'payment') {
            $p = DB::table('sm_payments')->where('id', $id)->where('student_id', $sid)->first();
            foreach (DB::table('sm_payment_log')->where('payment_id', $id)->orderBy('id')->get() as $l) {
                $timeline[] = ['at' => (string) $l->created_at, 'text' => trim($l->action . ($l->detail ? ': ' . $l->detail : '')), 'actor' => $l->actor];
            }
            if ($p && $p->status === 'confirmed' && $p->confirmed_at) {
                $timeline[] = ['at' => (string) $p->confirmed_at, 'text' => 'Kế toán xác nhận đã nhận tiền', 'actor' => $p->confirmed_by];
            }
            if ($p && $p->status === 'rejected') {
                $timeline[] = ['at' => (string) ($p->confirmed_at ?: $p->paid_at), 'text' => 'Kế toán từ chối' . ($p->reject_reason ? ': ' . $p->reject_reason : ''), 'actor' => $p->confirmed_by];
            }
            $i = DB::table('sm_invoices')->where('id', $r['invoice_id'])->first();
            if ($i) {
                $paid = (int) DB::table('sm_payments')->where('invoice_id', $i->id)->where('status', 'confirmed')->sum('amount');
                $invoice = ['id' => (int) $i->id, 'code' => $i->code, 'title' => $i->title, 'total' => (int) $i->total, 'paid' => $paid, 'remaining' => max(0, (int) $i->total - $paid), 'due_date' => $i->due_date];
                $actions['invoice_url'] = '/student/fees/' . $i->id;
                if ($invoice['remaining'] > 0 && in_array($r['status'], ['failed', 'cancelled', 'pending'], true)) {
                    $actions['continue_url'] = '/student/fees/' . $i->id . '/pay';
                }
            }
            $actions['can_cancel'] = $r['status'] === 'pending';
            $actions['can_print'] = $r['status'] === 'success';
        } else {
            if ($r['status'] === 'success') {
                $timeline[] = ['at' => $r['at'], 'text' => 'Giao dịch thành công, số dư ví đã được cập nhật', 'actor' => 'Hệ thống'];
            } elseif ($r['status'] === 'failed') {
                $timeline[] = ['at' => $r['at'], 'text' => 'Cổng thanh toán báo không thành công', 'actor' => 'Hệ thống'];
            } elseif ($r['status'] === 'pending') {
                $timeline[] = ['at' => $r['at'], 'text' => 'Đang chờ cổng thanh toán xác nhận', 'actor' => 'Hệ thống'];
            }
            if ($r['kind'] === 'topup' && in_array($r['status'], ['pending', 'failed', 'cancelled'], true)) {
                $actions['continue_url'] = '/student/fees/wallet';
            }
        }
        usort($timeline, fn ($a, $b) => strcmp((string) $a['at'], (string) $b['at']));
        return ['item' => $r, 'invoice' => $invoice, 'timeline' => $timeline, 'actions' => $actions, 'student' => ['code' => $student->code ?? $code, 'name' => $student->full_name ?? ''], 'balance' => $this->balance($code)];
    }

    /* ===================================================================
     *  GHI CHÚ / GẮN SAO
     * =================================================================== */

    public function setNote(int $sid, string $code, string $source, int $id, ?string $note, ?bool $starred): array
    {
        $own = $source === 'payment' ? DB::table('sm_payments')->where('id', $id)->where('student_id', $sid)->exists() : DB::table('sm_wallet_tx')->where('id', $id)->where('student_code', $code)->exists();
        if (!$own) {
            throw new DomainException('Không tìm thấy giao dịch của em.');
        }
        $src = $source === 'payment' ? 'p' : 'w';
        $cur = DB::table('sm_ledger_notes')->where('student_code', $code)->where('src', $src)->where('ref_id', $id)->first();
        $newNote = $note === null ? ($cur->note ?? null) : (trim($note) === '' ? null : mb_substr(trim($note), 0, 500));
        $newStar = $starred === null ? (bool) ($cur->starred ?? false) : $starred;
        if ($newNote === null && !$newStar) {
            DB::table('sm_ledger_notes')->where('student_code', $code)->where('src', $src)->where('ref_id', $id)->delete();
        } else {
            DB::table('sm_ledger_notes')->updateOrInsert(['student_code' => $code, 'src' => $src, 'ref_id' => $id], ['note' => $newNote, 'starred' => $newStar ? 1 : 0, 'updated_at' => DB::raw('NOW()')]);
        }
        return ['note' => $newNote, 'starred' => $newStar];
    }

    /* ===================================================================
     *  SAO KÊ (có số dư ví sau từng giao dịch)
     * =================================================================== */

    public function statement(int $sid, string $code, ?string $from, ?string $to): array
    {
        $rows = $this->rows($sid, $code);
        $current = $this->balance($code);
        // Số dư ví sau mỗi giao dịch ví thành công: đi ngược từ số dư hiện tại.
        $after = [];
        $run = $current;
        foreach ($rows as $r) {
            if ($r['source'] === 'wallet' && $r['status'] === 'success') {
                $after[$r['key']] = $run;
                $run -= $this->delta($r);
            }
        }
        $f = $from ? $from . ' 00:00:00' : '0000-00-00 00:00:00';
        $t = $to ? $to . ' 23:59:59' : '9999-12-31 23:59:59';
        $inRange = array_values(array_filter($rows, fn ($r) => $r['at'] >= $f && $r['at'] <= $t));
        $inRange = array_reverse($inRange);
        $netAfterTo = 0;
        $netInRange = 0;
        foreach ($rows as $r) {
            if ($r['source'] !== 'wallet' || $r['status'] !== 'success') {
                continue;
            }
            if ($r['at'] > $t) {
                $netAfterTo += $this->delta($r);
            } elseif ($r['at'] >= $f) {
                $netInRange += $this->delta($r);
            }
        }
        $closing = $current - $netAfterTo;
        $ok = array_filter($inRange, fn ($r) => $r['status'] === 'success');
        $feePaid = array_sum(array_map(fn ($r) => $r['source'] === 'payment' ? $r['amount'] : 0, $ok));
        $student = DB::table('sm_students')->where('id', $sid)->first(['code', 'full_name']);
        return [
            'student' => ['code' => $student->code ?? $code, 'name' => $student->full_name ?? ''], 'from' => $from, 'to' => $to, 'opening_balance' => $closing - $netInRange, 'closing_balance' => $closing,
            'wallet_in' => array_sum(array_map(fn ($r) => $r['source'] === 'wallet' && $r['direction'] === 'in' ? $r['amount'] : 0, $ok)), 'wallet_out' => array_sum(array_map(fn ($r) => $r['source'] === 'wallet' && $r['direction'] === 'out' ? $r['amount'] : 0, $ok)),
            'fee_paid' => $feePaid, 'rows' => array_map(fn ($r) => $r + ['balance_after' => $after[$r['key']] ?? null], $inRange), 'generated_at' => date('Y-m-d H:i:s'),
        ];
    }
}
