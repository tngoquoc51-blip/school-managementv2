<?php

namespace Modules\StudentWallet\Services;

use App\Support\FeeRepo;
use Illuminate\Support\Facades\DB;
use Modules\StudentWallet\Support\Student;
use Modules\StudentWallet\Support\WalletException;

/** Số dư, tổng quan, sổ giao dịch (có lọc/phân trang), biên lai. */
class LedgerService
{
    public const TYPES = ['topup' => 'Nạp ví', 'pay_fee' => 'Đóng học phí', 'refund' => 'Hoàn trả', 'scholarship' => 'Học bổng'];
    public const METHODS = ['momo' => 'MoMo', 'vnpay' => 'VNPay', 'wallet' => 'Ví học phí', 'scholarship' => 'Học bổng', 'cash' => 'Tiền mặt', 'demo' => 'Demo'];
    public const STATUS = ['success' => 'Thành công', 'pending' => 'Đang xử lý', 'failed' => 'Thất bại'];

    public function __construct(private TopupService $topup) {}

    private function lc(string $code): string { return mb_strtolower($code); }

    public function balance(string $code): int
    {
        Student::ensureWallet($code);
        return (int) DB::table('sm_wallets')->whereRaw('LOWER(student_code) = ?', [$this->lc($code)])->value('balance');
    }

    private function row($r): array
    {
        $amt = (int) $r->amount;
        return [
            'id' => (int) $r->id, 'type' => $r->type, 'type_label' => self::TYPES[$r->type] ?? (string) $r->type, 'title' => $r->title ?: (self::TYPES[$r->type] ?? 'Giao dịch'),
            'amount' => $amt, 'method' => $r->method, 'method_label' => self::METHODS[$r->method] ?? ($r->method ?: '—'),
            'status' => $r->status, 'status_label' => self::STATUS[$r->status] ?? (string) $r->status, 'ref' => $r->gateway_ref, 'time' => $r->created_at,
        ];
    }

    public function summary(array $stu): array
    {
        $code = $stu['code'];
        $this->topup->expireOld($code);
        $bal = $this->balance($code);
        $q = fn () => DB::table('sm_wallet_tx')->whereRaw('LOWER(student_code) = ?', [$this->lc($code)])->where('status', 'success');
        $monthStart = now()->startOfMonth();

        $monthIn = (int) $q()->where('amount', '>', 0)->where('created_at', '>=', $monthStart)->sum('amount');
        $monthOut = -(int) $q()->where('amount', '<', 0)->where('created_at', '>=', $monthStart)->sum('amount');
        $totalTopup = (int) $q()->where('type', 'topup')->sum('amount');
        $totalFee = -(int) $q()->where('type', 'pay_fee')->sum('amount');

        $series = [];
        for ($i = 5; $i >= 0; $i--) {
            $m = now()->startOfMonth()->subMonths($i);
            $series[$m->format('Y-m')] = ['month' => $m->format('Y-m'), 'label' => 'T' . $m->format('n'), 'in' => 0, 'out' => 0];
        }
        $rows = DB::table('sm_wallet_tx')->whereRaw('LOWER(student_code) = ?', [$this->lc($code)])->where('status', 'success')
            ->where('created_at', '>=', now()->startOfMonth()->subMonths(5))
            ->selectRaw("DATE_FORMAT(created_at, '%Y-%m') AS ym, SUM(CASE WHEN amount > 0 THEN amount ELSE 0 END) AS inc, SUM(CASE WHEN amount < 0 THEN -amount ELSE 0 END) AS outc")
            ->groupByRaw("DATE_FORMAT(created_at, '%Y-%m')")->get();
        foreach ($rows as $r) {
            if (isset($series[$r->ym])) { $series[$r->ym]['in'] = (int) $r->inc; $series[$r->ym]['out'] = (int) $r->outc; }
        }

        $pending = DB::table('sw_orders')->whereRaw('LOWER(student_code) = ?', [$this->lc($code)])->where('status', 'pending')->orderByDesc('id')->get()
            ->map(fn ($o) => ['order_ref' => $o->order_ref, 'amount' => (int) $o->amount, 'method' => $o->method, 'created_at' => $o->created_at, 'expires_at' => $o->expires_at])->all();
        $todayUsed = (int) DB::table('sw_orders')->whereRaw('LOWER(student_code) = ?', [$this->lc($code)])->whereIn('status', ['pending', 'paid'])->whereDate('created_at', now()->toDateString())->sum('amount');
        $recent = DB::table('sm_wallet_tx')->whereRaw('LOWER(student_code) = ?', [$this->lc($code)])->orderByDesc('id')->limit(6)->get()->map(fn ($r) => $this->row($r))->all();
        $count = (int) DB::table('sm_wallet_tx')->whereRaw('LOWER(student_code) = ?', [$this->lc($code)])->count();

        return [
            'student' => ['code' => $code, 'name' => $stu['name'], 'class' => $stu['class']],
            'balance' => $bal, 'month_in' => $monthIn, 'month_out' => $monthOut, 'total_topup' => $totalTopup, 'total_fee' => $totalFee, 'tx_count' => $count,
            'series' => array_values($series), 'pending_orders' => $pending, 'recent' => $recent,
            'limits' => TopupService::limits() + ['today_used' => $todayUsed],
            'gateways' => ['momo' => (bool) app(GatewayService::class)->configured('momo'), 'vnpay' => (bool) app(GatewayService::class)->configured('vnpay'), 'demo' => app(TopupService::class)->demoAllowed()],
        ];
    }

    public function ledger(array $stu, array $f): array
    {
        $code = $stu['code'];
        $per = 12;
        $page = max(1, (int) ($f['page'] ?? 1));
        $base = fn () => DB::table('sm_wallet_tx')->whereRaw('LOWER(student_code) = ?', [$this->lc($code)])
            ->when(!empty($f['type']) && isset(self::TYPES[$f['type']]), fn ($q) => $q->where('type', $f['type']))
            ->when(!empty($f['status']) && isset(self::STATUS[$f['status']]), fn ($q) => $q->where('status', $f['status']))
            ->when(!empty($f['month']) && preg_match('/^\d{4}-\d{2}$/', (string) $f['month']), fn ($q) => $q->where('created_at', '>=', $f['month'] . '-01 00:00:00')->where('created_at', '<', date('Y-m-d', strtotime($f['month'] . '-01 +1 month')) . ' 00:00:00'))
            ->when(!empty($f['q']), function ($q) use ($f) {
                $s = '%' . str_replace(['%', '_'], ['\\%', '\\_'], trim((string) $f['q'])) . '%';
                $q->where(fn ($w) => $w->where('title', 'like', $s)->orWhere('gateway_ref', 'like', $s));
            });
        $total = $base()->count();
        $in = (int) $base()->where('status', 'success')->where('amount', '>', 0)->sum('amount');
        $out = -(int) $base()->where('status', 'success')->where('amount', '<', 0)->sum('amount');
        $items = $base()->orderByDesc('id')->forPage($page, $per)->get()->map(fn ($r) => $this->row($r))->all();
        $months = DB::table('sm_wallet_tx')->whereRaw('LOWER(student_code) = ?', [$this->lc($code)])->selectRaw("DISTINCT DATE_FORMAT(created_at, '%Y-%m') AS ym")->orderByDesc('ym')->limit(24)->pluck('ym')->all();
        return ['items' => $items, 'total' => $total, 'page' => $page, 'pages' => (int) max(1, ceil($total / $per)), 'sum_in' => $in, 'sum_out' => $out, 'months' => $months,
            'types' => self::TYPES, 'statuses' => self::STATUS];
    }

    /** Biên lai / chi tiết một giao dịch. */
    public function receipt(array $stu, int $id): array
    {
        $r = DB::table('sm_wallet_tx')->where('id', $id)->whereRaw('LOWER(student_code) = ?', [$this->lc($stu['code'])])->first();
        if (!$r) throw new WalletException('Không tìm thấy giao dịch.', 404);
        $row = $this->row($r);
        $order = $r->gateway_ref ? DB::table('sw_orders')->where('order_ref', $r->gateway_ref)->first() : null;
        $pay = null;
        if ($r->type === 'pay_fee' && $r->gateway_ref) {
            $pay = DB::table('sm_payments as p')->join('sm_invoices as i', 'i.id', '=', 'p.invoice_id')->where('p.reference', $r->gateway_ref)
                ->first(['p.receipt_code', 'p.status', 'i.code as invoice_code', 'i.title as invoice_title']);
        }
        $school = DB::table('sm_fee_settings')->whereIn('skey', ['school_name', 'school_address', 'hotline'])->pluck('svalue', 'skey')->all();
        return $row + [
            'student' => ['code' => $stu['code'], 'name' => $stu['name'], 'class' => $stu['class']],
            'amount_words' => FeeRepo::words(abs((int) $r->amount)),
            'receipt_code' => $r->gateway_ref ?: ('GD' . str_pad((string) $r->id, 8, '0', STR_PAD_LEFT)),
            'gateway_trans_id' => $order->gateway_trans_id ?? null, 'paid_at' => $order->paid_at ?? ($r->status === 'success' ? $r->created_at : null),
            'invoice' => $pay ? ['code' => $pay->invoice_code, 'title' => $pay->invoice_title, 'receipt_code' => $pay->receipt_code, 'status' => $pay->status] : null,
            'school' => ['name' => $school['school_name'] ?? 'Trường THPT', 'address' => $school['school_address'] ?? '', 'hotline' => $school['hotline'] ?? ''],
        ];
    }
}
