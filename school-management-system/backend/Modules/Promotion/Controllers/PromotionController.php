<?php

namespace Modules\Promotion\Controllers;

use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Routing\Controller;
use Modules\Promotion\Services\PromotionService;
use Modules\Promotion\Support\PromotionException;
use Modules\Promotion\Support\Staff;

class PromotionController extends Controller
{
    public function __construct(private PromotionService $svc) {}

    private function run(callable $fn, string $message = 'OK', int $status = 200): JsonResponse
    {
        try {
            return response()->json(['success' => true, 'message' => $message, 'data' => $fn()], $status);
        } catch (PromotionException $e) {
            return response()->json(['success' => false, 'message' => $e->getMessage(), 'errors' => $e->errors], $e->status);
        }
    }

    private function year(Request $r): ?int { return $r->query('year_id') ? (int) $r->query('year_id') : ($r->input('year_id') ? (int) $r->input('year_id') : null); }

    public function meta(Request $r): JsonResponse { return $this->run(fn () => $this->svc->meta(Staff::me($r), $this->year($r))); }
    public function overview(Request $r): JsonResponse { return $this->run(fn () => $this->svc->overview($this->year($r))); }
    public function classDetail(Request $r, int $id): JsonResponse { return $this->run(fn () => $this->svc->classDetail($id, $this->year($r))); }
    public function student(Request $r, int $id): JsonResponse { return $this->run(fn () => $this->svc->student($id, $this->year($r))); }
    public function search(Request $r): JsonResponse { return $this->run(fn () => $this->svc->search((string) $r->query('q', ''), $this->year($r))); }

    public function decide(Request $r): JsonResponse
    {
        $d = $r->validate(['class_id' => 'required|integer', 'student_ids' => 'required|array|min:1|max:200', 'student_ids.*' => 'integer',
            'final_result' => 'required|in:promote,retake,retain', 'reason' => 'nullable|string|max:500']);
        return $this->run(fn () => $this->svc->decide(Staff::me($r), $this->year($r) ?? 0, (int) $d['class_id'], $d['student_ids'], $d['final_result'], $d['reason'] ?? null), 'Đã lưu quyết định.');
    }

    public function applyAuto(Request $r, int $id): JsonResponse { return $this->run(fn () => $this->svc->applyAuto(Staff::me($r), $this->year($r) ?? 0, $id), 'Đã áp dụng gợi ý hệ thống.'); }
    public function lock(Request $r, int $id): JsonResponse { return $this->run(fn () => $this->svc->lock(Staff::me($r), $this->year($r) ?? 0, $id, $r->input('note')), 'Đã khóa sổ lớp.'); }
    public function unlock(Request $r, int $id): JsonResponse { return $this->run(fn () => $this->svc->unlock(Staff::me($r), $this->year($r) ?? 0, $id, $r->input('note')), 'Đã mở khóa lớp.'); }

    public function retakes(Request $r): JsonResponse
    {
        return $this->run(fn () => $this->svc->retakes($this->year($r), $r->query('status'), $r->query('class_id') ? (int) $r->query('class_id') : null));
    }

    public function saveRetake(Request $r, int $id): JsonResponse
    {
        $d = $r->validate(['score' => 'nullable|numeric|min:0|max:10', 'exam_date' => 'nullable|date']);
        return $this->run(fn () => $this->svc->saveRetake(Staff::me($r), $id, isset($d['score']) ? (float) $d['score'] : null, $d['exam_date'] ?? null), 'Đã lưu điểm thi lại.');
    }

    public function audits(Request $r): JsonResponse
    {
        return $this->run(fn () => $this->svc->audits($this->year($r), $r->query('class_id') ? (int) $r->query('class_id') : null, (int) $r->query('page', 1)));
    }

    public function export(Request $r)
    {
        $csv = $this->svc->csv($this->year($r), $r->query('class_id') ? (int) $r->query('class_id') : null);
        return response($csv, 200, ['Content-Type' => 'text/csv; charset=UTF-8', 'Content-Disposition' => 'attachment; filename="xet-len-lop.csv"']);
    }
}
