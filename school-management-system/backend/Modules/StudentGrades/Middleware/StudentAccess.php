<?php

namespace Modules\StudentGrades\Middleware;

use Closure;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;

/**
 * Tự xác thực token học sinh (sm_api_tokens -> sm_accounts -> sm_students).
 * Route KHÔNG cần thêm middleware auth. Gắn student_id vào request->attributes['sg_student'].
 */
class StudentAccess
{
    public function handle(Request $request, Closure $next)
    {
        $raw = $request->bearerToken();
        if (! $raw) return $this->deny('Chưa đăng nhập. Vui lòng đăng nhập cổng học sinh.');

        $cands = array_values(array_unique(array_filter([
            hash('sha256', $raw),
            str_contains($raw, '|') ? hash('sha256', explode('|', $raw, 2)[1]) : null,
            hash_hmac('sha256', $raw, (string) config('app.key')),
        ])));

        $row = null;
        try {
            $row = DB::table('sm_api_tokens as t')
                ->join('sm_accounts as a', 'a.id', '=', 't.account_id')
                ->join('sm_students as s', 's.id', '=', 'a.student_id')
                ->whereIn('t.token_hash', $cands)->where('t.expires_at', '>', now())->where('a.status', 'active')
                ->first(['s.id', 's.code', 's.full_name', 's.gender', 's.birth_date']);
        } catch (\Throwable $e) {}

        if (! $row) return $this->deny('Phiên đăng nhập học sinh không hợp lệ hoặc đã hết hạn. Hãy đăng nhập lại bằng tài khoản học sinh.');

        $request->attributes->set('sg_student', $row);
        return $next($request);
    }

    private function deny(string $m)
    {
        return response()->json(['success' => false, 'message' => $m], 401);
    }
}
