<?php

namespace Modules\StudentWallet\Services;

use Illuminate\Support\Facades\Http;
use Illuminate\Support\Facades\Log;
use Modules\StudentWallet\Support\WalletException;

/** Giao tiếp MoMo / VNPay sandbox: tạo đơn, kiểm tra chữ ký, truy vấn trạng thái. */
class GatewayService
{
    public function configured(string $method): bool
    {
        return $method === 'momo'
            ? (env('MOMO_PARTNER_CODE') && env('MOMO_ACCESS_KEY') && env('MOMO_SECRET_KEY'))
            : (env('VNP_TMN_CODE') && env('VNP_HASH_SECRET'));
    }

    public function frontendUrl(): string
    {
        return rtrim((string) env('WALLET_FRONTEND_URL', env('VNP_FRONTEND_RETURN', 'http://localhost:3000/student/fees/wallet')), '/');
    }

    // ------------------------------------------------------------------ MoMo
    public function momoCreate(string $orderRef, int $amount, string $info): string
    {
        $partner = (string) env('MOMO_PARTNER_CODE');
        $access = (string) env('MOMO_ACCESS_KEY');
        $secret = (string) env('MOMO_SECRET_KEY');
        $endpoint = (string) env('MOMO_ENDPOINT', 'https://test-payment.momo.vn/v2/gateway/api/create');
        $ipn = (string) env('MOMO_IPN_URL', rtrim((string) env('APP_URL'), '/') . '/api/hs/wallet/momo/ipn');
        $redirect = (string) env('MOMO_REDIRECT_URL', $this->frontendUrl());
        $type = (string) env('MOMO_REQUEST_TYPE', 'payWithATM');

        $raw = "accessKey=$access&amount=$amount&extraData=&ipnUrl=$ipn&orderId=$orderRef&orderInfo=$info&partnerCode=$partner&redirectUrl=$redirect&requestId=$orderRef&requestType=$type";
        $payload = [
            'partnerCode' => $partner, 'partnerName' => 'THPT Wallet', 'storeId' => 'THPT_Store', 'requestId' => $orderRef, 'amount' => $amount,
            'orderId' => $orderRef, 'orderInfo' => $info, 'redirectUrl' => $redirect, 'ipnUrl' => $ipn, 'lang' => 'vi', 'extraData' => '',
            'requestType' => $type, 'signature' => hash_hmac('sha256', $raw, $secret),
        ];
        try {
            $res = Http::timeout(30)->acceptJson()->asJson()->post($endpoint, $payload);
            $json = $res->json() ?? [];
            if ((int) ($json['resultCode'] ?? -1) === 0 && !empty($json['payUrl'])) {
                return (string) $json['payUrl'];
            }
            Log::warning('MoMo create failed', ['res' => $json]);
            throw new WalletException('MoMo từ chối tạo giao dịch: ' . ($json['message'] ?? 'không rõ lý do'), 502);
        } catch (WalletException $e) {
            throw $e;
        } catch (\Throwable $e) {
            Log::error('MoMo create error: ' . $e->getMessage());
            throw new WalletException('Không kết nối được cổng MoMo. Vui lòng thử lại sau.', 502);
        }
    }

    /** Chuỗi ký của thông báo IPN MoMo (các trường theo thứ tự chữ cái, theo tài liệu MoMo v2). */
    public static function momoIpnRaw(array $d, string $accessKey): string
    {
        $g = fn (string $k) => (string) ($d[$k] ?? '');
        return 'accessKey=' . $accessKey . '&amount=' . $g('amount') . '&extraData=' . $g('extraData') . '&message=' . $g('message')
            . '&orderId=' . $g('orderId') . '&orderInfo=' . $g('orderInfo') . '&orderType=' . $g('orderType') . '&partnerCode=' . $g('partnerCode')
            . '&payType=' . $g('payType') . '&requestId=' . $g('requestId') . '&responseTime=' . $g('responseTime') . '&resultCode=' . $g('resultCode')
            . '&transId=' . $g('transId');
    }

    public function momoVerifyIpn(array $d): bool
    {
        $secret = (string) env('MOMO_SECRET_KEY');
        $sig = (string) ($d['signature'] ?? '');
        if ($secret === '' || $sig === '') return false;
        return hash_equals(hash_hmac('sha256', self::momoIpnRaw($d, (string) env('MOMO_ACCESS_KEY')), $secret), $sig);
    }

    /** Hỏi MoMo trạng thái đơn (dùng khi chạy localhost không nhận được IPN). @return array<string,mixed>|null */
    public function momoQuery(string $orderRef): ?array
    {
        $partner = (string) env('MOMO_PARTNER_CODE');
        $access = (string) env('MOMO_ACCESS_KEY');
        $secret = (string) env('MOMO_SECRET_KEY');
        $endpoint = (string) env('MOMO_QUERY_ENDPOINT', 'https://test-payment.momo.vn/v2/gateway/api/query');
        $requestId = $orderRef . '_q' . time();
        $raw = "accessKey=$access&orderId=$orderRef&partnerCode=$partner&requestId=$requestId";
        try {
            $res = Http::timeout(20)->acceptJson()->asJson()->post($endpoint, [
                'partnerCode' => $partner, 'requestId' => $requestId, 'orderId' => $orderRef, 'lang' => 'vi', 'signature' => hash_hmac('sha256', $raw, $secret),
            ]);
            return $res->json();
        } catch (\Throwable $e) {
            Log::warning('MoMo query error: ' . $e->getMessage());
            return null;
        }
    }

    // ----------------------------------------------------------------- VNPay
    public function vnpayCreate(string $orderRef, int $amount, string $ip, string $info, int $ttlMinutes = 30): string
    {
        $tz = new \DateTimeZone('Asia/Ho_Chi_Minh');
        $now = new \DateTime('now', $tz);
        $exp = (clone $now)->modify("+{$ttlMinutes} minutes");
        $input = [
            'vnp_Version' => '2.1.0', 'vnp_TmnCode' => (string) env('VNP_TMN_CODE'), 'vnp_Amount' => $amount * 100, 'vnp_Command' => 'pay',
            'vnp_CreateDate' => $now->format('YmdHis'), 'vnp_CurrCode' => 'VND', 'vnp_IpAddr' => $ip ?: '127.0.0.1', 'vnp_Locale' => 'vn',
            'vnp_OrderInfo' => $info, 'vnp_OrderType' => 'other',
            'vnp_ReturnUrl' => (string) env('VNP_RETURN_URL', rtrim((string) env('APP_URL'), '/') . '/api/hs/wallet/vnpay/return'),
            'vnp_TxnRef' => $orderRef, 'vnp_ExpireDate' => $exp->format('YmdHis'),
        ];
        ksort($input);
        $pairs = [];
        foreach ($input as $k => $v) $pairs[] = urlencode($k) . '=' . urlencode((string) $v);
        $query = implode('&', $pairs);
        $hash = hash_hmac('sha512', $query, (string) env('VNP_HASH_SECRET'));
        return (string) env('VNP_URL', 'https://sandbox.vnpayment.vn/paymentv2/vpcpay.html') . '?' . $query . '&vnp_SecureHash=' . $hash;
    }

    /** Kiểm tra chữ ký tham số VNPay gọi về (return / IPN). Chấp nhận cả cách ký có và không có tham số rỗng. */
    public static function vnpayVerify(array $q, string $secret): bool
    {
        $given = (string) ($q['vnp_SecureHash'] ?? '');
        if ($given === '' || $secret === '') return false;
        $data = [];
        foreach ($q as $k => $v) {
            if (str_starts_with((string) $k, 'vnp_') && $k !== 'vnp_SecureHash' && $k !== 'vnp_SecureHashType') $data[$k] = (string) $v;
        }
        ksort($data);
        foreach ([false, true] as $skipEmpty) {
            $pairs = [];
            foreach ($data as $k => $v) {
                if ($skipEmpty && $v === '') continue;
                $pairs[] = urlencode($k) . '=' . urlencode($v);
            }
            if (hash_equals(hash_hmac('sha512', implode('&', $pairs), $secret), strtolower($given))) return true;
        }
        return false;
    }
}
