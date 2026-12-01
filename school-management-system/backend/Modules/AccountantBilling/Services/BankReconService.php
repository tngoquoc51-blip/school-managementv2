<?php

namespace Modules\AccountantBilling\Services;

use Carbon\Carbon;
use Illuminate\Support\Facades\DB;
use Modules\AccountantBilling\Services\FinanceService as F;

/**
 * Nghiệp vụ ĐỐI SOÁT NGÂN HÀNG.
 *
 *  - Dòng sao kê TIỀN VÀO (credit)  ↔ phiếu thu sm_payments (chuyển khoản)
 *  - Dòng sao kê TIỀN RA  (debit)   ↔ yêu cầu hoàn trả sm_refunds đã chi bằng chuyển khoản
 *  - Phiếu thu đã đối soát được ghi vào bảng sẵn có sm_payment_recon
 */
class BankReconService
{
    public const LINE_STATUS = ['unmatched' => 'Chưa khớp', 'matched' => 'Đã khớp', 'ignored' => 'Bỏ qua'];

    public const ACTIONS = [
        'import' => 'Nhập sao kê', 'auto' => 'Tự động khớp', 'match' => 'Khớp thủ công', 'unmatch' => 'Hủy khớp',
        'ignore' => 'Bỏ qua dòng', 'restore' => 'Khôi phục dòng', 'close' => 'Chốt đối soát', 'reopen' => 'Mở lại đợt',
        'delete' => 'Xóa đợt', 'mark' => 'Đánh dấu đã đối soát', 'unmark' => 'Bỏ đánh dấu',
    ];

    /** Phương thức thanh toán được xem là "qua ngân hàng". */
    public const BANK_METHODS = ['bank_transfer'];

    public static function log(?int $statementId, ?int $lineId, string $action, ?string $detail, string $actor): void
    {
        DB::table('sm_bank_logs')->insert([
            'statement_id' => $statementId, 'line_id' => $lineId, 'action' => $action,
            'detail' => $detail ? mb_substr($detail, 0, 500) : null, 'actor' => $actor,
            'created_at' => now()->format('Y-m-d H:i:s'),
        ]);
    }

    /** Chấp nhận dd/mm/yyyy, dd-mm-yyyy, yyyy-mm-dd (có hoặc không có giờ). */
    public static function parseDate(?string $s): ?string
    {
        $s = trim((string) $s);
        if ($s === '') {
            return null;
        }
        $s = preg_split('/[ T]/', $s)[0];
        try {
            if (preg_match('#^(\d{1,2})[/\-.](\d{1,2})[/\-.](\d{4})$#', $s, $m)) {
                return Carbon::createFromDate((int) $m[3], (int) $m[2], (int) $m[1])->toDateString();
            }
            if (preg_match('#^(\d{4})[/\-.](\d{1,2})[/\-.](\d{1,2})$#', $s, $m)) {
                return Carbon::createFromDate((int) $m[1], (int) $m[2], (int) $m[3])->toDateString();
            }
        } catch (\Throwable $e) {
            return null;
        }
        return null;
    }

    /** Lấy các mã nhận diện nằm trong nội dung chuyển khoản. */
    public static function tokens(?string $text): array
    {
        $t = mb_strtolower((string) $text);
        preg_match_all('/hs\d{6}/', $t, $stu);
        preg_match_all('/pt\d{8}/', $t, $rec);
        preg_match_all('/hd\d{4}-\d{5}/', $t, $inv);
        preg_match_all('/ht\d{8}/', $t, $ref);
        return ['student' => array_unique($stu[0]), 'receipt' => array_unique($rec[0]), 'invoice' => array_unique($inv[0]), 'refund' => array_unique($ref[0])];
    }

    // ------------------------------------------------------------------ truy vấn dùng chung

    /** Phiếu thu chưa gắn với dòng sao kê nào. */
    public static function paymentBase()
    {
        return DB::table('sm_payments as p')
            ->join('sm_invoices as v', 'v.id', '=', 'p.invoice_id')
            ->join('sm_students as s', 's.id', '=', 'p.student_id')
            ->leftJoin('sm_enrollments as e', function ($j) {
                $j->on('e.student_id', '=', 'p.student_id')->on('e.school_year_id', '=', 'v.school_year_id');
            })
            ->leftJoin('sm_classes as c', 'c.id', '=', 'e.class_id')
            ->leftJoin('sm_payment_recon as rc', 'rc.payment_id', '=', 'p.id')
            ->selectRaw('p.id, p.receipt_code, p.reference, p.amount, p.method, p.status, p.paid_at, v.id AS invoice_id, v.code AS invoice_code,
                         s.id AS student_id, s.code AS student_code, s.full_name AS student_name, c.name AS class_name,
                         rc.reconciled_by, rc.reconciled_at, rc.note AS recon_note');
    }

    public static function freePayments()
    {
        return self::paymentBase()->whereIn('p.status', ['confirmed', 'pending'])
            ->whereNotExists(function ($q) {
                $q->select(DB::raw(1))->from('sm_bank_lines as l')->whereColumn('l.payment_id', 'p.id')->where('l.status', 'matched');
            });
    }

    public static function refundBase()
    {
        return DB::table('sm_refunds as r')
            ->join('sm_students as s', 's.id', '=', 'r.student_id')
            ->selectRaw('r.id, r.code, r.amount, r.method, r.status, r.paid_at, r.paid_reference, r.bank_name, r.bank_account,
                         s.id AS student_id, s.code AS student_code, s.full_name AS student_name');
    }

    public static function freeRefunds()
    {
        return self::refundBase()->where('r.status', 'paid')->where('r.method', 'bank_transfer')
            ->whereNotExists(function ($q) {
                $q->select(DB::raw(1))->from('sm_bank_lines as l')->whereColumn('l.refund_id', 'r.id')->where('l.status', 'matched');
            });
    }

    public static function castPayment(object $p): array
    {
        return [
            'id' => (int) $p->id, 'receipt_code' => $p->receipt_code, 'reference' => $p->reference, 'amount' => (int) $p->amount,
            'method' => $p->method, 'status' => $p->status, 'paid_at' => $p->paid_at,
            'invoice_id' => (int) $p->invoice_id, 'invoice_code' => $p->invoice_code,
            'student_id' => (int) $p->student_id, 'student_code' => $p->student_code, 'student_name' => $p->student_name, 'class_name' => $p->class_name,
            'reconciled' => ! empty($p->reconciled_at), 'reconciled_by' => $p->reconciled_by ?? null, 'reconciled_at' => $p->reconciled_at ?? null,
            'recon_note' => $p->recon_note ?? null,
        ];
    }

    public static function castRefund(object $r): array
    {
        return [
            'id' => (int) $r->id, 'code' => $r->code, 'amount' => (int) $r->amount, 'method' => $r->method, 'status' => $r->status,
            'paid_at' => $r->paid_at, 'paid_reference' => $r->paid_reference, 'bank_name' => $r->bank_name, 'bank_account' => $r->bank_account,
            'student_id' => (int) $r->student_id, 'student_code' => $r->student_code, 'student_name' => $r->student_name,
        ];
    }

    // ------------------------------------------------------------------ chấm điểm gợi ý

    private static function dayGap(?string $a, ?string $b): int
    {
        if (! $a || ! $b) {
            return 999;
        }
        return (int) abs(Carbon::parse(substr($a, 0, 10))->diffInDays(Carbon::parse(substr($b, 0, 10)), false));
    }

    /** Điểm + lý do khi ghép dòng sao kê (tiền vào) với phiếu thu. */
    public static function scorePayment(object $line, object $p): array
    {
        $amount = (int) $line->credit;
        $desc = mb_strtolower((string) $line->description);
        $ref = mb_strtolower(trim((string) $line->txn_ref));
        $score = 0;
        $why = [];
        $refHit = $ref !== '' && mb_strtolower(trim((string) $p->reference)) === $ref;
        $recHit = $desc !== '' && str_contains($desc, mb_strtolower($p->receipt_code));
        $invHit = $desc !== '' && str_contains($desc, mb_strtolower($p->invoice_code));
        $stuHit = $desc !== '' && str_contains($desc, mb_strtolower($p->student_code));
        $same = (int) $p->amount === $amount;
        if ($refHit) { $score += 60; $why[] = 'Trùng mã giao dịch'; }
        if ($same) { $score += 30; $why[] = 'Đúng số tiền'; } else { $why[] = 'Lệch tiền ' . F::vnd($amount - (int) $p->amount); }
        if ($recHit) { $score += 25; $why[] = 'Có mã phiếu thu'; }
        if ($invHit) { $score += 20; $why[] = 'Có mã hóa đơn'; }
        if ($stuHit) { $score += 20; $why[] = 'Có mã học sinh'; }
        $gap = self::dayGap($line->txn_date, $p->paid_at);
        if ($gap <= 1) { $score += 10; $why[] = 'Cùng ngày'; } elseif ($gap <= 3) { $score += 6; $why[] = "Cách {$gap} ngày"; } elseif ($gap <= 7) { $score += 3; $why[] = "Cách {$gap} ngày"; }
        $strong = $same && ($refHit || $recHit || (($invHit || $stuHit) && $gap <= 7));
        return ['score' => min($score, 100), 'why' => $why, 'strong' => $strong];
    }

    public static function scoreRefund(object $line, object $r): array
    {
        $amount = (int) $line->debit;
        $desc = mb_strtolower((string) $line->description);
        $ref = mb_strtolower(trim((string) $line->txn_ref));
        $score = 0;
        $why = [];
        $refHit = $ref !== '' && mb_strtolower(trim((string) $r->paid_reference)) === $ref;
        $codeHit = $desc !== '' && str_contains($desc, mb_strtolower($r->code));
        $stuHit = $desc !== '' && str_contains($desc, mb_strtolower($r->student_code));
        $same = (int) $r->amount === $amount;
        if ($refHit) { $score += 60; $why[] = 'Trùng mã giao dịch'; }
        if ($same) { $score += 30; $why[] = 'Đúng số tiền'; } else { $why[] = 'Lệch tiền ' . F::vnd($amount - (int) $r->amount); }
        if ($codeHit) { $score += 25; $why[] = 'Có mã hoàn trả'; }
        if ($stuHit) { $score += 20; $why[] = 'Có mã học sinh'; }
        $gap = self::dayGap($line->txn_date, $r->paid_at);
        if ($gap <= 1) { $score += 10; $why[] = 'Cùng ngày'; } elseif ($gap <= 3) { $score += 6; $why[] = "Cách {$gap} ngày"; } elseif ($gap <= 7) { $score += 3; $why[] = "Cách {$gap} ngày"; }
        $strong = $same && ($refHit || $codeHit || ($stuHit && $gap <= 7));
        return ['score' => min($score, 100), 'why' => $why, 'strong' => $strong];
    }

    /** Gợi ý ứng viên cho một dòng sao kê (dùng cho hộp thoại "Khớp thủ công"). */
    public static function candidates(object $line, ?string $q = null, int $limit = 15): array
    {
        $out = [];
        $q = trim((string) $q);

        if ((int) $line->credit > 0) {
            $tok = self::tokens($line->description);
            $query = self::freePaymentsForCandidates();
            $query->where(function ($w) use ($line, $tok, $q) {
                $w->where('p.amount', (int) $line->credit);
                if (trim((string) $line->txn_ref) !== '') {
                    $w->orWhere('p.reference', trim($line->txn_ref));
                }
                foreach ($tok['receipt'] as $x) { $w->orWhere('p.receipt_code', strtoupper($x)); }
                foreach ($tok['invoice'] as $x) { $w->orWhere('v.code', strtoupper($x)); }
                foreach ($tok['student'] as $x) { $w->orWhere('s.code', strtoupper($x)); }
                if ($q !== '') {
                    $like = '%' . $q . '%';
                    $w->orWhere('s.full_name', 'like', $like)->orWhere('s.code', 'like', $like)
                        ->orWhere('p.receipt_code', 'like', $like)->orWhere('p.reference', 'like', $like)->orWhere('v.code', 'like', $like);
                }
            });
            foreach ($query->orderByDesc('p.paid_at')->limit(120)->get() as $p) {
                $sc = self::scorePayment($line, $p);
                $out[] = ['kind' => 'payment', 'score' => $sc['score'], 'why' => $sc['why'], 'strong' => $sc['strong'],
                    'diff' => (int) $line->credit - (int) $p->amount, 'payment' => self::castPayment($p)];
            }
        } else {
            $query = self::freeRefunds();
            $query->where(function ($w) use ($line, $q) {
                $w->where('r.amount', (int) $line->debit);
                if (trim((string) $line->txn_ref) !== '') {
                    $w->orWhere('r.paid_reference', trim($line->txn_ref));
                }
                if ($q !== '') {
                    $like = '%' . $q . '%';
                    $w->orWhere('s.full_name', 'like', $like)->orWhere('s.code', 'like', $like)->orWhere('r.code', 'like', $like);
                }
            });
            foreach ($query->orderByDesc('r.paid_at')->limit(120)->get() as $r) {
                $sc = self::scoreRefund($line, $r);
                $out[] = ['kind' => 'refund', 'score' => $sc['score'], 'why' => $sc['why'], 'strong' => $sc['strong'],
                    'diff' => (int) $line->debit - (int) $r->amount, 'refund' => self::castRefund($r)];
            }
        }
        usort($out, fn ($a, $b) => $b['score'] <=> $a['score']);
        return array_slice($out, 0, $limit);
    }

    /** Phiếu thu ứng viên: chỉ phiếu chuyển khoản (hoặc tìm theo từ khóa thì mọi hình thức), chưa khớp dòng nào. */
    private static function freePaymentsForCandidates()
    {
        return self::freePayments();
    }

    // ------------------------------------------------------------------ tự động khớp

    /**
     * Tự động khớp các dòng chưa khớp của một đợt. Chỉ khớp khi CHẮC CHẮN:
     * đúng số tiền và (trùng mã giao dịch | có mã phiếu thu | có mã hóa đơn/học sinh trong 7 ngày) và chỉ có đúng 1 ứng viên.
     */
    public static function autoMatch(int $statementId, string $actor): array
    {
        $lines = DB::table('sm_bank_lines')->where('statement_id', $statementId)->where('status', 'unmatched')->orderBy('id')->get();
        if ($lines->isEmpty()) {
            return ['checked' => 0, 'matched' => 0, 'payments' => 0, 'refunds' => 0, 'skipped' => 0];
        }

        // nạp sẵn "kho" ứng viên để khỏi truy vấn từng dòng
        $pay = self::freePayments()->whereIn('p.method', self::BANK_METHODS)->get();
        $payByAmount = $payByRef = $payByReceipt = [];
        foreach ($pay as $p) {
            $payByAmount[(int) $p->amount][] = $p;
            if (trim((string) $p->reference) !== '') { $payByRef[mb_strtolower(trim($p->reference))][] = $p; }
            $payByReceipt[mb_strtolower($p->receipt_code)][] = $p;
        }
        $ref = self::freeRefunds()->get();
        $refByAmount = [];
        foreach ($ref as $r) { $refByAmount[(int) $r->amount][] = $r; }

        $taken = [];
        $takenRef = [];
        $nPay = $nRef = $skip = 0;
        $now = now()->format('Y-m-d H:i:s');

        foreach ($lines as $line) {
            if ((int) $line->credit > 0) {
                $pool = $payByAmount[(int) $line->credit] ?? [];
                $cand = [];
                foreach ($pool as $p) {
                    if (isset($taken[$p->id])) { continue; }
                    $sc = self::scorePayment($line, $p);
                    if ($sc['strong']) { $cand[] = [$p, $sc]; }
                }
                if (count($cand) === 1) {
                    [$p, $sc] = $cand[0];
                    DB::table('sm_bank_lines')->where('id', $line->id)->where('status', 'unmatched')->update([
                        'status' => 'matched', 'payment_id' => $p->id, 'match_type' => 'auto', 'diff_amount' => 0,
                        'match_note' => 'Tự động: ' . implode(', ', array_slice($sc['why'], 0, 3)), 'matched_by' => $actor, 'matched_at' => $now,
                    ]);
                    $taken[$p->id] = true;
                    if ($p->status === 'confirmed') { self::markRecon((int) $p->id, $actor, 'Khớp sao kê (tự động) dòng #' . $line->id); }
                    $nPay++;
                } else {
                    $skip++;
                }
            } elseif ((int) $line->debit > 0) {
                $cand = [];
                foreach ($refByAmount[(int) $line->debit] ?? [] as $r) {
                    if (isset($takenRef[$r->id])) { continue; }
                    $sc = self::scoreRefund($line, $r);
                    if ($sc['strong']) { $cand[] = [$r, $sc]; }
                }
                if (count($cand) === 1) {
                    [$r, $sc] = $cand[0];
                    DB::table('sm_bank_lines')->where('id', $line->id)->where('status', 'unmatched')->update([
                        'status' => 'matched', 'refund_id' => $r->id, 'match_type' => 'auto', 'diff_amount' => 0,
                        'match_note' => 'Tự động: ' . implode(', ', array_slice($sc['why'], 0, 3)), 'matched_by' => $actor, 'matched_at' => $now,
                    ]);
                    $takenRef[$r->id] = true;
                    $nRef++;
                } else {
                    $skip++;
                }
            } else {
                $skip++;
            }
        }
        $matched = $nPay + $nRef;
        self::log($statementId, null, 'auto', "Tự động khớp: {$matched}/{$lines->count()} dòng ({$nPay} thu, {$nRef} hoàn trả), còn {$skip} dòng cần xử lý tay", $actor);
        return ['checked' => $lines->count(), 'matched' => $matched, 'payments' => $nPay, 'refunds' => $nRef, 'skipped' => $skip];
    }

    // ------------------------------------------------------------------ đánh dấu đối soát phiếu thu

    public static function markRecon(int $paymentId, string $actor, ?string $note): void
    {
        $row = ['reconciled_by' => mb_substr($actor, 0, 80), 'reconciled_at' => now()->format('Y-m-d H:i:s'), 'note' => $note ? mb_substr($note, 0, 200) : null];
        if (DB::table('sm_payment_recon')->where('payment_id', $paymentId)->exists()) {
            DB::table('sm_payment_recon')->where('payment_id', $paymentId)->update($row);
        } else {
            DB::table('sm_payment_recon')->insert(['payment_id' => $paymentId] + $row);
        }
    }

    /** Bỏ đánh dấu — chỉ khi dấu đó do việc khớp sao kê tạo ra (không xóa dấu đối chiếu thủ công). */
    public static function unmarkReconIfFromBank(int $paymentId): void
    {
        DB::table('sm_payment_recon')->where('payment_id', $paymentId)->where('note', 'like', 'Khớp sao kê%')->delete();
    }

    // ------------------------------------------------------------------ thống kê

    public static function statementSummary(int $statementId): array
    {
        $r = DB::table('sm_bank_lines')->where('statement_id', $statementId)->selectRaw(
            "COUNT(*) AS n_lines,
             COALESCE(SUM(credit),0) AS credit, COALESCE(SUM(debit),0) AS debit,
             SUM(status='matched') AS matched, SUM(status='unmatched') AS unmatched, SUM(status='ignored') AS ignored,
             COALESCE(SUM(CASE WHEN status='matched' THEN credit ELSE 0 END),0) AS credit_matched,
             COALESCE(SUM(CASE WHEN status='unmatched' THEN credit ELSE 0 END),0) AS credit_unmatched,
             COALESCE(SUM(CASE WHEN status='matched' THEN debit ELSE 0 END),0) AS debit_matched,
             COALESCE(SUM(CASE WHEN status='unmatched' THEN debit ELSE 0 END),0) AS debit_unmatched,
             COALESCE(SUM(CASE WHEN status='matched' THEN diff_amount ELSE 0 END),0) AS diff_total,
             SUM(status='matched' AND diff_amount <> 0) AS diff_lines"
        )->first();
        $lines = (int) $r->n_lines;
        $handled = (int) $r->matched + (int) $r->ignored;
        return [
            'lines' => $lines, 'credit' => (int) $r->credit, 'debit' => (int) $r->debit,
            'matched' => (int) $r->matched, 'unmatched' => (int) $r->unmatched, 'ignored' => (int) $r->ignored,
            'credit_matched' => (int) $r->credit_matched, 'credit_unmatched' => (int) $r->credit_unmatched,
            'debit_matched' => (int) $r->debit_matched, 'debit_unmatched' => (int) $r->debit_unmatched,
            'diff_total' => (int) $r->diff_total, 'diff_lines' => (int) $r->diff_lines,
            'rate' => $lines > 0 ? round($handled * 100 / $lines, 1) : 0.0,
        ];
    }

    public static function castLine(object $r): array
    {
        $payment = $r->payment_id ? [
            'id' => (int) $r->payment_id, 'receipt_code' => $r->p_receipt, 'amount' => (int) $r->p_amount, 'status' => $r->p_status,
            'student_id' => (int) $r->p_student_id, 'student_code' => $r->p_student_code, 'student_name' => $r->p_student_name,
            'class_name' => $r->p_class, 'invoice_code' => $r->p_invoice,
        ] : null;
        $refund = $r->refund_id ? [
            'id' => (int) $r->refund_id, 'code' => $r->rf_code, 'amount' => (int) $r->rf_amount,
            'student_id' => (int) $r->rf_student_id, 'student_code' => $r->rf_student_code, 'student_name' => $r->rf_student_name,
        ] : null;
        return [
            'id' => (int) $r->id, 'statement_id' => (int) $r->statement_id, 'statement_code' => $r->statement_code, 'statement_status' => $r->statement_status,
            'txn_date' => $r->txn_date, 'txn_ref' => $r->txn_ref, 'description' => $r->description,
            'credit' => (int) $r->credit, 'debit' => (int) $r->debit, 'balance' => $r->balance === null ? null : (int) $r->balance,
            'direction' => (int) $r->credit > 0 ? 'credit' : 'debit',
            'status' => $r->status, 'match_type' => $r->match_type, 'diff_amount' => (int) $r->diff_amount, 'match_note' => $r->match_note,
            'matched_by' => $r->matched_by, 'matched_at' => $r->matched_at, 'ignore_reason' => $r->ignore_reason,
            'payment' => $payment, 'refund' => $refund,
        ];
    }

    public static function lineQuery()
    {
        return DB::table('sm_bank_lines as l')
            ->join('sm_bank_statements as st', 'st.id', '=', 'l.statement_id')
            ->leftJoin('sm_payments as p', 'p.id', '=', 'l.payment_id')
            ->leftJoin('sm_invoices as v', 'v.id', '=', 'p.invoice_id')
            ->leftJoin('sm_students as ps', 'ps.id', '=', 'p.student_id')
            ->leftJoin('sm_enrollments as e', function ($j) {
                $j->on('e.student_id', '=', 'p.student_id')->on('e.school_year_id', '=', 'v.school_year_id');
            })
            ->leftJoin('sm_classes as c', 'c.id', '=', 'e.class_id')
            ->leftJoin('sm_refunds as rf', 'rf.id', '=', 'l.refund_id')
            ->leftJoin('sm_students as rs', 'rs.id', '=', 'rf.student_id')
            ->selectRaw('l.*, st.code AS statement_code, st.status AS statement_status,
                         p.receipt_code AS p_receipt, p.amount AS p_amount, p.status AS p_status, ps.id AS p_student_id, ps.code AS p_student_code,
                         ps.full_name AS p_student_name, c.name AS p_class, v.code AS p_invoice,
                         rf.code AS rf_code, rf.amount AS rf_amount, rs.id AS rf_student_id, rs.code AS rf_student_code, rs.full_name AS rf_student_name');
    }
}
