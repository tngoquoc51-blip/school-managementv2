<?php

namespace App\Http\Controllers\Api\Budget;

use App\Services\Budget\BudgetService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Routing\Controller;

/** Dự toán ngân sách (Kế toán): /api/kt/budget/... — dùng FeeStaffToken (Kế toán / Hiệu trưởng / Phó hiệu trưởng / Quản trị). */
class BudgetController extends Controller
{
    public function __construct(private BudgetService $svc) {}

    private function staff(Request $r): array { return (array) $r->attributes->get('kt_staff'); }
    private function name(Request $r): ?string { return $this->staff($r)['name'] ?? null; }
    private function canApprove(Request $r): bool { return (bool) preg_match('/admin|principal|hieu|vice|pho|bgh/i', (string) ($this->staff($r)['role'] ?? '')); }
    private function year(Request $r): int
    {
        $id = (int) $r->query('year_id');
        if ($id) return $id;
        $m = $this->svc->meta(false);
        return (int) $m['current_year_id'];
    }
    private function ok($data = null, string $msg = null): JsonResponse { return response()->json(['data' => $data, 'message' => $msg]); }

    public function meta(Request $r): JsonResponse { return $this->ok($this->svc->meta($this->canApprove($r))); }
    public function overview(Request $r): JsonResponse { BudgetService::ensureSchema(); return $this->ok($this->svc->overview($this->year($r))); }
    public function revenue(Request $r): JsonResponse { return $this->ok($this->svc->revenue($this->year($r))); }
    public function plan(Request $r): JsonResponse { return $this->ok($this->svc->plan($this->year($r))); }

    public function createPlan(Request $r): JsonResponse
    {
        $d = $r->validate(['year_id' => 'required|integer']);
        return $this->ok($this->svc->createPlan((int) $d['year_id'], $this->name($r)), 'Đã tạo bản dự toán.');
    }

    public function updatePlan(Request $r, int $id): JsonResponse
    {
        $d = $r->validate(['name' => 'sometimes|string|max:160', 'note' => 'nullable|string|max:500']);
        $this->svc->updatePlan($id, $d, $this->name($r));
        return $this->ok(null, 'Đã lưu.');
    }

    public function transition(Request $r, int $id): JsonResponse
    {
        $d = $r->validate(['action' => 'required|in:submit,approve,reject,reopen,lock', 'reason' => 'nullable|string|max:255']);
        $this->svc->transition($id, $d['action'], $d['reason'] ?? null, $this->name($r), $this->canApprove($r));
        return $this->ok(null, 'Đã cập nhật trạng thái bản dự toán.');
    }

    public function lineSave(Request $r, int $id, ?int $line = null): JsonResponse
    {
        $d = $r->validate(['kind' => 'required|in:revenue,expense', 'category' => 'required|string|max:20', 'name' => 'required|string|max:160', 'planned' => 'required|integer|min:0|max:999999999999', 'note' => 'nullable|string|max:255']);
        $this->svc->lineSave($id, $line, $d, $this->name($r));
        return $this->ok(null, 'Đã lưu dòng dự toán.');
    }

    public function lineDelete(Request $r, int $id, int $line): JsonResponse { $this->svc->lineDelete($id, $line, $this->name($r)); return $this->ok(null, 'Đã xóa dòng dự toán.'); }

    public function expenses(Request $r, int $id): JsonResponse
    {
        $o = $this->svc->expenses($id, $r->only(['status', 'line_id', 'from', 'to', 'q']), max(5, min((int) $r->query('per', 15), 100)));
        return $this->ok(['items' => $o['items'], 'meta' => $o['meta'] + ['sum' => $o['sum']]]);
    }

    public function expenseSave(Request $r, int $id, ?int $eid = null): JsonResponse
    {
        $d = $r->validate(['line_id' => 'required|integer', 'spent_at' => 'required|date', 'amount' => 'required|integer|min:1|max:999999999999', 'payee' => 'nullable|string|max:120', 'description' => 'required|string|max:255']);
        $this->svc->expenseSave($id, $eid, $d, $this->name($r));
        return $this->ok(null, $eid ? 'Đã cập nhật phiếu chi.' : 'Đã lập phiếu chi, chờ duyệt.');
    }

    public function expenseDelete(Request $r, int $id, int $eid): JsonResponse { $this->svc->expenseDelete($id, $eid, $this->name($r)); return $this->ok(null, 'Đã xóa phiếu chi.'); }

    public function expenseDecide(Request $r, int $id, int $eid): JsonResponse
    {
        $d = $r->validate(['decision' => 'required|in:approve,reject', 'reason' => 'nullable|string|max:255', 'force' => 'nullable|boolean']);
        $this->svc->expenseDecide($id, $eid, $d['decision'], $d['reason'] ?? null, (bool) ($d['force'] ?? false), $this->name($r), $this->canApprove($r));
        return $this->ok(null, $d['decision'] === 'approve' ? 'Đã duyệt phiếu chi.' : 'Đã từ chối phiếu chi.');
    }

    public function log(int $id): JsonResponse { return $this->ok($this->svc->logs($id)); }
}
