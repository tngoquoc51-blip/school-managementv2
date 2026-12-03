<?php

namespace Modules\StudentWallet\Support;

use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;

/** Xác định học sinh đang đăng nhập (middleware StudentToken của nhóm route /hs đặt attribute sm_account). */
final class Student
{
    /** @return array{code:string,id:int,name:string,class:?string} */
    public static function of(Request $r): array
    {
        $acc = $r->attributes->get('sm_account');
        $code = is_array($acc) ? ($acc['username'] ?? null) : (is_object($acc) ? ($acc->username ?? null) : null);
        if (!$code) {
            throw new WalletException('Chưa đăng nhập', 401);
        }
        $s = DB::table('sm_students')->whereRaw('LOWER(code) = ?', [mb_strtolower((string) $code)])->first(['id', 'code', 'full_name']);
        if (!$s) {
            throw new WalletException('Không tìm thấy hồ sơ học sinh của tài khoản này.', 404);
        }
        $yid = DB::table('sm_school_years')->where('is_current', 1)->orderByDesc('id')->value('id');
        $class = DB::table('sm_enrollments as e')->join('sm_classes as c', 'c.id', '=', 'e.class_id')
            ->where('e.student_id', $s->id)->when($yid, fn ($q) => $q->where('e.school_year_id', $yid))->orderByDesc('e.school_year_id')->value('c.name');
        return ['code' => (string) $s->code, 'id' => (int) $s->id, 'name' => (string) $s->full_name, 'class' => $class];
    }

    public static function ensureWallet(string $code): void
    {
        $exists = DB::table('sm_wallets')->whereRaw('LOWER(student_code) = ?', [mb_strtolower($code)])->exists();
        if (!$exists) {
            DB::table('sm_wallets')->insert(['student_code' => $code, 'balance' => 0, 'updated_at' => now()]);
        }
    }
}
