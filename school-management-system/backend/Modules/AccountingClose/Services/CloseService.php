<?php

namespace Modules\AccountingClose\Services;

use Carbon\Carbon;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;

/**
 * Khóa sổ kỳ kế toán (theo tháng) cho phân hệ Kế toán.
 * Mọi số liệu lấy từ sm_payments / sm_invoices / sm_payment_recon… thật; kỳ đã khóa lưu "dấu vân tay" SHA-256
 * của toàn bộ phiếu thu đã xác nhận để phát hiện số liệu bị sửa lén sau khi khóa.
 */
class CloseService
{
    public const DEFAULTS = ['close_require_recon' => '0', 'close_sequential' => '1', 'close_grace_days' => '0', 'close_overdue_days' => '10', 'close_who' => 'accountant'];
    public const BOSS = ['principal', 'vice_principal', 'super_admin'];
    public const METHOD = ['cash' => 'Tiền mặt', 'bank_transfer' => 'Chuyển khoản', 'card' => 'Thẻ', 'ewallet' => 'Ví điện tử'];

    /* ------------------------------------------------------------------ cấu hình, người dùng */

    public function settings(): array
    {
        $rows = DB::table('sm_fee_settings')->where('skey', 'like', 'close\_%')->pluck('svalue', 'skey')->all();
        return array_merge(self::DEFAULTS, $rows);
    }

    public function staff(Request $r): array
    {
        $s = (array) $r->attributes->get('kt_staff', []);
        return ['id' => (int) ($s['id'] ?? 0), 'name' => (string) ($s['name'] ?? ($s['username'] ?? 'Kế toán')), 'role' => (string) ($s['role'] ?? ''), 'role_label' => (string) ($s['role_label'] ?? '')];
    }

    public function can(array $staff, string $what): bool
    {
        $boss = in_array($staff['role'], self::BOSS, true);
        return match ($what) {
            'close' => $boss || ($staff['role'] === 'accountant' && $this->settings()['close_who'] === 'accountant'),
            'reopen', 'settings' => $boss,
            'adjust' => $boss || $staff['role'] === 'accountant',
            default => false,
        };
    }

    public function log(?object $p, string $action, string $detail, array $staff, ?string $ip = null): void
    {
        DB::table('sm_acc_close_log')->insert([
            'period_id' => $p->id ?? null, 'period_code' => $p->code ?? null, 'action' => $action, 'detail' => mb_substr($detail, 0, 600),
            'actor_id' => $staff['id'] ?: null, 'actor_name' => $staff['name'], 'actor_role' => $staff['role'], 'ip' => $ip, 'created_at' => now(),
        ]);
    }

    /* ------------------------------------------------------------------ kỳ kế toán */

    public static function fiscal(Carbon $d): string
    {
        $y = $d->month >= 9 ? $d->year : $d->year - 1;
        return "$y – " . ($y + 1);
    }

    /** Tự tạo kỳ cho mọi tháng có phát sinh (phiếu thu / hóa đơn) và tháng hiện tại. */
    public function ensurePeriods(): void
    {
        $months = DB::table('sm_payments')->selectRaw("DISTINCT DATE_FORMAT(paid_at,'%Y-%m') m")->pluck('m')
            ->merge(DB::table('sm_invoices')->selectRaw("DISTINCT DATE_FORMAT(issue_date,'%Y-%m') m")->pluck('m'))
            ->push(now()->format('Y-m'))->filter()->unique()->values();
        $have = DB::table('sm_acc_periods')->pluck('code')->all();
        $new = [];
        foreach ($months->diff($have) as $m) {
            $d = Carbon::createFromFormat('Y-m-d', "$m-01")->startOfMonth();
            $new[] = ['code' => $m, 'name' => 'Tháng ' . $d->format('m/Y'), 'fiscal_label' => self::fiscal($d), 'start_date' => $d->toDateString(), 'end_date' => $d->copy()->endOfMonth()->toDateString(), 'status' => 'open', 'created_at' => now()];
        }
        if ($new) DB::table('sm_acc_periods')->insertOrIgnore($new);
    }

    public function period(string $code): object
    {
        $p = DB::table('sm_acc_periods')->where('code', $code)->first();
        abort_if(! $p, 404, 'Không tìm thấy kỳ kế toán.');
        return $p;
    }

    private function range(object $p): array { return [$p->start_date . ' 00:00:00', $p->end_date . ' 23:59:59']; }

    /** Giai đoạn của kỳ đang mở: ongoing (đang diễn ra) | ready (đã hết tháng, sẵn sàng khóa) | overdue (quá hạn khóa sổ). */
    public function phase(object $p): string
    {
        if ($p->status === 'closed') return 'closed';
        $s = $this->settings();
        $after = (int) Carbon::parse($p->end_date)->diffInDays(now()->startOfDay(), false);
        if ($after < 0 || now()->toDateString() <= $p->end_date) return 'ongoing';
        if ($after > (int) $s['close_overdue_days']) return 'overdue';
        return $after >= (int) $s['close_grace_days'] ? 'ready' : 'ongoing';
    }

    /* ------------------------------------------------------------------ kiểm tra trước khi khóa */

    /** Danh sách kiểm tra tự động. severity: block (chặn khóa) | warn (cần xác nhận) | info. */
    public function checks(object $p): array
    {
        [$a, $b] = $this->range($p); $s = $this->settings();
        $pay = fn () => DB::table('sm_payments')->whereBetween('paid_at', [$a, $b]);
        $out = [];
        $add = function (string $key, string $label, string $sev, bool $fail, int $count, ?int $amount, string $detail, ?string $href = null) use (&$out) {
            $out[] = ['key' => $key, 'label' => $label, 'severity' => $sev, 'status' => $fail ? 'fail' : 'pass', 'count' => $count, 'amount' => $amount, 'detail' => $detail, 'href' => $href];
        };

        $daysLeft = (int) Carbon::parse($p->end_date)->diffInDays(now()->startOfDay(), false) * -1;
        $notEnded = now()->toDateString() <= Carbon::parse($p->end_date)->addDays((int) $s['close_grace_days'])->toDateString();
        $add('ended', 'Kỳ đã kết thúc', 'block', $notEnded, $notEnded ? max(0, $daysLeft + 1) : 0, null,
            $notEnded ? 'Kỳ chưa hết (kết thúc ' . Carbon::parse($p->end_date)->format('d/m/Y') . ($s['close_grace_days'] > 0 ? ", chờ thêm {$s['close_grace_days']} ngày" : '') . '). Chỉ khóa sổ sau khi hết kỳ.' : 'Đã qua ngày cuối kỳ ' . Carbon::parse($p->end_date)->format('d/m/Y') . '.');

        $prev = DB::table('sm_acc_periods')->where('end_date', '<', $p->start_date)->orderByDesc('end_date')->first();
        $prevOpen = $s['close_sequential'] === '1' && $prev && $prev->status === 'open';
        $add('prev', 'Kỳ trước đã khóa sổ', 'block', $prevOpen, $prevOpen ? 1 : 0, null, $prevOpen ? "{$prev->name} chưa khóa. Phải khóa kỳ trước mới khóa được kỳ này." : ($prev ? "{$prev->name} đã khóa." : 'Đây là kỳ đầu tiên.'), $prevOpen ? "/accountant/closing/{$prev->code}" : null);

        $pend = $pay()->where('status', 'pending')->selectRaw('COUNT(*) n, COALESCE(SUM(amount),0) s')->first();
        $add('pending', 'Không còn phiếu thu chờ xác nhận', 'block', $pend->n > 0, (int) $pend->n, (int) $pend->s, $pend->n ? "{$pend->n} phiếu thu đang chờ xác nhận. Hãy xác nhận hoặc từ chối trước khi khóa." : 'Mọi phiếu thu trong kỳ đã được xử lý.', '/accountant/receipts?tab=recon');

        $nc = $pay()->where('status', 'confirmed')->whereNull('confirmed_by')->count();
        $add('confirmer', 'Phiếu đã xác nhận đều có người duyệt', 'block', $nc > 0, $nc, null, $nc ? "$nc phiếu đã xác nhận nhưng không rõ người duyệt." : 'Đầy đủ người duyệt.');

        $dup = (int) (DB::selectOne('SELECT COUNT(*) n FROM (SELECT receipt_code FROM sm_payments WHERE paid_at BETWEEN ? AND ? GROUP BY receipt_code HAVING COUNT(*) > 1) d', [$a, $b])->n ?? 0);
        $add('dupcode', 'Số phiếu thu không trùng nhau', 'block', $dup > 0, $dup, null, $dup ? "$dup số phiếu bị trùng mã." : 'Không có số phiếu trùng.');

        $canc = $pay()->where('sm_payments.status', 'confirmed')->join('sm_invoices as i', 'i.id', '=', 'sm_payments.invoice_id')->where('i.status', 'cancelled')->selectRaw('COUNT(*) n, COALESCE(SUM(sm_payments.amount),0) s')->first();
        $add('cancelled', 'Không thu cho hóa đơn đã hủy', 'block', $canc->n > 0, (int) $canc->n, (int) $canc->s, $canc->n ? "{$canc->n} phiếu thu gắn với hóa đơn đã hủy." : 'Hợp lệ.');

        $over = DB::table('sm_invoices as i')->join('sm_payments as p', fn ($j) => $j->on('p.invoice_id', '=', 'i.id')->where('p.status', 'confirmed')->where('p.paid_at', '<=', $b))
            ->whereIn('i.id', $pay()->where('status', 'confirmed')->select('invoice_id'))->groupBy('i.id', 'i.total')->havingRaw('SUM(p.amount) > i.total')->selectRaw('i.id, SUM(p.amount) - i.total ex')->get();
        $add('overpaid', 'Không có hóa đơn thu vượt số phải nộp', 'block', $over->count() > 0, $over->count(), (int) $over->sum('ex'), $over->count() ? "{$over->count()} hóa đơn đã thu vượt số tiền phải nộp." : 'Không có hóa đơn thu vượt.');

        $rj = $pay()->where('status', 'rejected')->where(fn ($w) => $w->whereNull('reject_reason')->orWhere('reject_reason', ''))->count();
        $add('rejected_reason', 'Phiếu bị từ chối đều có lý do', 'warn', $rj > 0, $rj, null, $rj ? "$rj phiếu bị từ chối chưa ghi lý do." : 'Đầy đủ lý do.');

        $rc = DB::table('sm_payments as p')->leftJoin('sm_payment_recon as r', 'r.payment_id', '=', 'p.id')->whereBetween('p.paid_at', [$a, $b])->where('p.status', 'confirmed')->where('p.method', 'bank_transfer')->whereNull('r.payment_id')->selectRaw('COUNT(*) n, COALESCE(SUM(p.amount),0) s')->first();
        $add('recon', 'Chuyển khoản đã đối soát với sao kê', $s['close_require_recon'] === '1' ? 'block' : 'warn', $rc->n > 0, (int) $rc->n, (int) $rc->s,
            $rc->n ? "{$rc->n} phiếu chuyển khoản chưa đối soát với sao kê ngân hàng." . ($s['close_require_recon'] === '1' ? ' (Cấu hình đang bắt buộc đối soát.)' : '') : 'Mọi chuyển khoản đã đối soát.', '/accountant/receipts?tab=recon');

        $dis = DB::table('sm_invoice_disputes')->where('status', 'open')->where('created_at', '<=', $b)->count();
        $add('disputes', 'Khiếu nại học phí đã được trả lời', 'warn', $dis > 0, $dis, null, $dis ? "$dis khiếu nại học phí chưa trả lời." : 'Không còn khiếu nại tồn.', '/accountant/debts');

        $fp = DB::table('sm_fee_periods')->where('status', 'open')->where('due_date', '<=', $p->end_date)->count();
        $add('fee_periods', 'Đợt thu đã quá hạn được kết thúc', 'warn', $fp > 0, $fp, null, $fp ? "$fp đợt thu đã quá hạn nhưng vẫn đang mở." : 'Không có đợt thu quá hạn còn mở.', '/accountant/periods');

        $wl = DB::table('sm_wallet_tx')->where('status', 'pending')->whereBetween('created_at', [$a, $b])->count();
        $add('wallet', 'Nạp ví điện tử không còn treo', 'warn', $wl > 0, $wl, null, $wl ? "$wl giao dịch nạp ví đang chờ cổng thanh toán phản hồi." : 'Không có giao dịch treo.');

        return $out;
    }

    public function verdict(array $checks): array
    {
        $fail = collect($checks)->where('status', 'fail');
        return ['blockers' => $fail->where('severity', 'block')->values()->all(), 'warnings' => $fail->where('severity', 'warn')->values()->all(),
            'passed' => collect($checks)->where('status', 'pass')->count(), 'total' => count($checks)];
    }

    /* ------------------------------------------------------------------ số liệu của kỳ */

    public function summary(object $p): array
    {
        [$a, $b] = $this->range($p);
        $conf = fn () => DB::table('sm_payments')->whereBetween('paid_at', [$a, $b])->where('status', 'confirmed');
        $tot = $conf()->selectRaw('COUNT(*) n, COALESCE(SUM(amount),0) s')->first();
        $pend = DB::table('sm_payments')->whereBetween('paid_at', [$a, $b])->where('status', 'pending')->selectRaw('COUNT(*) n, COALESCE(SUM(amount),0) s')->first();
        $rej = DB::table('sm_payments')->whereBetween('paid_at', [$a, $b])->where('status', 'rejected')->selectRaw('COUNT(*) n, COALESCE(SUM(amount),0) s')->first();
        $byMethod = $conf()->groupBy('method')->selectRaw('method, COUNT(*) n, SUM(amount) s')->orderByDesc(DB::raw('SUM(amount)'))->get()->map(fn ($x) => ['method' => $x->method, 'label' => self::METHOD[$x->method] ?? $x->method, 'count' => (int) $x->n, 'amount' => (int) $x->s]);
        $daily = $conf()->groupBy(DB::raw('DATE(paid_at)'))->orderBy(DB::raw('DATE(paid_at)'))->selectRaw('DATE(paid_at) d, COUNT(*) n, SUM(amount) s')->get()->map(fn ($x) => ['date' => $x->d, 'count' => (int) $x->n, 'amount' => (int) $x->s]);
        $byTerm = DB::table('sm_payments as p')->join('sm_invoices as i', 'i.id', '=', 'p.invoice_id')->whereBetween('p.paid_at', [$a, $b])->where('p.status', 'confirmed')->groupBy('i.term')->selectRaw('i.term, COUNT(*) n, SUM(p.amount) s')->get()->map(fn ($x) => ['term' => $x->term, 'count' => (int) $x->n, 'amount' => (int) $x->s]);

        $issued = DB::table('sm_invoices')->where('status', '!=', 'cancelled')->whereBetween('issue_date', [$p->start_date, $p->end_date])->selectRaw('COUNT(*) n, COALESCE(SUM(total),0) s, COALESCE(SUM(discount),0) d')->first();
        $billedBefore = (int) DB::table('sm_invoices')->where('status', '!=', 'cancelled')->where('issue_date', '<', $p->start_date)->sum('total');
        $paidBefore = (int) DB::table('sm_payments')->where('status', 'confirmed')->where('paid_at', '<', $a)->sum('amount');
        $adj = DB::table('sm_acc_adjustments')->where('period_id', $p->id)->where('status', 'active')->selectRaw("COALESCE(SUM(CASE WHEN type <> 'write_off' THEN amount ELSE 0 END),0) cash, COALESCE(SUM(CASE WHEN type = 'write_off' THEN amount ELSE 0 END),0) wo, COUNT(*) n")->first();

        $collected = (int) $tot->s; $net = $collected + (int) $adj->cash; $opening = max(0, $billedBefore - $paidBefore);
        $prev = DB::table('sm_acc_periods')->where('end_date', '<', $p->start_date)->orderByDesc('end_date')->first();
        $prevCollected = $prev ? (int) DB::table('sm_payments')->where('status', 'confirmed')->whereBetween('paid_at', [$prev->start_date . ' 00:00:00', $prev->end_date . ' 23:59:59'])->sum('amount') : null;

        return [
            'collected' => ['count' => (int) $tot->n, 'amount' => $collected], 'pending' => ['count' => (int) $pend->n, 'amount' => (int) $pend->s], 'rejected' => ['count' => (int) $rej->n, 'amount' => (int) $rej->s],
            'by_method' => $byMethod, 'daily' => $daily, 'by_term' => $byTerm,
            'receivable' => ['opening' => $opening, 'issued' => (int) $issued->s, 'issued_count' => (int) $issued->n, 'discount' => (int) $issued->d, 'collected' => $collected, 'adjust_cash' => (int) $adj->cash, 'write_off' => (int) $adj->wo,
                'net_collected' => $net, 'closing' => max(0, $opening + (int) $issued->s - $net - (int) $adj->wo)],
            'adjustments' => (int) $adj->n, 'prev_collected' => $prevCollected,
        ];
    }

    /** Dấu vân tay dữ liệu: SHA-256 trên toàn bộ phiếu thu đã xác nhận của kỳ. */
    public function fingerprint(object $p): array
    {
        [$a, $b] = $this->range($p); $h = hash_init('sha256'); $n = 0; $sum = 0;
        foreach (DB::table('sm_payments')->whereBetween('paid_at', [$a, $b])->where('status', 'confirmed')->orderBy('id')->get(['id', 'receipt_code', 'invoice_id', 'amount', 'method', 'paid_at', 'confirmed_by']) as $x) {
            hash_update($h, "{$x->id}|{$x->receipt_code}|{$x->invoice_id}|{$x->amount}|{$x->method}|{$x->paid_at}|{$x->confirmed_by}\n"); $n++; $sum += (int) $x->amount;
        }
        return ['hash' => hash_final($h), 'count' => $n, 'amount' => $sum];
    }

    /** So sánh dấu vân tay hiện tại với dấu vân tay lúc khóa. */
    public function verify(object $p): array
    {
        if ($p->status !== 'closed' || ! $p->fingerprint) return ['verified' => null, 'message' => 'Kỳ chưa khóa sổ nên chưa có dấu vân tay để đối chiếu.'];
        $now = $this->fingerprint($p); $snap = json_decode((string) $p->snapshot, true) ?: [];
        $okHash = hash_equals($p->fingerprint, $now['hash']);
        return ['verified' => $okHash, 'stored' => $p->fingerprint, 'current' => $now['hash'], 'count_then' => $snap['fingerprint']['count'] ?? null, 'count_now' => $now['count'],
            'amount_then' => $snap['fingerprint']['amount'] ?? null, 'amount_now' => $now['amount'], 'checked_at' => now()->toDateTimeString(),
            'message' => $okHash ? 'Số liệu khớp 100% với thời điểm khóa sổ.' : 'CẢNH BÁO: số liệu phiếu thu của kỳ đã bị thay đổi sau khi khóa sổ.'];
    }

    public function view(object $p): array
    {
        $r = (array) $p; unset($r['snapshot']);
        $r['phase'] = $this->phase($p);
        return $r;
    }
}
