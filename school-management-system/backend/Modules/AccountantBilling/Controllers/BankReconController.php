<?php

namespace Modules\AccountantBilling\Controllers;

use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Modules\AccountantBilling\Middleware\FinanceStaffAuth;
use Modules\AccountantBilling\Services\BankReconService as B;
use Modules\AccountantBilling\Services\FinanceService as F;

/** API "Ngân hàng đối soát" – /api/v1/accountantbilling/bank/... */
class BankReconController extends BaseController
{
    // ------------------------------------------------------------------ tổng quan

    public function overview(Request $req)
    {
        $today = F::today();
        $stm = DB::table('sm_bank_statements')->selectRaw("COUNT(*) AS total, SUM(status='open') AS open_n, SUM(status='closed') AS closed_n")->first();
        $ln = DB::table('sm_bank_lines')->selectRaw(
            "COUNT(*) AS n_lines, SUM(status='unmatched') AS unmatched, SUM(status='matched') AS matched, SUM(status='ignored') AS ignored,
             COALESCE(SUM(CASE WHEN status='unmatched' THEN credit ELSE 0 END),0) AS credit_unmatched,
             COALESCE(SUM(CASE WHEN status='unmatched' THEN debit ELSE 0 END),0) AS debit_unmatched,
             COALESCE(SUM(CASE WHEN status='matched' AND diff_amount<>0 THEN 1 ELSE 0 END),0) AS diff_lines"
        )->first();
        $monthStart = substr($today, 0, 8) . '01';
        $credit = (int) DB::table('sm_bank_lines')->where('txn_date', '>=', $monthStart)->sum('credit');

        // phiếu thu chuyển khoản đã xác nhận nhưng chưa có trên sao kê và chưa đối chiếu tay (90 ngày)
        $miss = B::freePayments()->whereIn('p.method', B::BANK_METHODS)->where('p.status', 'confirmed')
            ->whereNull('rc.payment_id')->where('p.paid_at', '>=', now()->subDays(90)->format('Y-m-d H:i:s'));
        $missCount = (clone $miss)->count();
        $missAmount = (int) (clone $miss)->sum('p.amount');
        $pending = (int) DB::table('sm_payments')->whereIn('method', B::BANK_METHODS)->where('status', 'pending')->count();

        // biểu đồ 14 ngày gần nhất
        $days = [];
        for ($i = 13; $i >= 0; $i--) {
            $d = now()->subDays($i);
            $days[$d->toDateString()] = ['date' => $d->toDateString(), 'label' => $d->format('d/m'), 'credit' => 0, 'matched' => 0];
        }
        $rows = DB::table('sm_bank_lines')->where('txn_date', '>=', array_key_first($days))
            ->groupBy('txn_date')->selectRaw("txn_date AS d, SUM(credit) AS c, SUM(CASE WHEN status='matched' THEN credit ELSE 0 END) AS m")->get();
        foreach ($rows as $r) {
            if (isset($days[$r->d])) { $days[$r->d]['credit'] = (int) $r->c; $days[$r->d]['matched'] = (int) $r->m; }
        }

        $recent = DB::table('sm_bank_statements')->orderByDesc('id')->limit(5)->get()->map(fn ($s) => $this->castStatement($s, true))->all();
        $handled = (int) $ln->matched + (int) $ln->ignored;
        return $this->ok([
            'statements' => ['total' => (int) $stm->total, 'open' => (int) $stm->open_n, 'closed' => (int) $stm->closed_n],
            'lines' => [
                'total' => (int) $ln->n_lines, 'unmatched' => (int) $ln->unmatched, 'matched' => (int) $ln->matched, 'ignored' => (int) $ln->ignored,
                'credit_unmatched' => (int) $ln->credit_unmatched, 'debit_unmatched' => (int) $ln->debit_unmatched, 'diff_lines' => (int) $ln->diff_lines,
                'rate' => (int) $ln->n_lines > 0 ? round($handled * 100 / (int) $ln->n_lines, 1) : 0.0,
            ],
            'credit_month' => $credit,
            'payments_missing' => ['count' => $missCount, 'amount' => $missAmount],
            'payments_pending' => $pending,
            'daily' => array_values($days),
            'recent' => $recent,
        ]);
    }

    // ------------------------------------------------------------------ đợt sao kê

    private function castStatement(object $s, bool $withSummary = false): array
    {
        $o = [
            'id' => (int) $s->id, 'code' => $s->code, 'bank_name' => $s->bank_name, 'account_no' => $s->account_no,
            'period_from' => $s->period_from, 'period_to' => $s->period_to,
            'closing_balance' => $s->closing_balance === null ? null : (int) $s->closing_balance, 'note' => $s->note, 'status' => $s->status,
            'imported_by' => $s->imported_by, 'imported_at' => $s->imported_at, 'closed_by' => $s->closed_by, 'closed_at' => $s->closed_at, 'close_note' => $s->close_note,
        ];
        if ($withSummary) {
            $o['summary'] = B::statementSummary((int) $s->id);
        }
        return $o;
    }

    public function statements(Request $req)
    {
        $q = DB::table('sm_bank_statements');
        if ($st = $req->query('status')) {
            $q->where('status', $st);
        }
        if ($k = trim((string) $req->query('q', ''))) {
            $q->where(function ($w) use ($k) {
                $w->where('code', 'like', "%$k%")->orWhere('bank_name', 'like', "%$k%")->orWhere('account_no', 'like', "%$k%")->orWhere('note', 'like', "%$k%");
            });
        }
        $items = $q->orderByDesc('id')->limit(200)->get()->map(fn ($s) => $this->castStatement($s, true))->all();
        return $this->ok($items);
    }

    public function statementShow(Request $req, int $id)
    {
        $s = DB::table('sm_bank_statements')->where('id', $id)->first();
        if (! $s) {
            return $this->fail('Không tìm thấy đợt sao kê.', 404);
        }
        $out = $this->castStatement($s, true);
        $from = $s->period_from ?: '1970-01-01';
        $to = $s->period_to ?: '2999-12-31';
        // phiếu thu chuyển khoản đã xác nhận trong kỳ nhưng không có dòng sao kê khớp
        $miss = B::freePayments()->whereIn('p.method', B::BANK_METHODS)->where('p.status', 'confirmed')->whereNull('rc.payment_id')
            ->whereBetween(DB::raw('DATE(p.paid_at)'), [$from, $to]);
        $out['payments_missing'] = ['count' => (clone $miss)->count(), 'amount' => (int) (clone $miss)->sum('p.amount')];
        $total = (int) DB::table('sm_payments as p')->whereIn('p.method', B::BANK_METHODS)->where('p.status', 'confirmed')
            ->whereBetween(DB::raw('DATE(p.paid_at)'), [$from, $to])->sum('p.amount');
        $out['payments_total'] = $total;
        $out['daily'] = DB::table('sm_bank_lines')->where('statement_id', $id)->groupBy('txn_date')->orderBy('txn_date')
            ->selectRaw("txn_date AS d, SUM(credit) AS c, SUM(debit) AS x, SUM(CASE WHEN status='matched' THEN credit ELSE 0 END) AS m")->get()
            ->map(fn ($r) => ['date' => $r->d, 'credit' => (int) $r->c, 'debit' => (int) $r->x, 'matched' => (int) $r->m])->all();
        return $this->ok($out);
    }

    /** Nhập sao kê: giao diện đọc file CSV rồi gửi từng dòng lên đây. */
    public function import(Request $req)
    {
        $d = $this->validated($req, [
            'bank_name' => 'required|string|max:120',
            'account_no' => 'nullable|string|max:40',
            'closing_balance' => 'nullable|numeric',
            'note' => 'nullable|string|max:255',
            'auto_match' => 'nullable|boolean',
            'rows' => 'required|array|min:1|max:5000',
            'rows.*.date' => 'required|string|max:30',
            'rows.*.ref' => 'nullable|string|max:80',
            'rows.*.description' => 'nullable|string|max:1000',
            'rows.*.credit' => 'nullable|numeric|min:0',
            'rows.*.debit' => 'nullable|numeric|min:0',
            'rows.*.balance' => 'nullable|numeric',
        ], ['rows.required' => 'File sao kê không có dòng nào.', 'rows.max' => 'Mỗi lần chỉ nhập tối đa 5.000 dòng.', 'bank_name.required' => 'Vui lòng nhập tên ngân hàng.']);
        $actor = $this->actor($req);
        $acc = trim((string) ($d['account_no'] ?? ''));

        $prepared = [];
        $errors = [];
        $seen = [];
        foreach ($d['rows'] as $i => $r) {
            $date = B::parseDate($r['date'] ?? '');
            $credit = (int) round((float) ($r['credit'] ?? 0));
            $debit = (int) round((float) ($r['debit'] ?? 0));
            if (! $date) { $errors[] = 'Dòng ' . ($i + 1) . ': ngày không hợp lệ "' . ($r['date'] ?? '') . '"'; continue; }
            if ($credit <= 0 && $debit <= 0) { $errors[] = 'Dòng ' . ($i + 1) . ': không có số tiền'; continue; }
            if ($credit > 0 && $debit > 0) { $errors[] = 'Dòng ' . ($i + 1) . ': vừa có tiền vào vừa có tiền ra'; continue; }
            $ref = trim((string) ($r['ref'] ?? ''));
            $desc = mb_substr(trim((string) ($r['description'] ?? '')), 0, 255);
            $bal = isset($r['balance']) && $r['balance'] !== '' ? (int) round((float) $r['balance']) : null;
            $base = implode('|', [$acc, $date, mb_strtolower($ref), $credit, $debit, mb_strtolower($desc), $bal ?? '']);
            $seen[$base] = ($seen[$base] ?? 0) + 1;
            $prepared[] = ['date' => $date, 'ref' => $ref !== '' ? $ref : null, 'desc' => $desc !== '' ? $desc : null, 'credit' => $credit, 'debit' => $debit,
                'balance' => $bal, 'hash' => sha1($base . '|' . $seen[$base])];
        }
        if (! $prepared) {
            $this->stop('Không có dòng hợp lệ nào để nhập. ' . ($errors[0] ?? ''));
        }

        $hashes = array_column($prepared, 'hash');
        $existing = [];
        foreach (array_chunk($hashes, 500) as $chunk) {
            foreach (DB::table('sm_bank_lines')->whereIn('line_hash', $chunk)->pluck('line_hash') as $h) { $existing[$h] = true; }
        }
        $fresh = array_values(array_filter($prepared, fn ($x) => ! isset($existing[$x['hash']])));
        $dup = count($prepared) - count($fresh);
        if (! $fresh) {
            $this->stop('Tất cả ' . count($prepared) . ' dòng đã được nhập trước đó, không có dòng mới.');
        }
        $dates = array_column($fresh, 'date');

        $result = DB::transaction(function () use ($d, $acc, $fresh, $dates, $actor) {
            $now = now();
            $sid = DB::table('sm_bank_statements')->insertGetId([
                'code' => 'TMP' . strtoupper(substr(sha1(uniqid('', true)), 0, 12)), 'bank_name' => trim($d['bank_name']), 'account_no' => $acc !== '' ? $acc : null,
                'period_from' => min($dates), 'period_to' => max($dates),
                'closing_balance' => isset($d['closing_balance']) ? (int) round((float) $d['closing_balance']) : null,
                'note' => $d['note'] ?? null, 'status' => 'open', 'imported_by' => $actor, 'imported_at' => $now->format('Y-m-d H:i:s'),
            ]);
            $code = 'SK' . $now->format('y') . str_pad((string) $sid, 6, '0', STR_PAD_LEFT);
            DB::table('sm_bank_statements')->where('id', $sid)->update(['code' => $code]);
            foreach (array_chunk($fresh, 300) as $chunk) {
                DB::table('sm_bank_lines')->insert(array_map(fn ($x) => [
                    'statement_id' => $sid, 'txn_date' => $x['date'], 'txn_ref' => $x['ref'], 'description' => $x['desc'],
                    'credit' => $x['credit'], 'debit' => $x['debit'], 'balance' => $x['balance'], 'line_hash' => $x['hash'], 'status' => 'unmatched',
                ], $chunk));
            }
            B::log($sid, null, 'import', 'Nhập ' . count($fresh) . ' dòng sao kê ' . trim($d['bank_name']) . ' (' . min($dates) . ' → ' . max($dates) . ')', $actor);
            return ['id' => $sid, 'code' => $code];
        });

        $auto = null;
        if (! empty($d['auto_match'])) {
            $auto = B::autoMatch((int) $result['id'], $actor);
        }
        return $this->ok($result + ['imported' => count($fresh), 'duplicates' => $dup, 'invalid' => count($errors), 'errors' => array_slice($errors, 0, 20), 'auto' => $auto],
            'Đã nhập ' . count($fresh) . ' dòng vào đợt ' . $result['code'], 201);
    }

    private function lockedStatement(int $id)
    {
        $s = DB::table('sm_bank_statements')->where('id', $id)->lockForUpdate()->first();
        if (! $s) {
            $this->stop('Không tìm thấy đợt sao kê.', 404);
        }
        return $s;
    }

    public function autoMatch(Request $req, int $id)
    {
        $actor = $this->actor($req);
        $res = DB::transaction(function () use ($id, $actor) {
            $s = $this->lockedStatement($id);
            if ($s->status !== 'open') {
                $this->stop('Đợt đối soát đã chốt, hãy mở lại trước khi khớp.');
            }
            return B::autoMatch($id, $actor);
        });
        $msg = $res['matched'] > 0 ? "Đã tự động khớp {$res['matched']} dòng" : 'Không có dòng nào đủ chắc chắn để tự động khớp';
        return $this->ok($res, $msg);
    }

    public function close(Request $req, int $id)
    {
        $d = $this->validated($req, ['note' => 'nullable|string|max:255', 'allow_unmatched' => 'nullable|boolean']);
        $actor = $this->actor($req);
        DB::transaction(function () use ($id, $d, $actor) {
            $s = $this->lockedStatement($id);
            if ($s->status !== 'open') {
                $this->stop('Đợt đối soát này đã được chốt.');
            }
            $un = (int) DB::table('sm_bank_lines')->where('statement_id', $id)->where('status', 'unmatched')->count();
            if ($un > 0) {
                if (empty($d['allow_unmatched'])) {
                    $this->stop("Còn {$un} dòng chưa khớp. Hãy khớp hoặc bỏ qua hết, hoặc tick \"Chốt dù còn dòng chưa khớp\" kèm ghi chú.");
                }
                if (mb_strlen(trim((string) ($d['note'] ?? ''))) < 3) {
                    $this->stop('Chốt khi còn dòng chưa khớp cần ghi chú lý do.');
                }
            }
            $now = now()->format('Y-m-d H:i:s');
            DB::table('sm_bank_statements')->where('id', $id)->update([
                'status' => 'closed', 'closed_by' => $actor, 'closed_at' => $now, 'close_note' => $d['note'] ?? null,
            ]);
            $paid = DB::table('sm_bank_lines as l')->join('sm_payments as p', 'p.id', '=', 'l.payment_id')
                ->where('l.statement_id', $id)->where('l.status', 'matched')->where('p.status', 'confirmed')->pluck('p.id');
            foreach ($paid as $pid) {
                B::markRecon((int) $pid, $actor, 'Khớp sao kê ' . $s->code . ' (đã chốt)');
            }
            B::log($id, null, 'close', 'Chốt đối soát ' . $s->code . ($un ? " (còn {$un} dòng chưa khớp)" : '') . ($d['note'] ?? '' ? ' - ' . $d['note'] : ''), $actor);
        });
        return $this->ok(null, 'Đã chốt đợt đối soát');
    }

    public function reopen(Request $req, int $id)
    {
        $staff = $this->staff($req);
        if (! in_array($staff->role, FinanceStaffAuth::APPROVE_ROLES, true)) {
            return $this->fail('Chỉ Ban giám hiệu hoặc quản trị mới được mở lại đợt đã chốt.', 403);
        }
        $d = $this->validated($req, ['reason' => 'required|string|min:3|max:255'], ['reason.required' => 'Vui lòng nhập lý do mở lại.']);
        $actor = $this->actor($req);
        DB::transaction(function () use ($id, $d, $actor) {
            $s = $this->lockedStatement($id);
            if ($s->status !== 'closed') {
                $this->stop('Đợt này đang mở.');
            }
            DB::table('sm_bank_statements')->where('id', $id)->update(['status' => 'open', 'closed_by' => null, 'closed_at' => null, 'close_note' => null]);
            B::log($id, null, 'reopen', 'Mở lại ' . $s->code . ' - ' . $d['reason'], $actor);
        });
        return $this->ok(null, 'Đã mở lại đợt đối soát');
    }

    public function destroy(Request $req, int $id)
    {
        $actor = $this->actor($req);
        DB::transaction(function () use ($id, $actor) {
            $s = $this->lockedStatement($id);
            if ($s->status !== 'open') {
                $this->stop('Chỉ xóa được đợt chưa chốt.');
            }
            $pids = DB::table('sm_bank_lines')->where('statement_id', $id)->whereNotNull('payment_id')->where('status', 'matched')->pluck('payment_id');
            foreach ($pids as $pid) { B::unmarkReconIfFromBank((int) $pid); }
            $n = DB::table('sm_bank_lines')->where('statement_id', $id)->delete();
            DB::table('sm_bank_statements')->where('id', $id)->delete();
            B::log($id, null, 'delete', "Xóa đợt {$s->code} cùng {$n} dòng", $actor);
        });
        return $this->ok(null, 'Đã xóa đợt sao kê');
    }

    // ------------------------------------------------------------------ dòng sao kê

    private function scopedLines(Request $req)
    {
        $q = B::lineQuery();
        if ($sid = (int) $req->query('statement_id', 0)) {
            $q->where('l.statement_id', $sid);
        }
        if ($st = $req->query('status')) {
            $q->where('l.status', $st);
        }
        if ($dir = $req->query('direction')) {
            $dir === 'credit' ? $q->where('l.credit', '>', 0) : $q->where('l.debit', '>', 0);
        }
        if ($f = $req->query('from')) { $q->where('l.txn_date', '>=', $f); }
        if ($t = $req->query('to')) { $q->where('l.txn_date', '<=', $t); }
        if ($k = trim((string) $req->query('q', ''))) {
            $q->where(function ($w) use ($k) {
                $like = "%$k%";
                $w->where('l.txn_ref', 'like', $like)->orWhere('l.description', 'like', $like)->orWhere('p.receipt_code', 'like', $like)
                    ->orWhere('ps.full_name', 'like', $like)->orWhere('ps.code', 'like', $like)->orWhere('rs.full_name', 'like', $like);
                if (ctype_digit($k)) { $w->orWhere('l.credit', (int) $k)->orWhere('l.debit', (int) $k); }
            });
        }
        return $q;
    }

    public function lines(Request $req)
    {
        $per = min(max((int) $req->query('per_page', 20), 5), 200);
        $page = max((int) $req->query('page', 1), 1);
        $base = $this->scopedLines($req);
        $total = (clone $base)->count();
        $rows = (clone $base)->orderBy('l.txn_date', $req->query('dir') === 'asc' ? 'asc' : 'desc')->orderByDesc('l.id')->forPage($page, $per)->get();

        $sid = (int) $req->query('statement_id', 0);
        return $this->ok([
            'items' => $rows->map(fn ($r) => B::castLine($r))->all(),
            'meta' => ['total' => $total, 'page' => $page, 'per_page' => $per, 'last_page' => max((int) ceil($total / $per), 1)],
            'summary' => $sid ? B::statementSummary($sid) : null,
        ]);
    }

    public function candidates(Request $req, int $id)
    {
        $line = DB::table('sm_bank_lines')->where('id', $id)->first();
        if (! $line) {
            return $this->fail('Không tìm thấy dòng sao kê.', 404);
        }
        return $this->ok([
            'line' => ['id' => (int) $line->id, 'txn_date' => $line->txn_date, 'txn_ref' => $line->txn_ref, 'description' => $line->description,
                'credit' => (int) $line->credit, 'debit' => (int) $line->debit, 'status' => $line->status],
            'items' => B::candidates($line, $req->query('q')),
        ]);
    }

    private function lockedLine(int $id)
    {
        $l = DB::table('sm_bank_lines')->where('id', $id)->lockForUpdate()->first();
        if (! $l) {
            $this->stop('Không tìm thấy dòng sao kê.', 404);
        }
        $s = DB::table('sm_bank_statements')->where('id', $l->statement_id)->first();
        if ($s->status !== 'open') {
            $this->stop('Đợt đối soát đã chốt, không sửa được dòng này.');
        }
        return [$l, $s];
    }

    public function match(Request $req, int $id)
    {
        $d = $this->validated($req, [
            'payment_id' => 'nullable|integer', 'refund_id' => 'nullable|integer', 'note' => 'nullable|string|max:200',
        ]);
        $actor = $this->actor($req);
        $out = DB::transaction(function () use ($id, $d, $actor) {
            [$l, $s] = $this->lockedLine($id);
            if ($l->status !== 'unmatched') {
                $this->stop('Dòng này không ở trạng thái chưa khớp.');
            }
            $now = now()->format('Y-m-d H:i:s');
            $note = trim((string) ($d['note'] ?? ''));

            if ((int) $l->credit > 0) {
                if (empty($d['payment_id'])) { $this->stop('Hãy chọn phiếu thu để khớp.'); }
                $p = DB::table('sm_payments')->where('id', $d['payment_id'])->lockForUpdate()->first();
                if (! $p) { $this->stop('Không tìm thấy phiếu thu.', 404); }
                if (! in_array($p->status, ['confirmed', 'pending'], true)) { $this->stop('Phiếu thu đã bị từ chối hoặc hủy, không khớp được.'); }
                if (DB::table('sm_bank_lines')->where('payment_id', $p->id)->where('status', 'matched')->exists()) {
                    $this->stop('Phiếu thu này đã khớp với một dòng sao kê khác.');
                }
                $diff = (int) $l->credit - (int) $p->amount;
                if ($diff !== 0 && mb_strlen($note) < 3) {
                    $this->stop('Số tiền lệch ' . F::vnd(abs($diff)) . ($diff > 0 ? ' (ngân hàng nhiều hơn)' : ' (ngân hàng ít hơn)') . '. Vui lòng nhập ghi chú giải thích để khớp.');
                }
                DB::table('sm_bank_lines')->where('id', $id)->update([
                    'status' => 'matched', 'payment_id' => $p->id, 'refund_id' => null, 'match_type' => 'manual', 'diff_amount' => $diff,
                    'match_note' => $note !== '' ? $note : 'Khớp thủ công', 'matched_by' => $actor, 'matched_at' => $now,
                ]);
                if ($p->status === 'confirmed') {
                    B::markRecon((int) $p->id, $actor, 'Khớp sao kê ' . $s->code . ' dòng #' . $id);
                }
                B::log((int) $s->id, $id, 'match', 'Khớp phiếu ' . $p->receipt_code . ' (' . F::vnd($p->amount) . ')' . ($diff ? ' - lệch ' . F::vnd($diff) : ''), $actor);
                return ['payment_id' => (int) $p->id, 'payment_status' => $p->status, 'diff' => $diff];
            }

            if (empty($d['refund_id'])) { $this->stop('Hãy chọn yêu cầu hoàn trả để khớp.'); }
            $r = DB::table('sm_refunds')->where('id', $d['refund_id'])->lockForUpdate()->first();
            if (! $r || $r->status !== 'paid') { $this->stop('Chỉ khớp được yêu cầu hoàn trả đã chi.'); }
            if (DB::table('sm_bank_lines')->where('refund_id', $r->id)->where('status', 'matched')->exists()) {
                $this->stop('Yêu cầu hoàn trả này đã khớp với một dòng sao kê khác.');
            }
            $diff = (int) $l->debit - (int) $r->amount;
            if ($diff !== 0 && mb_strlen($note) < 3) {
                $this->stop('Số tiền lệch ' . F::vnd(abs($diff)) . '. Vui lòng nhập ghi chú giải thích để khớp.');
            }
            DB::table('sm_bank_lines')->where('id', $id)->update([
                'status' => 'matched', 'refund_id' => $r->id, 'payment_id' => null, 'match_type' => 'manual', 'diff_amount' => $diff,
                'match_note' => $note !== '' ? $note : 'Khớp thủ công', 'matched_by' => $actor, 'matched_at' => $now,
            ]);
            B::log((int) $s->id, $id, 'match', 'Khớp hoàn trả ' . $r->code . ' (' . F::vnd($r->amount) . ')', $actor);
            return ['refund_id' => (int) $r->id, 'diff' => $diff];
        });
        return $this->ok($out, 'Đã khớp dòng sao kê');
    }

    public function unmatch(Request $req, int $id)
    {
        $actor = $this->actor($req);
        DB::transaction(function () use ($id, $actor) {
            [$l, $s] = $this->lockedLine($id);
            if ($l->status !== 'matched') {
                $this->stop('Dòng này chưa được khớp.');
            }
            DB::table('sm_bank_lines')->where('id', $id)->update([
                'status' => 'unmatched', 'payment_id' => null, 'refund_id' => null, 'match_type' => null, 'diff_amount' => 0,
                'match_note' => null, 'matched_by' => null, 'matched_at' => null,
            ]);
            if ($l->payment_id) { B::unmarkReconIfFromBank((int) $l->payment_id); }
            B::log((int) $s->id, $id, 'unmatch', 'Hủy khớp dòng #' . $id, $actor);
        });
        return $this->ok(null, 'Đã hủy khớp');
    }

    public function ignore(Request $req, int $id)
    {
        $d = $this->validated($req, ['reason' => 'required|string|min:3|max:255'], ['reason.required' => 'Vui lòng nhập lý do bỏ qua.']);
        $actor = $this->actor($req);
        DB::transaction(function () use ($id, $d, $actor) {
            [$l, $s] = $this->lockedLine($id);
            if ($l->status !== 'unmatched') {
                $this->stop('Chỉ bỏ qua được dòng chưa khớp.');
            }
            DB::table('sm_bank_lines')->where('id', $id)->update(['status' => 'ignored', 'ignore_reason' => $d['reason'], 'matched_by' => $actor, 'matched_at' => now()->format('Y-m-d H:i:s')]);
            B::log((int) $s->id, $id, 'ignore', 'Bỏ qua dòng #' . $id . ' - ' . $d['reason'], $actor);
        });
        return $this->ok(null, 'Đã bỏ qua dòng sao kê');
    }

    public function restore(Request $req, int $id)
    {
        $actor = $this->actor($req);
        DB::transaction(function () use ($id, $actor) {
            [$l, $s] = $this->lockedLine($id);
            if ($l->status !== 'ignored') {
                $this->stop('Dòng này không ở trạng thái bỏ qua.');
            }
            DB::table('sm_bank_lines')->where('id', $id)->update(['status' => 'unmatched', 'ignore_reason' => null, 'matched_by' => null, 'matched_at' => null]);
            B::log((int) $s->id, $id, 'restore', 'Khôi phục dòng #' . $id, $actor);
        });
        return $this->ok(null, 'Đã khôi phục dòng');
    }

    // ------------------------------------------------------------------ phiếu thu chưa có trên sao kê

    public function unmatchedPayments(Request $req)
    {
        $per = min(max((int) $req->query('per_page', 20), 5), 200);
        $page = max((int) $req->query('page', 1), 1);
        $q = B::freePayments()->whereIn('p.method', B::BANK_METHODS);
        $scope = $req->query('scope', 'missing');
        if ($scope === 'pending') {
            $q->where('p.status', 'pending');
        } elseif ($scope === 'marked') {
            $q->where('p.status', 'confirmed')->whereNotNull('rc.payment_id');
        } else {
            $q->where('p.status', 'confirmed')->whereNull('rc.payment_id');
        }
        if ($f = $req->query('from')) { $q->where('p.paid_at', '>=', $f . ' 00:00:00'); }
        if ($t = $req->query('to')) { $q->where('p.paid_at', '<=', $t . ' 23:59:59'); }
        if (! $req->query('from') && ! $req->query('to') && $scope === 'missing') {
            $q->where('p.paid_at', '>=', now()->subDays(90)->format('Y-m-d H:i:s'));
        }
        if ($k = trim((string) $req->query('q', ''))) {
            $q->where(function ($w) use ($k) {
                $like = "%$k%";
                $w->where('p.receipt_code', 'like', $like)->orWhere('p.reference', 'like', $like)->orWhere('s.full_name', 'like', $like)
                    ->orWhere('s.code', 'like', $like)->orWhere('v.code', 'like', $like);
            });
        }
        $total = (clone $q)->count();
        $sum = (int) (clone $q)->sum('p.amount');
        $rows = (clone $q)->orderByDesc('p.paid_at')->forPage($page, $per)->get();
        return $this->ok([
            'items' => $rows->map(fn ($p) => B::castPayment($p))->all(),
            'meta' => ['total' => $total, 'page' => $page, 'per_page' => $per, 'last_page' => max((int) ceil($total / $per), 1)],
            'amount' => $sum,
        ]);
    }

    public function markPayment(Request $req, int $id)
    {
        $d = $this->validated($req, ['note' => 'required|string|min:3|max:150'], ['note.required' => 'Vui lòng ghi chú cách đối chiếu (ví dụ: đã kiểm tra trên Internet Banking).']);
        $actor = $this->actor($req);
        $p = DB::table('sm_payments')->where('id', $id)->first();
        if (! $p) {
            return $this->fail('Không tìm thấy phiếu thu.', 404);
        }
        if ($p->status !== 'confirmed') {
            return $this->fail('Chỉ đánh dấu được phiếu thu đã xác nhận.');
        }
        B::markRecon($id, $actor, 'Đối chiếu thủ công: ' . $d['note']);
        B::log(null, null, 'mark', 'Đánh dấu đã đối soát phiếu ' . $p->receipt_code . ' - ' . $d['note'], $actor);
        return $this->ok(null, 'Đã đánh dấu phiếu ' . $p->receipt_code . ' là đã đối soát');
    }

    public function unmarkPayment(Request $req, int $id)
    {
        $actor = $this->actor($req);
        $p = DB::table('sm_payments')->where('id', $id)->first();
        if (! $p) {
            return $this->fail('Không tìm thấy phiếu thu.', 404);
        }
        if (DB::table('sm_bank_lines')->where('payment_id', $id)->where('status', 'matched')->exists()) {
            return $this->fail('Phiếu này đang khớp với dòng sao kê, hãy hủy khớp ở dòng sao kê.');
        }
        DB::table('sm_payment_recon')->where('payment_id', $id)->delete();
        B::log(null, null, 'unmark', 'Bỏ đánh dấu đối soát phiếu ' . $p->receipt_code, $actor);
        return $this->ok(null, 'Đã bỏ đánh dấu');
    }

    // ------------------------------------------------------------------ nhật ký + xuất file

    public function logs(Request $req)
    {
        $per = min(max((int) $req->query('per_page', 30), 5), 200);
        $page = max((int) $req->query('page', 1), 1);
        $q = DB::table('sm_bank_logs as g')->leftJoin('sm_bank_statements as st', 'st.id', '=', 'g.statement_id')
            ->selectRaw('g.*, st.code AS statement_code');
        if ($sid = (int) $req->query('statement_id', 0)) { $q->where('g.statement_id', $sid); }
        if ($a = $req->query('action')) { $q->where('g.action', $a); }
        $total = (clone $q)->count();
        $rows = (clone $q)->orderByDesc('g.id')->forPage($page, $per)->get();
        return $this->ok([
            'items' => $rows->map(fn ($r) => [
                'id' => (int) $r->id, 'statement_id' => $r->statement_id ? (int) $r->statement_id : null, 'statement_code' => $r->statement_code,
                'line_id' => $r->line_id ? (int) $r->line_id : null, 'action' => $r->action, 'action_label' => B::ACTIONS[$r->action] ?? $r->action,
                'detail' => $r->detail, 'actor' => $r->actor, 'created_at' => $r->created_at,
            ])->all(),
            'meta' => ['total' => $total, 'page' => $page, 'per_page' => $per, 'last_page' => max((int) ceil($total / $per), 1)],
        ]);
    }

    public function export(Request $req)
    {
        $rows = $this->scopedLines($req)->orderBy('l.txn_date')->orderBy('l.id')->limit(10000)->get();
        $st = B::LINE_STATUS;
        return response()->streamDownload(function () use ($rows, $st) {
            $o = fopen('php://output', 'w');
            fwrite($o, "\xEF\xBB\xBF");
            fputcsv($o, ['Đợt', 'Ngày GD', 'Mã giao dịch', 'Nội dung', 'Tiền vào', 'Tiền ra', 'Trạng thái', 'Kiểu khớp', 'Phiếu thu / Hoàn trả', 'Học sinh', 'Mã HS', 'Lớp', 'Chênh lệch', 'Ghi chú']);
            foreach ($rows as $r) {
                $c = B::castLine($r);
                $who = $c['payment'] ?? $c['refund'];
                fputcsv($o, [$c['statement_code'], $c['txn_date'], $c['txn_ref'], $c['description'], $c['credit'] ?: '', $c['debit'] ?: '', $st[$c['status']] ?? $c['status'],
                    $c['match_type'] ? ($c['match_type'] === 'auto' ? 'Tự động' : 'Thủ công') : '', $c['payment']['receipt_code'] ?? ($c['refund']['code'] ?? ''),
                    $who['student_name'] ?? '', $who['student_code'] ?? '', $c['payment']['class_name'] ?? '', $c['diff_amount'] ?: '', $c['match_note'] ?: $c['ignore_reason']]);
            }
            fclose($o);
        }, 'doi-soat-ngan-hang-' . date('Ymd') . '.csv', ['Content-Type' => 'text/csv; charset=UTF-8']);
    }
}
