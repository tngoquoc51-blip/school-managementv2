<?php

namespace Modules\StudentWallet\Services;

use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;
use Modules\StudentWallet\Support\Student;
use Modules\StudentWallet\Support\WalletException;

/** Nạp tiền vào ví: tạo đơn, ghi nhận kết quả từ cổng (một lần duy nhất), kiểm tra / hủy đơn. */
class TopupService
{
    public const TTL_MIN = 30;

    public function __construct(private GatewayService $gw) {}

    public static function limits(): array
    {
        return ['min' => (int) env('WALLET_MIN_TOPUP', 10000), 'max' => (int) env('WALLET_MAX_TOPUP', 50000000), 'daily' => (int) env('WALLET_DAILY_CAP', 100000000), 'max_pending' => 3];
    }

    public function demoAllowed(): bool
    {
        return env('APP_ENV') === 'local' && filter_var(env('WALLET_DEMO_TOPUP', true), FILTER_VALIDATE_BOOLEAN);
    }

    /** Đơn quá hạn chưa thanh toán => hết hạn. */
    public function expireOld(string $code): void
    {
        $refs = DB::table('sw_orders')->where('student_code', $code)->where('status', 'pending')->where('expires_at', '<', now())->pluck('order_ref')->all();
        foreach ($refs as $ref) {
            DB::table('sw_orders')->where('order_ref', $ref)->where('status', 'pending')->update(['status' => 'expired']);
            DB::table('sm_wallet_tx')->where('gateway_ref', $ref)->where('status', 'pending')->update(['status' => 'failed']);
        }
    }

    public function create(array $stu, int $amount, string $method, string $ip): array
    {
        $L = self::limits();
        $method = strtolower(trim($method));
        if (!in_array($method, ['momo', 'vnpay'], true)) throw new WalletException('Phương thức không hỗ trợ.');
        if ($amount < $L['min']) throw new WalletException('Số tiền nạp tối thiểu ' . number_format($L['min'], 0, ',', '.') . ' đ.');
        if ($amount > $L['max']) throw new WalletException('Số tiền nạp tối đa ' . number_format($L['max'], 0, ',', '.') . ' đ mỗi lần.');
        $code = $stu['code'];
        $this->expireOld($code);
        Student::ensureWallet($code);

        if (DB::table('sw_orders')->where('student_code', $code)->where('status', 'pending')->count() >= $L['max_pending']) {
            throw new WalletException('Bạn đang có ' . $L['max_pending'] . ' giao dịch nạp chờ xử lý. Hãy hoàn tất hoặc hủy bớt trước khi tạo mới.');
        }
        $today = (int) DB::table('sw_orders')->where('student_code', $code)->whereIn('status', ['pending', 'paid'])->whereDate('created_at', now()->toDateString())->sum('amount');
        if ($today + $amount > $L['daily']) {
            throw new WalletException('Vượt hạn mức nạp trong ngày (' . number_format($L['daily'], 0, ',', '.') . ' đ). Đã nạp/chờ hôm nay: ' . number_format($today, 0, ',', '.') . ' đ.');
        }
        $real = $this->gw->configured($method);
        if (!$real && !$this->demoAllowed()) {
            throw new WalletException('Cổng ' . ($method === 'momo' ? 'MoMo' : 'VNPay') . ' chưa được cấu hình. Vui lòng liên hệ nhà trường.', 503);
        }

        $ref = 'WL' . $code . '_' . time() . '_' . Str::upper(Str::random(4));
        $label = $method === 'momo' ? 'MoMo' : 'VNPay';
        DB::transaction(function () use ($ref, $code, $method, $amount, $ip, $real, $label) {
            DB::table('sw_orders')->insert(['order_ref' => $ref, 'student_code' => $code, 'method' => $real ? $method : 'demo', 'amount' => $amount, 'status' => 'pending',
                'ip' => $ip, 'created_at' => now(), 'expires_at' => now()->addMinutes(self::TTL_MIN)]);
            DB::table('sm_wallet_tx')->insert(['student_code' => $code, 'type' => 'topup', 'amount' => $amount, 'method' => $method, 'status' => 'pending',
                'gateway_ref' => $ref, 'title' => 'Nạp ví qua ' . $label, 'created_at' => now()]);
        });

        if (!$real) {
            $this->apply($ref, $amount, 'DEMO', 'demo', true, []);
            return ['order_ref' => $ref, 'amount' => $amount, 'method' => $method, 'pay_url' => null, 'demo' => true];
        }
        try {
            $info = 'Nap vi hoc phi ' . $code;
            $url = $method === 'momo' ? $this->gw->momoCreate($ref, $amount, $info) : $this->gw->vnpayCreate($ref, $amount, $ip, $info, self::TTL_MIN);
        } catch (\Throwable $e) {
            $this->markFailed($ref, 'create_error', $e->getMessage());
            throw $e;
        }
        return ['order_ref' => $ref, 'amount' => $amount, 'method' => $method, 'pay_url' => $url, 'demo' => false];
    }

    /**
     * Ghi nhận thanh toán thành công. Chỉ gọi khi đã xác thực chữ ký (hoặc đã hỏi lại cổng).
     * An toàn khi được gọi nhiều lần (IPN gửi lại, người dùng tải lại trang).
     * @return string paid|already|mismatch|missing
     */
    public function apply(string $ref, int $paidAmount, ?string $transId, string $source, bool $verified, array $payload): string
    {
        return DB::transaction(function () use ($ref, $paidAmount, $transId, $source, $verified, $payload) {
            $o = DB::table('sw_orders')->where('order_ref', $ref)->lockForUpdate()->first();
            if (!$o) {
                $this->event($ref, $source, $verified, null, $paidAmount, 'Không tìm thấy đơn', $payload);
                return 'missing';
            }
            if ($o->status === 'paid') {
                $this->event($ref, $source, $verified, '0', $paidAmount, 'Đơn đã ghi nhận trước đó', $payload);
                return 'already';
            }
            if (!$verified) {
                $this->event($ref, $source, false, null, $paidAmount, 'Chữ ký không hợp lệ - bỏ qua', $payload);
                return 'missing';
            }
            if ((int) $o->amount !== $paidAmount) {
                DB::table('sw_orders')->where('id', $o->id)->update(['status' => 'mismatch']);
                DB::table('sm_wallet_tx')->where('gateway_ref', $ref)->where('status', 'pending')->update(['status' => 'failed']);
                $this->event($ref, $source, true, '0', $paidAmount, "Lệch số tiền: đơn {$o->amount}, cổng báo {$paidAmount}", $payload);
                return 'mismatch';
            }
            Student::ensureWallet($o->student_code);
            DB::table('sm_wallets')->whereRaw('LOWER(student_code) = ?', [mb_strtolower($o->student_code)])
                ->update(['balance' => DB::raw('balance + ' . (int) $o->amount), 'updated_at' => now()]);
            DB::table('sm_wallet_tx')->where('gateway_ref', $ref)->update(['status' => 'success', 'amount' => (int) $o->amount]);
            DB::table('sw_orders')->where('id', $o->id)->update(['status' => 'paid', 'gateway_trans_id' => $transId, 'paid_at' => now()]);
            $this->event($ref, $source, true, '0', $paidAmount, 'Đã cộng tiền vào ví', $payload);
            return 'paid';
        });
    }

    public function markFailed(string $ref, string $source, string $note, string $status = 'failed', array $payload = []): void
    {
        DB::table('sw_orders')->where('order_ref', $ref)->where('status', 'pending')->update(['status' => $status]);
        DB::table('sm_wallet_tx')->where('gateway_ref', $ref)->where('status', 'pending')->update(['status' => 'failed']);
        $this->event($ref, $source, true, null, null, $note, $payload);
    }

    public function event(?string $ref, string $source, bool $verified, ?string $code, ?int $amount, string $note, array $payload = []): void
    {
        try {
            unset($payload['signature'], $payload['vnp_SecureHash']);
            DB::table('sw_events')->insert(['order_ref' => $ref, 'source' => $source, 'verified' => $verified ? 1 : 0, 'result_code' => $code, 'amount' => $amount,
                'note' => mb_substr($note, 0, 250), 'payload' => $payload ? mb_substr(json_encode($payload, JSON_UNESCAPED_UNICODE), 0, 4000) : null, 'ip' => request()->ip(), 'created_at' => now()]);
        } catch (\Throwable) {
        }
    }

    /** Kiểm tra lại một đơn của học sinh (MoMo: hỏi trực tiếp cổng; VNPay: trả trạng thái đã ghi nhận). */
    public function check(array $stu, string $ref): array
    {
        $o = DB::table('sw_orders')->where('order_ref', $ref)->whereRaw('LOWER(student_code) = ?', [mb_strtolower($stu['code'])])->first();
        if (!$o) throw new WalletException('Không tìm thấy giao dịch.', 404);
        if ($o->status === 'pending' && $o->method === 'momo' && $this->gw->configured('momo')) {
            $q = $this->gw->momoQuery($ref);
            if ($q) {
                $rc = (int) ($q['resultCode'] ?? -1);
                if ($rc === 0) {
                    $this->apply($ref, (int) ($q['amount'] ?? 0), isset($q['transId']) ? (string) $q['transId'] : null, 'momo_query', true, $q);
                } elseif (!in_array($rc, [1000, 7000, 7002, 9000], true)) {
                    $this->markFailed($ref, 'momo_query', 'MoMo báo mã ' . $rc . ': ' . ($q['message'] ?? ''), $rc === 1005 ? 'expired' : 'failed', $q);
                }
            }
        }
        if ($o->status === 'pending' && $o->expires_at < now()) $this->expireOld($stu['code']);
        return $this->view($ref);
    }

    public function view(string $ref): array
    {
        $o = DB::table('sw_orders')->where('order_ref', $ref)->first();
        $bal = $o ? (int) DB::table('sm_wallets')->whereRaw('LOWER(student_code) = ?', [mb_strtolower($o->student_code)])->value('balance') : 0;
        return $o ? ['order_ref' => $o->order_ref, 'status' => $o->status, 'amount' => (int) $o->amount, 'method' => $o->method, 'created_at' => $o->created_at, 'paid_at' => $o->paid_at, 'balance' => $bal] : [];
    }

    public function cancel(array $stu, string $ref): array
    {
        $o = DB::table('sw_orders')->where('order_ref', $ref)->whereRaw('LOWER(student_code) = ?', [mb_strtolower($stu['code'])])->first();
        if (!$o) throw new WalletException('Không tìm thấy giao dịch.', 404);
        if ($o->status !== 'pending') throw new WalletException('Chỉ hủy được giao dịch đang chờ thanh toán.');
        $this->markFailed($ref, 'student_cancel', 'Học sinh hủy đơn', 'cancelled');
        return $this->view($ref);
    }
}
