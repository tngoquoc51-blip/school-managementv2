<?php

namespace Modules\Cashbook\Controllers;

use App\Core\Traits\ApiResponse;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Routing\Controller;
use Illuminate\Support\Facades\DB;
use Modules\Cashbook\Services\AuditService;
use Modules\Cashbook\Services\LedgerService;
use Modules\Cashbook\Services\MasterService;
use Modules\Cashbook\Support\CashMeta;
use Modules\Cashbook\Support\PagedResponse;

class CashbookController extends Controller
{
    use ApiResponse, PagedResponse;

    private const LEDGER = ['account_id', 'direction', 'source', 'category_code', 'method', 'from', 'to', 'search', 'min_amount', 'max_amount'];

    public function __construct(private LedgerService $ledger, private MasterService $master, private AuditService $audit) {}

    public function overview(Request $r): JsonResponse
    {
        $r->validate(['from' => 'nullable|date', 'to' => 'nullable|date|after_or_equal:from']);

        return $this->success($this->ledger->overview($r->query('from'), $r->query('to')));
    }

    public function lookups(): JsonResponse
    {
        return $this->success([
            'accounts' => $this->master->accounts(), 'categories' => $this->master->categories(),
            'methods' => CashMeta::METHODS, 'account_types' => CashMeta::ACCOUNT_TYPES, 'directions' => CashMeta::DIRECTIONS, 'statuses' => CashMeta::STATUSES, 'denominations' => CashMeta::DENOMINATIONS,
            'actor' => CashMeta::actor(),
        ]);
    }

    public function ledgerIndex(Request $r)
    {
        $r->validate(['from' => 'nullable|date', 'to' => 'nullable|date', 'direction' => 'nullable|in:in,out', 'source' => 'nullable|in:payment,voucher,transfer']);
        $res = $this->ledger->ledger($r->only(self::LEDGER), $this->per($r, 20));

        return $this->success($this->paged($res['page'], ['summary' => $res['summary']]));
    }

    public function ledgerExport(Request $r)
    {
        return $this->ledger->exportLedger($r->only(self::LEDGER));
    }

    public function report(Request $r): JsonResponse
    {
        $d = $r->validate(['group' => 'nullable|in:day,month', 'from' => 'required|date', 'to' => 'required|date|after_or_equal:from', 'account_id' => 'nullable|integer']);

        return $this->success($this->ledger->report($d['group'] ?? 'day', $d['from'], $d['to'], $d['account_id'] ?? null));
    }

    public function reportExport(Request $r)
    {
        $d = $r->validate(['group' => 'nullable|in:day,month', 'from' => 'required|date', 'to' => 'required|date|after_or_equal:from', 'account_id' => 'nullable|integer']);

        return $this->ledger->exportReport($d['group'] ?? 'day', $d['from'], $d['to'], $d['account_id'] ?? null);
    }

    public function budgets(Request $r): JsonResponse
    {
        $m = $r->validate(['month' => 'nullable|date_format:Y-m'])['month'] ?? date('Y-m');

        return $this->success(['month' => $m, 'items' => $this->master->budgets($m)]);
    }

    public function saveBudgets(Request $r): JsonResponse
    {
        $d = $r->validate(['month' => 'required|date_format:Y-m', 'items' => 'required|array', 'items.*.category_id' => 'required|integer|exists:cb_categories,id', 'items.*.limit' => 'required|integer|min:0']);
        $this->master->saveBudgets($d['month'], $d['items']);

        return $this->success(['month' => $d['month'], 'items' => $this->master->budgets($d['month'])], 'Đã lưu hạn mức chi');
    }

    public function auditLog(Request $r): JsonResponse
    {
        return $this->success($this->paged($this->audit->list($r->only(['entity', 'action', 'from', 'to', 'search']), $this->per($r, 20))));
    }

    /** Tìm học sinh để gắn vào phiếu (liên kết với hồ sơ học sinh / học phí). */
    public function students(Request $r): JsonResponse
    {
        $q = trim((string) $r->query('q', ''));
        if (mb_strlen($q) < 2) return $this->success([]);
        $like = '%' . $q . '%';
        $rows = DB::table('sm_students')->where(fn ($w) => $w->where('full_name', 'like', $like)->orWhere('code', 'like', $like))->orderBy('full_name')->limit(10)->get(['id', 'code', 'full_name']);

        return $this->success($rows->all());
    }
}
