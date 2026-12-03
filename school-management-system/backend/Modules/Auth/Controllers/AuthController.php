<?php

namespace Modules\Auth\Controllers;

use Illuminate\Http\Request;
use Illuminate\Routing\Controller;
use Modules\Auth\Services\AuthService;

class AuthController extends Controller
{
    public function __construct(private AuthService $auth) {}

    public function login(Request $request)
    {
        // Frontend cũ gửi "email", frontend mới gửi "identifier" - nhận cả hai
        $data = $request->validate([
            'identifier' => 'required_without:email|nullable|string|max:191',
            'email'      => 'required_without:identifier|nullable|string|max:191',
            'password'   => 'required|string|max:255',
        ]);

        return response()->json(
            $this->auth->login($request, $data['identifier'] ?? $data['email'], $data['password'])
        );
    }

    public function logout(Request $request)
    {
        $request->user()->currentAccessToken()->delete();
        return response()->json(['message' => 'Đăng xuất thành công']);
    }

    public function me(Request $request)
    {
        $user = $request->user();
        return response()->json([
            'user' => $user,
            'roles' => $user->getRoleNames(),
            'permissions' => $user->getAllPermissions()->pluck('name'),
        ]);
    }
}
