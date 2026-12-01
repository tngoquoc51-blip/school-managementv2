<?php

namespace App\Http\Controllers\Api\Academic;

use App\Services\Academic\ReportService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Routing\Controller;

/** Báo cáo thống kê (Giáo vụ): /api/gv/reports-hub/... — qua StaffToken (Giáo vụ / Hiệu trưởng / Phó hiệu trưởng / Quản trị). */
class ReportHubController extends Controller
{
    public function __construct(private ReportService $svc) {}

    private function who(Request $r): ?string { $s = (array) $r->attributes->get('sm_staff'); return $s['full_name'] ?? $s['name'] ?? $s['username'] ?? null; }
    private function ok($data = null, ?string $msg = null): JsonResponse { return response()->json(['data' => $data, 'message' => $msg]); }
    private function g(Request $r): ?int { return in_array((int) $r->query('grade'), [10, 11, 12], true) ? (int) $r->query('grade') : null; }

    public function meta(): JsonResponse { return $this->ok($this->svc->meta()); }
    public function overview(Request $r): JsonResponse { return $this->ok($this->svc->overview($r->query('semester'), $this->g($r), $r->query('class_id') ? (int) $r->query('class_id') : null)); }
    public function classes(Request $r): JsonResponse { return $this->ok($this->svc->classes($r->query('semester'), $this->g($r))); }
    public function classDetail(Request $r, int $id): JsonResponse { return $this->ok($this->svc->classDetail($id, $r->query('semester'))); }
    public function subjects(Request $r): JsonResponse { return $this->ok($this->svc->subjects($r->query('semester'), $this->g($r))); }
    public function ranking(Request $r): JsonResponse { return $this->ok($this->svc->ranking($r->query('semester'), $this->g($r))); }

    public function attention(Request $r): JsonResponse
    {
        $reason = in_array($r->query('reason'), ['rank', 'conduct', 'drop', 'absent'], true) ? $r->query('reason') : null;
        return $this->ok($this->svc->attention($r->query('semester'), $this->g($r), $r->query('class_id') ? (int) $r->query('class_id') : null, $reason, $r->query('q'), max(1, (int) $r->query('page', 1)), max(5, min((int) $r->query('per', 15), 100))));
    }

    public function followAdd(Request $r): JsonResponse
    {
        $d = $r->validate(['student_id' => 'required|integer', 'note' => 'required|string|min:3|max:500']);
        return $this->ok(['id' => $this->svc->followAdd((int) $d['student_id'], $d['note'], $this->who($r))], 'Đã thêm ghi chú theo dõi.');
    }

    public function followDone(Request $r, int $id): JsonResponse { $this->svc->followDone($id, $this->who($r)); return $this->ok(null, 'Đã đánh dấu hoàn tất theo dõi.'); }
    public function followDelete(int $id): JsonResponse { $this->svc->followDelete($id); return $this->ok(null, 'Đã xóa ghi chú.'); }
}
