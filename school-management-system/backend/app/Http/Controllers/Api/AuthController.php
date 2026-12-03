<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\User;
use Illuminate\Http\Request;
use Modules\Auth\Services\AuthService;

class AuthController extends Controller
{
    public function login(Request $request, AuthService $auth)
    {
        $login = trim((string) (
            $request->input('identifier')
            ?? $request->input('login')
            ?? $request->input('email')
            ?? $request->input('username')
            ?? ''
        ));
        $password = (string) $request->input('password', '');

        if ($login === '' || $password === '') {
            return response()->json([
                'success' => false,
                'message' => 'Vui lòng nhập mã đăng nhập và mật khẩu',
            ], 422);
        }

        // Khóa tạm / khóa hẳn / chặn IP / kiểm tra vai trò đều nằm trong AuthService.
        // Đăng nhập thất bại sẽ tự trả JSON lỗi (401, 403, 423, 429).
        $result = $auth->login($request, $login, $password);

        // Cảnh báo đăng nhập cho tài khoản quản trị / BGH (giữ nguyên tính năng cũ)
        if (array_intersect($result['roles'], ['super_admin', 'admin', 'principal', 'vice_principal'])) {
            try {
                $user = User::find($result['user']['id']);
                if ($user) {
                    \App\Support\AdminNotifier::loginAlert($user, $request);
                }
            } catch (\Throwable $e) {
                // Lỗi thông báo không được làm hỏng đăng nhập
            }
        }

        return response()->json($result);
    }
}
