<?php

namespace App\Http\Controllers\Api\Bgh;

use App\Services\Bgh\StudentHubService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Routing\Controller;

class StudentHubController extends Controller
{
    public function __construct(private StudentHubService $svc) {}

    private function staff(Request $r): ?string { return ((array) $r->attributes->get('sm_staff'))['name'] ?? null; }
    private function per(Request $r): int { return max(5, min((int) $r->query('per', 15), 100)); }

    public function meta(): JsonResponse { return response()->json(['data' => $this->svc->meta()]); }

    public function index(Request $r): JsonResponse
    {
        $o = $this->svc->list($r->only(['q', 'grade', 'class_id', 'gender']), $this->per($r));
        return response()->json(['data' => $o['items'], 'meta' => $o['meta']]);
    }

    public function show(int $id): JsonResponse { return response()->json(['data' => $this->svc->show($id)]); }

    public function store(Request $r): JsonResponse
    {
        $d = $r->validate([
            'full_name' => 'required|string|max:80', 'gender' => 'required|in:Nam,Nữ', 'birth_date' => 'required|date|before:today',
            'type' => 'nullable|in:admission,transfer_in,repeat', 'grade' => 'nullable|integer|in:10,11,12',
            'note' => 'nullable|string|max:255', 'create_account' => 'nullable|boolean',
        ]);
        return response()->json(['data' => $this->svc->create($d, $this->staff($r)), 'message' => 'Đã thêm học sinh.'], 201);
    }

    public function update(Request $r, int $id): JsonResponse
    {
        $d = $r->validate(['full_name' => 'sometimes|string|max:80', 'gender' => 'sometimes|in:Nam,Nữ', 'birth_date' => 'sometimes|date|before:today']);
        $this->svc->update($id, $d, $this->staff($r));
        return response()->json(['message' => 'Đã cập nhật hồ sơ.']);
    }

    public function destroy(int $id): JsonResponse { $this->svc->delete($id); return response()->json(['message' => 'Đã xóa học sinh.']); }

    public function move(Request $r, int $id): JsonResponse
    {
        $d = $r->validate(['class_id' => 'required|integer']);
        return response()->json(['data' => $this->svc->move($id, (int) $d['class_id'], $this->staff($r)), 'message' => 'Đã chuyển lớp.']);
    }

    public function graduate(Request $r): JsonResponse
    {
        return response()->json(['data' => $this->svc->graduate($r->boolean('apply'), $this->staff($r))]);
    }

    public function alumni(Request $r): JsonResponse
    {
        $o = $this->svc->alumni($r->only(['year', 'q']), $this->per($r));
        return response()->json(['data' => $o['items'], 'meta' => $o['meta']]);
    }

    public function resetPassword(Request $r, int $id): JsonResponse
    {
        return response()->json(['data' => $this->svc->resetPassword($id, $this->staff($r)), 'message' => 'Đã cấp lại mật khẩu.']);
    }

    public function account(Request $r, int $id): JsonResponse
    {
        $d = $r->validate(['lock' => 'required|boolean']);
        $this->svc->setAccountStatus($id, (bool) $d['lock'], $this->staff($r));
        return response()->json(['message' => $d['lock'] ? 'Đã khóa tài khoản.' : 'Đã mở khóa tài khoản.']);
    }
}
