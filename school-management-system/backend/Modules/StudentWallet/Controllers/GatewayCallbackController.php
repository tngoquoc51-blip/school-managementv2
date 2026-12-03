<?php

namespace Modules\StudentWallet\Controllers;

use Illuminate\Http\Request;
use Illuminate\Routing\Controller;
use Modules\StudentWallet\Services\GatewayService;
use Modules\StudentWallet\Services\TopupService;

/** Địa chỉ công khai cho MoMo / VNPay gọi về. Mọi thay đổi số dư chỉ xảy ra sau khi chữ ký hợp lệ. */
class GatewayCallbackController extends Controller
{
    public function __construct(private GatewayService $gw, private TopupService $topup) {}

    /** POST /hs/wallet/momo/ipn */
    public function momoIpn(Request $r)
    {
        $d = $r->all();
        $ref = (string) ($d['orderId'] ?? '');
        if ($ref === '' || !$this->gw->momoVerifyIpn($d)) {
            $this->topup->event($ref ?: null, 'momo_ipn', false, null, isset($d['amount']) ? (int) $d['amount'] : null, 'Chữ ký IPN không hợp lệ', $d);
            return response()->json(['message' => 'invalid signature'], 400);
        }
        if ((int) ($d['resultCode'] ?? -1) === 0) {
            $this->topup->apply($ref, (int) ($d['amount'] ?? 0), isset($d['transId']) ? (string) $d['transId'] : null, 'momo_ipn', true, $d);
        } else {
            $this->topup->markFailed($ref, 'momo_ipn', 'MoMo báo mã ' . ($d['resultCode'] ?? '?') . ': ' . ($d['message'] ?? ''), 'failed', $d);
        }
        return response('', 204); // MoMo yêu cầu phản hồi 204
    }

    /** GET /hs/wallet/vnpay/return – trình duyệt học sinh được VNPay chuyển về */
    public function vnpayReturn(Request $r)
    {
        $q = $r->query();
        $front = $this->gw->frontendUrl();
        $ref = (string) ($q['vnp_TxnRef'] ?? '');
        if (!GatewayService::vnpayVerify($q, (string) env('VNP_HASH_SECRET'))) {
            $this->topup->event($ref ?: null, 'vnpay_return', false, null, null, 'Chữ ký return không hợp lệ', $q);
            return redirect($front . '?pay=invalid');
        }
        $code = (string) ($q['vnp_ResponseCode'] ?? '');
        if ($code === '00' && ($q['vnp_TransactionStatus'] ?? '00') === '00') {
            $res = $this->topup->apply($ref, (int) round(((int) ($q['vnp_Amount'] ?? 0)) / 100), (string) ($q['vnp_TransactionNo'] ?? ''), 'vnpay_return', true, $q);
            return redirect($front . '?pay=' . ($res === 'mismatch' ? 'mismatch' : 'success') . '&order=' . urlencode($ref));
        }
        $this->topup->markFailed($ref, 'vnpay_return', 'VNPay báo mã ' . $code, $code === '24' ? 'cancelled' : 'failed', $q);
        return redirect($front . '?pay=' . ($code === '24' ? 'cancelled' : 'failed') . '&order=' . urlencode($ref));
    }

    /** GET /hs/wallet/vnpay/ipn – VNPay gọi máy chủ (cấu hình URL này trong cổng merchant sandbox) */
    public function vnpayIpn(Request $r)
    {
        $q = $r->query();
        $ref = (string) ($q['vnp_TxnRef'] ?? '');
        if (!GatewayService::vnpayVerify($q, (string) env('VNP_HASH_SECRET'))) {
            $this->topup->event($ref ?: null, 'vnpay_ipn', false, null, null, 'Chữ ký IPN không hợp lệ', $q);
            return response()->json(['RspCode' => '97', 'Message' => 'Invalid signature']);
        }
        $o = \Illuminate\Support\Facades\DB::table('sw_orders')->where('order_ref', $ref)->first();
        if (!$o) return response()->json(['RspCode' => '01', 'Message' => 'Order not found']);
        $amount = (int) round(((int) ($q['vnp_Amount'] ?? 0)) / 100);
        if ((int) $o->amount !== $amount) return response()->json(['RspCode' => '04', 'Message' => 'Invalid amount']);
        if ($o->status === 'paid') return response()->json(['RspCode' => '02', 'Message' => 'Order already confirmed']);
        if (($q['vnp_ResponseCode'] ?? '') === '00' && ($q['vnp_TransactionStatus'] ?? '00') === '00') {
            $this->topup->apply($ref, $amount, (string) ($q['vnp_TransactionNo'] ?? ''), 'vnpay_ipn', true, $q);
        } else {
            $this->topup->markFailed($ref, 'vnpay_ipn', 'VNPay báo mã ' . ($q['vnp_ResponseCode'] ?? '?'), 'failed', $q);
        }
        return response()->json(['RspCode' => '00', 'Message' => 'Confirm Success']);
    }
}
