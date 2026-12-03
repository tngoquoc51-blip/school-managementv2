<?php

namespace Modules\StudentExams\Middleware;

use Closure;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;

/**
 * Xác thực cho Cổng Học sinh. Nhận token Bearer của học sinh theo 2 cách (giống phần đăng nhập học sinh sẵn có):
 *   1) bảng sm_api_tokens (token_hash = sha256 của token) → sm_accounts → sm_students
 *   2) Sanctum PersonalAccessToken mà đối tượng sở hữu có student_id
 * Chỉ trả dữ liệu của CHÍNH học sinh đang đăng nhập (student_id lấy từ token, không nhận từ client).
 */
class StudentAuth
{
    public function handle(Request $request, Closure $next)
    {
        $token = $request->bearerToken() ?: $request->query('access_token');
        if (! $token) return $this->deny('Chưa đăng nhập');

        $who = $this->viaTokenTable($token) ?? $this->viaSanctum($token);
        if (! $who) return $this->deny('Phiên đăng nhập hết hạn hoặc không hợp lệ. Hãy đăng nhập lại bằng tài khoản học sinh.');

        $request->attributes->set('student', $who);
        return $next($request);
    }

    private function viaTokenTable(string $token): ?array
    {
        try {
            $row = DB::table('sm_api_tokens as t')
                ->join('sm_accounts as a', 'a.id', '=', 't.account_id')
                ->join('sm_students as s', 's.id', '=', 'a.student_id')
                ->where('t.token_hash', hash('sha256', $token))
                ->where('t.expires_at', '>', date('Y-m-d H:i:s'))
                ->where('a.status', 'active')
                ->first(['s.id', 's.code', 's.full_name', 'a.id as account_id']);
            return $row ? ['id' => (int) $row->id, 'code' => $row->code, 'full_name' => $row->full_name, 'account_id' => (int) $row->account_id] : null;
        } catch (\Throwable $e) {
            return null;
        }
    }

    private function viaSanctum(string $token): ?array
    {
        try {
            $pat = \Laravel\Sanctum\PersonalAccessToken::findToken($token);
            if (! $pat || ($pat->expires_at && $pat->expires_at->isPast())) return null;
            $u = $pat->tokenable;
            $sid = $u ? ($u->student_id ?? null) : null;
            if (! $sid) return null;
            $s = DB::table('sm_students')->where('id', $sid)->first(['id', 'code', 'full_name']);
            return $s ? ['id' => (int) $s->id, 'code' => $s->code, 'full_name' => $s->full_name, 'account_id' => (int) $u->getAuthIdentifier()] : null;
        } catch (\Throwable $e) {
            return null;
        }
    }

    private function deny(string $msg)
    {
        return response()->json(['success' => false, 'message' => $msg, 'errors' => null], 401);
    }
}
