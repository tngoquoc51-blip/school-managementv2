<?php

namespace Modules\TeacherGrade\Controllers;

use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Routing\Controller;
use Modules\TeacherGrade\Exceptions\GradeException;
use Modules\TeacherGrade\Services\UnlockRequestService;

/** Giáo vụ / BGH duyệt yêu cầu mở khóa nhập điểm. Đăng nhập Admin (Sanctum) + middleware AcademicStaff. */
class AdminUnlockController extends Controller
{
    public function __construct(private UnlockRequestService $svc) {}

    public function index(Request $r): JsonResponse
    {
        $status = in_array($r->query('status'), ['pending', 'approved', 'rejected', 'cancelled', 'all'], true) ? $r->query('status') : 'pending';

        return response()->json(['success' => true, 'message' => 'OK', 'data' => [
            'items' => $this->svc->listAll($status), 'counts' => $this->svc->counts(),
        ]]);
    }

    public function decide(Request $r, int $id): JsonResponse
    {
        $d = $r->validate(['decision' => 'required|in:approve,reject', 'hours' => 'nullable|integer|min:1|max:336', 'note' => 'nullable|string|max:255']);
        $u = $r->user();
        try {
            $res = $this->svc->resolve($u?->id, (string) ($u->name ?? $u->email ?? 'Quản trị'), $id, $d['decision'], (int) ($d['hours'] ?? 48), $d['note'] ?? null);

            return response()->json(['success' => true, 'message' => $d['decision'] === 'approve' ? 'Đã duyệt và mở khóa' : 'Đã từ chối yêu cầu', 'data' => $res]);
        } catch (GradeException $e) {
            return response()->json(['success' => false, 'message' => $e->getMessage()], $e->status);
        }
    }
}
