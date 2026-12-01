<?php

namespace Modules\NoticeCenter\Controllers;

use App\Core\Traits\ApiResponse;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Routing\Controller;
use Modules\NoticeCenter\Services\LearningService;
use Modules\Roster\Services\RosterSupport;
use Symfony\Component\HttpFoundation\StreamedResponse;

class LearningController extends Controller
{
    use ApiResponse;

    private const FILTERS = ['class_id', 'grade', 'level', 'risk', 'follow', 'search', 'sort', 'dir'];

    public function __construct(private LearningService $service, private RosterSupport $support) {}

    private function year(Request $r): int
    {
        return $this->support->resolveYear($r->integer('year_id') ?: null);
    }

    private function sem(Request $r): int
    {
        return $r->integer('semester') ?: 3;
    }

    public function summary(Request $request): JsonResponse
    {
        return $this->success($this->service->summary($this->year($request), $this->sem($request)));
    }

    public function homerooms(Request $request): JsonResponse
    {
        return $this->success($this->service->homerooms($this->year($request), $this->sem($request)));
    }

    public function students(Request $request): JsonResponse
    {
        $p = $this->service->schoolTracking($this->year($request), $this->sem($request), $request->only(self::FILTERS), max(5, min((int) $request->query('per_page', 20), 100)));

        return $this->success(['items' => $p->getCollection()->values()->all(),
            'meta' => ['current_page' => $p->currentPage(), 'last_page' => $p->lastPage(), 'per_page' => $p->perPage(), 'total' => $p->total(), 'from' => $p->firstItem(), 'to' => $p->lastItem()]]);
    }

    public function classDetail(Request $request, int $classId): JsonResponse
    {
        return $this->success($this->service->classTracking($classId, $this->sem($request)));
    }

    public function student(Request $request, int $studentId): JsonResponse
    {
        return $this->success($this->service->studentDetail($studentId, $this->year($request), $this->sem($request)));
    }

    public function sync(Request $request): JsonResponse
    {
        $r = $this->service->sync($this->year($request));

        return $this->success($r, "Đã đồng bộ học lực {$r['students']} học sinh" . ($r['integrity']['ok'] ? ' — không có dữ liệu trùng' : ' — phát hiện dữ liệu trùng'));
    }

    public function integrity(Request $request): JsonResponse
    {
        return $this->success($this->service->integrity($this->year($request)));
    }

    public function follow(Request $request, int $trackingId): JsonResponse
    {
        $d = $request->validate(['status' => 'required|in:none,open,contacted,resolved', 'note' => 'nullable|string|max:500']);

        return $this->success($this->service->updateFollow($trackingId, $d['status'], $d['note'] ?? null), 'Đã cập nhật tình trạng theo dõi');
    }

    public function alerts(Request $request): JsonResponse
    {
        $d = $request->validate(['student_ids' => 'required|array|min:1|max:200', 'student_ids.*' => 'integer', 'include_homeroom' => 'boolean', 'semester' => 'nullable|integer|in:1,2,3', 'year_id' => 'nullable|integer']);
        $r = $this->service->sendAlerts($this->year($request), $this->sem($request), $d['student_ids'], (bool) ($d['include_homeroom'] ?? true));

        return $this->success($r, "Đã gửi {$r['created']} cảnh báo riêng cho từng học sinh");
    }

    public function digest(Request $request): JsonResponse
    {
        $d = $request->validate(['class_ids' => 'nullable|array', 'class_ids.*' => 'integer']);
        $r = $this->service->sendHomeroomDigest($this->year($request), $this->sem($request), $d['class_ids'] ?? []);

        return $this->success($r, "Đã gửi báo cáo học lực cho {$r['created']} giáo viên chủ nhiệm");
    }

    public function export(Request $request): StreamedResponse
    {
        $rows = $this->service->export($this->year($request), $this->sem($request), $request->only(self::FILTERS));

        return response()->streamDownload(function () use ($rows) {
            $o = fopen('php://output', 'w');
            fwrite($o, "\xEF\xBB\xBF");
            fputcsv($o, ['Lớp', 'Mã HS', 'Họ tên', 'ĐTB', 'Học lực', 'Hạnh kiểm', 'Hạng lớp', 'Hạng khối', 'Hạng trường', 'Môn dưới 5.0', 'Mức cảnh báo', 'Theo dõi']);
            foreach ($rows as $r) {
                fputcsv($o, [$r['class_name'], $r['code'], $r['full_name'], $r['avg_score'], $r['academic_level'], $r['conduct'], $r['class_rank'], $r['grade_rank'], $r['school_rank'], $r['weak_subjects'],
                    ['none' => 'Bình thường', 'watch' => 'Theo dõi', 'high' => 'Cần hỗ trợ'][$r['risk_level']] ?? '', $r['follow_status']]);
            }
            fclose($o);
        }, 'hoc_luc_' . date('Ymd_His') . '.csv', ['Content-Type' => 'text/csv; charset=UTF-8']);
    }
}
