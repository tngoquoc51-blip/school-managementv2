<?php

namespace Modules\Cashbook\Support;

use Illuminate\Http\Request;

/** Hằng số dùng chung của module Sổ quỹ. */
final class CashMeta
{
    public const METHODS = ['cash' => 'Tiền mặt', 'bank_transfer' => 'Chuyển khoản', 'card' => 'Thẻ', 'ewallet' => 'Ví điện tử'];
    public const ACCOUNT_TYPES = ['cash' => 'Tiền mặt', 'bank' => 'Ngân hàng', 'ewallet' => 'Ví điện tử'];
    public const DIRECTIONS = ['in' => 'Phiếu thu', 'out' => 'Phiếu chi', 'transfer' => 'Chuyển quỹ'];
    public const STATUSES = ['draft' => 'Bản nháp', 'pending' => 'Chờ duyệt', 'approved' => 'Đã ghi sổ', 'rejected' => 'Từ chối', 'void' => 'Đã hủy'];
    public const DENOMINATIONS = [500000, 200000, 100000, 50000, 20000, 10000, 5000, 2000, 1000];

    /** Tên người thao tác: thử lần lượt user của request, thuộc tính do middleware kế toán gắn vào, rồi mặc định. */
    public static function actor(?Request $r = null): string
    {
        $r ??= request();
        $cands = [];
        try { $cands[] = $r->user(); } catch (\Throwable) { /* guard không có */ }
        foreach (['staff', 'fee_staff', 'kt_staff', 'account', 'user', 'auth_user'] as $k) {
            $cands[] = $r->attributes->get($k);
        }
        foreach ($cands as $u) {
            if (! $u) continue;
            $u = is_array($u) ? (object) $u : $u;
            foreach (['full_name', 'name', 'display_name', 'username', 'email'] as $f) {
                $v = $u->{$f} ?? null;
                if (is_string($v) && $v !== '') return mb_substr($v, 0, 80);
            }
        }

        return 'Kế toán';
    }
}
