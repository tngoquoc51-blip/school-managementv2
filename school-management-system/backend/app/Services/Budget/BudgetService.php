<?php

namespace App\Services\Budget;

use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

/**
 * Dự toán ngân sách trường THPT: mỗi năm học 1 bản dự toán (dòng thu + dòng chi),
 * quy trình Nháp → Trình duyệt → Phê duyệt → Khóa sổ; phiếu chi gắn với dòng dự toán và đối chiếu số thực thu từ hóa đơn / phiếu thu.
 * Bảng mới: sm_bud_plans, sm_bud_lines, sm_bud_expenses, sm_bud_log.
 */
class BudgetService
{
    public const REVENUE = ['tuition' => 'Học phí', 'insurance' => 'Bảo hiểm', 'fund' => 'Quỹ', 'service' => 'Dịch vụ', 'uniform' => 'Đồng phục', 'other' => 'Khoản thu khác'];
    public const EXPENSE = ['facility' => 'Cơ sở vật chất', 'teaching' => 'Học liệu & thiết bị dạy học', 'activity' => 'Hoạt động giáo dục & ngoại khóa', 'admin' => 'Văn phòng, điện nước', 'remit' => 'Nộp bảo hiểm & quỹ', 'uniform_cost' => 'Chi phí đồng phục', 'reserve' => 'Dự phòng'];
    private const TEMPLATE = ['facility' => 25, 'teaching' => 20, 'activity' => 12, 'admin' => 10, 'remit' => 18, 'uniform_cost' => 5, 'reserve' => 10];

    // ───────── Bảng dữ liệu ─────────
    public static function ensureSchema(): void
    {
        if (! Schema::hasTable('sm_bud_plans')) {
            Schema::create('sm_bud_plans', function (Blueprint $t) {
                $t->id();
                $t->unsignedInteger('school_year_id')->unique();
                $t->string('code', 24);
                $t->string('name', 160);
                $t->string('status', 12)->default('draft'); // draft|submitted|approved|rejected|locked
                $t->string('note', 500)->nullable();
                $t->string('submitted_by', 80)->nullable(); $t->dateTime('submitted_at')->nullable();
                $t->string('decided_by', 80)->nullable(); $t->dateTime('decided_at')->nullable();
                $t->string('reject_reason', 255)->nullable();
                $t->string('created_by', 80)->nullable();
                $t->timestamps();
            });
        }
        if (! Schema::hasTable('sm_bud_lines')) {
            Schema::create('sm_bud_lines', function (Blueprint $t) {
                $t->id();
                $t->unsignedBigInteger('plan_id')->index();
                $t->string('kind', 8); // revenue|expense
                $t->string('category', 20);
                $t->string('name', 160);
                $t->unsignedBigInteger('planned')->default(0);
                $t->string('note', 255)->nullable();
                $t->timestamps();
            });
        }
        if (! Schema::hasTable('sm_bud_expenses')) {
            Schema::create('sm_bud_expenses', function (Blueprint $t) {
                $t->id();
                $t->unsignedBigInteger('plan_id')->index();
                $t->unsignedBigInteger('line_id')->index();
                $t->string('voucher_no', 24);
                $t->date('spent_at');
                $t->unsignedBigInteger('amount');
                $t->string('payee', 120)->nullable();
                $t->string('description', 255);
                $t->string('status', 10)->default('pending'); // pending|approved|rejected
                $t->string('created_by', 80)->nullable();
                $t->string('decided_by', 80)->nullable(); $t->dateTime('decided_at')->nullable();
                $t->string('reject_reason', 255)->nullable();
                $t->timestamps();
            });
        }
        if (! Schema::hasTable('sm_bud_log')) {
            Schema::create('sm_bud_log', function (Blueprint $t) {
                $t->id();
                $t->unsignedBigInteger('plan_id')->index();
                $t->string('action', 24);
                $t->string('detail', 255)->nullable();
                $t->string('staff_name', 80)->nullable();
                $t->timestamp('created_at')->useCurrent();
            });
        }
    }

    private function log(int $plan, string $action, ?string $detail, ?string $staff): void
    {
        DB::table('sm_bud_log')->insert(['plan_id' => $plan, 'action' => $action, 'detail' => $detail, 'staff_name' => $staff, 'created_at' => now()]);
    }

    // ───────── Năm học & siêu dữ liệu ─────────
    public function years(): array
    {
        return DB::table('sm_school_years')->orderByDesc('start_date')->get(['id', 'label', 'start_date', 'end_date', 'is_current'])
            ->map(fn ($y) => ['id' => (int) $y->id, 'label' => $y->label, 'start' => $y->start_date, 'end' => $y->end_date, 'is_current' => (bool) $y->is_current])->all();
    }

    private function year(?int $id): object
    {
        $y = $id ? DB::table('sm_school_years')->find($id) : (DB::table('sm_school_years')->where('is_current', 1)->orderByDesc('id')->first());
        if (! $y) abort(404, 'Không tìm thấy năm học.');
        return $y;
    }

    public function meta(bool $canApprove): array
    {
        self::ensureSchema();
        $years = $this->years();
        $cur = collect($years)->firstWhere('is_current', true) ?? ($years[0] ?? null);
        return ['years' => $years, 'current_year_id' => $cur['id'] ?? null, 'revenue_categories' => self::REVENUE, 'expense_categories' => self::EXPENSE, 'can_approve' => $canApprove];
    }

    // ───────── Số thực thu theo hóa đơn ─────────
    /** @return array{by_cat: array<string,array{invoiced:int,collected:int}>, invoiced:int, collected:int} */
    private function revenueActual(int $yearId): array
    {
        $rows = DB::select("SELECT COALESCE(fi.category,'other') cat, SUM(l.amount) invoiced,
                SUM(l.amount * LEAST(1, COALESCE(p.paid,0) / NULLIF(i.total,0))) collected
            FROM sm_invoice_lines l
            JOIN sm_invoices i ON i.id = l.invoice_id AND i.status = 'issued' AND i.school_year_id = ?
            LEFT JOIN sm_fee_items fi ON fi.id = l.fee_item_id
            LEFT JOIN (SELECT invoice_id, SUM(amount) paid FROM sm_payments WHERE status = 'confirmed' GROUP BY invoice_id) p ON p.invoice_id = i.id
            GROUP BY cat", [$yearId]);
        $by = []; $inv = 0; $col = 0;
        foreach ($rows as $r) { $by[$r->cat] = ['invoiced' => (int) $r->invoiced, 'collected' => (int) round($r->collected)]; $inv += (int) $r->invoiced; $col += (int) round($r->collected); }
        return ['by_cat' => $by, 'invoiced' => $inv, 'collected' => $col];
    }

    // ───────── Bản dự toán ─────────
    public function plan(int $yearId): ?array
    {
        self::ensureSchema();
        $p = DB::table('sm_bud_plans')->where('school_year_id', $yearId)->first();
        if (! $p) return null;
        $act = $this->revenueActual($yearId);
        $sumByCat = DB::table('sm_bud_lines')->where('plan_id', $p->id)->where('kind', 'revenue')->groupBy('category')->selectRaw('category, SUM(planned) s')->pluck('s', 'category');
        $spent = DB::table('sm_bud_expenses')->where('plan_id', $p->id)->groupBy('line_id', 'status')->selectRaw('line_id, status, SUM(amount) s')->get();
        $ap = []; $pe = [];
        foreach ($spent as $s) { if ($s->status === 'approved') $ap[$s->line_id] = (int) $s->s; elseif ($s->status === 'pending') $pe[$s->line_id] = (int) $s->s; }

        $lines = DB::table('sm_bud_lines')->where('plan_id', $p->id)->orderBy('kind', 'desc')->orderBy('id')->get()->map(function ($l) use ($act, $sumByCat, $ap, $pe) {
            $planned = (int) $l->planned;
            if ($l->kind === 'revenue') {
                $share = ($sumByCat[$l->category] ?? 0) > 0 ? $planned / $sumByCat[$l->category] : 1;
                $actual = (int) round(($act['by_cat'][$l->category]['collected'] ?? 0) * $share);
                $invoiced = (int) round(($act['by_cat'][$l->category]['invoiced'] ?? 0) * $share);
                $pending = max(0, $invoiced - $actual);
            } else { $actual = $ap[$l->id] ?? 0; $invoiced = null; $pending = $pe[$l->id] ?? 0; }
            return ['id' => (int) $l->id, 'kind' => $l->kind, 'category' => $l->category, 'name' => $l->name, 'planned' => $planned, 'note' => $l->note,
                'actual' => $actual, 'invoiced' => $invoiced, 'pending' => $pending, 'pct' => $planned > 0 ? round($actual / $planned * 100, 1) : 0];
        })->all();

        $rev = collect($lines)->where('kind', 'revenue'); $exp = collect($lines)->where('kind', 'expense');
        return [
            'id' => (int) $p->id, 'code' => $p->code, 'name' => $p->name, 'status' => $p->status, 'note' => $p->note, 'school_year_id' => $yearId,
            'submitted_by' => $p->submitted_by, 'submitted_at' => $p->submitted_at, 'decided_by' => $p->decided_by, 'decided_at' => $p->decided_at, 'reject_reason' => $p->reject_reason,
            'lines' => $lines,
            'totals' => ['rev_planned' => (int) $rev->sum('planned'), 'rev_actual' => (int) $rev->sum('actual'), 'exp_planned' => (int) $exp->sum('planned'), 'exp_actual' => (int) $exp->sum('actual'), 'exp_pending' => (int) $exp->sum('pending')],
        ];
    }

    public function createPlan(int $yearId, ?string $staff): array
    {
        self::ensureSchema();
        $y = $this->year($yearId);
        if (DB::table('sm_bud_plans')->where('school_year_id', $yearId)->exists()) abort(422, 'Năm học này đã có bản dự toán.');
        $act = $this->revenueActual($yearId);
        $students = (int) DB::table('sm_enrollments')->where('school_year_id', $yearId)->count();
        DB::transaction(function () use ($y, $yearId, $staff, $act, $students, &$planId) {
            $planId = DB::table('sm_bud_plans')->insertGetId(['school_year_id' => $yearId, 'code' => 'DT' . substr($y->start_date, 2, 2) . substr($y->end_date, 2, 2), 'name' => 'Dự toán ngân sách năm học ' . $y->label,
                'status' => 'draft', 'created_by' => $staff, 'created_at' => now(), 'updated_at' => now()]);
            $total = 0;
            foreach (self::REVENUE as $cat => $label) {
                $planned = (int) ($act['by_cat'][$cat]['invoiced'] ?? 0);
                if ($planned <= 0) {
                    $planned = (int) DB::table('sm_fee_items')->where('category', $cat)->where('is_mandatory', 1)->sum('amount') * $students;
                }
                $planned = (int) (round($planned / 1000) * 1000);
                if ($planned <= 0) continue;
                $total += $planned;
                DB::table('sm_bud_lines')->insert(['plan_id' => $planId, 'kind' => 'revenue', 'category' => $cat, 'name' => 'Thu ' . mb_strtolower($label), 'planned' => $planned, 'note' => 'Gợi ý theo hóa đơn / biểu phí', 'created_at' => now(), 'updated_at' => now()]);
            }
            foreach (self::TEMPLATE as $cat => $pc) {
                DB::table('sm_bud_lines')->insert(['plan_id' => $planId, 'kind' => 'expense', 'category' => $cat, 'name' => self::EXPENSE[$cat], 'planned' => (int) (round($total * $pc / 100 / 1000) * 1000), 'note' => "Gợi ý {$pc}% tổng thu, kế toán chỉnh lại", 'created_at' => now(), 'updated_at' => now()]);
            }
            $this->log($planId, 'create', 'Tạo bản dự toán từ biểu phí và hóa đơn hiện có', $staff);
        });
        return $this->plan($yearId);
    }

    private function planRow(int $id): object
    {
        $p = DB::table('sm_bud_plans')->find($id);
        if (! $p) abort(404, 'Không tìm thấy bản dự toán.');
        return $p;
    }

    private function editable(object $p): void
    {
        if (! in_array($p->status, ['draft', 'rejected'], true)) abort(422, 'Bản dự toán đang ở trạng thái "' . $p->status . '", không sửa được. Hãy mở lại (nếu có quyền) để chỉnh sửa.');
    }

    public function updatePlan(int $id, array $d, ?string $staff): void
    {
        $p = $this->planRow($id); $this->editable($p);
        DB::table('sm_bud_plans')->where('id', $id)->update(['name' => $d['name'] ?? $p->name, 'note' => $d['note'] ?? $p->note, 'updated_at' => now()]);
        $this->log($id, 'update', 'Cập nhật thông tin bản dự toán', $staff);
    }

    public function transition(int $id, string $action, ?string $reason, ?string $staff, bool $canApprove): void
    {
        $p = $this->planRow($id);
        $map = ['submit' => [['draft', 'rejected'], 'submitted', false], 'approve' => [['submitted'], 'approved', true], 'reject' => [['submitted'], 'rejected', true], 'reopen' => [['approved'], 'draft', true], 'lock' => [['approved'], 'locked', true]];
        if (! isset($map[$action])) abort(422, 'Thao tác không hợp lệ.');
        [$from, $to, $needApprove] = $map[$action];
        if ($needApprove && ! $canApprove) abort(403, 'Chỉ Hiệu trưởng / Phó hiệu trưởng / Quản trị mới được thực hiện thao tác này.');
        if (! in_array($p->status, $from, true)) abort(422, 'Không thể thực hiện thao tác này ở trạng thái hiện tại.');
        if (in_array($action, ['reject', 'reopen'], true) && trim((string) $reason) === '') abort(422, 'Cần nhập lý do.');
        if ($action === 'submit' && DB::table('sm_bud_lines')->where('plan_id', $id)->where('kind', 'revenue')->sum('planned') <= 0) abort(422, 'Cần có ít nhất một dòng thu trước khi trình duyệt.');
        $u = ['status' => $to, 'updated_at' => now()];
        if ($action === 'submit') $u += ['submitted_by' => $staff, 'submitted_at' => now(), 'reject_reason' => null];
        if (in_array($action, ['approve', 'reject'], true)) $u += ['decided_by' => $staff, 'decided_at' => now(), 'reject_reason' => $action === 'reject' ? $reason : null];
        DB::table('sm_bud_plans')->where('id', $id)->update($u);
        $this->log($id, $action, $reason, $staff);
    }

    // ───────── Dòng dự toán ─────────
    public function lineSave(int $planId, ?int $lineId, array $d, ?string $staff): void
    {
        $p = $this->planRow($planId); $this->editable($p);
        $cats = $d['kind'] === 'revenue' ? self::REVENUE : self::EXPENSE;
        if (! isset($cats[$d['category']])) abort(422, 'Nhóm khoản không hợp lệ.');
        $row = ['kind' => $d['kind'], 'category' => $d['category'], 'name' => $d['name'], 'planned' => (int) $d['planned'], 'note' => $d['note'] ?? null, 'updated_at' => now()];
        if ($lineId) { DB::table('sm_bud_lines')->where('id', $lineId)->where('plan_id', $planId)->update($row); $this->log($planId, 'line_update', "{$d['name']}: " . number_format((int) $d['planned'], 0, ',', '.') . 'đ', $staff); }
        else { DB::table('sm_bud_lines')->insert($row + ['plan_id' => $planId, 'created_at' => now()]); $this->log($planId, 'line_add', $d['name'], $staff); }
    }

    public function lineDelete(int $planId, int $lineId, ?string $staff): void
    {
        $p = $this->planRow($planId); $this->editable($p);
        if (DB::table('sm_bud_expenses')->where('line_id', $lineId)->exists()) abort(422, 'Dòng này đã có phiếu chi, không xóa được.');
        $l = DB::table('sm_bud_lines')->where('id', $lineId)->where('plan_id', $planId)->first();
        if (! $l) abort(404, 'Không tìm thấy dòng dự toán.');
        DB::table('sm_bud_lines')->where('id', $lineId)->delete();
        $this->log($planId, 'line_delete', $l->name, $staff);
    }

    // ───────── Phiếu chi ─────────
    public function expenses(int $planId, array $f, int $per): array
    {
        $q = DB::table('sm_bud_expenses as e')->join('sm_bud_lines as l', 'l.id', '=', 'e.line_id')->where('e.plan_id', $planId)
            ->select('e.*', 'l.name as line_name', 'l.category');
        foreach (['status' => 'e.status', 'line_id' => 'e.line_id'] as $k => $c) if (! empty($f[$k])) $q->where($c, $f[$k]);
        if (! empty($f['from'])) $q->where('e.spent_at', '>=', $f['from']);
        if (! empty($f['to'])) $q->where('e.spent_at', '<=', $f['to']);
        if (! empty($f['q'])) { $like = '%' . addcslashes(trim($f['q']), '%_\\') . '%'; $q->where(fn ($w) => $w->where('e.description', 'like', $like)->orWhere('e.payee', 'like', $like)->orWhere('e.voucher_no', 'like', $like)); }
        $sum = (clone $q)->select(DB::raw('COALESCE(SUM(e.amount),0) as a'))->value('a');
        $p = $q->orderByDesc('e.spent_at')->orderByDesc('e.id')->paginate($per);
        return ['items' => collect($p->items())->map(fn ($r) => (array) $r)->all(), 'sum' => (int) $sum, 'meta' => ['total' => $p->total(), 'page' => $p->currentPage(), 'pages' => $p->lastPage(), 'per' => $p->perPage()]];
    }

    public function expenseSave(int $planId, ?int $id, array $d, ?string $staff): void
    {
        $p = $this->planRow($planId);
        if (! in_array($p->status, ['approved'], true)) abort(422, 'Chỉ lập phiếu chi khi bản dự toán đã được phê duyệt.');
        if (! DB::table('sm_bud_lines')->where('id', $d['line_id'])->where('plan_id', $planId)->where('kind', 'expense')->exists()) abort(422, 'Dòng chi không hợp lệ.');
        $row = ['line_id' => $d['line_id'], 'spent_at' => $d['spent_at'], 'amount' => (int) $d['amount'], 'payee' => $d['payee'] ?? null, 'description' => $d['description'], 'updated_at' => now()];
        if ($id) {
            $e = DB::table('sm_bud_expenses')->where('id', $id)->where('plan_id', $planId)->first();
            if (! $e) abort(404, 'Không tìm thấy phiếu chi.');
            if ($e->status === 'approved') abort(422, 'Phiếu đã duyệt không sửa được.');
            DB::table('sm_bud_expenses')->where('id', $id)->update($row + ['status' => 'pending', 'reject_reason' => null]);
            $this->log($planId, 'exp_update', $e->voucher_no, $staff);
        } else {
            $n = (int) DB::table('sm_bud_expenses')->where('plan_id', $planId)->count() + 1;
            $no = 'PC' . date('y') . str_pad((string) $n, 4, '0', STR_PAD_LEFT);
            DB::table('sm_bud_expenses')->insert($row + ['plan_id' => $planId, 'voucher_no' => $no, 'status' => 'pending', 'created_by' => $staff, 'created_at' => now()]);
            $this->log($planId, 'exp_add', "$no · " . number_format((int) $d['amount'], 0, ',', '.') . 'đ', $staff);
        }
    }

    public function expenseDelete(int $planId, int $id, ?string $staff): void
    {
        $e = DB::table('sm_bud_expenses')->where('id', $id)->where('plan_id', $planId)->first();
        if (! $e) abort(404, 'Không tìm thấy phiếu chi.');
        if ($e->status === 'approved') abort(422, 'Phiếu đã duyệt không xóa được.');
        DB::table('sm_bud_expenses')->where('id', $id)->delete();
        $this->log($planId, 'exp_delete', $e->voucher_no, $staff);
    }

    public function expenseDecide(int $planId, int $id, string $decision, ?string $reason, bool $force, ?string $staff, bool $canApprove): void
    {
        if (! $canApprove) abort(403, 'Chỉ Hiệu trưởng / Phó hiệu trưởng / Quản trị mới được duyệt phiếu chi.');
        $e = DB::table('sm_bud_expenses')->where('id', $id)->where('plan_id', $planId)->first();
        if (! $e || $e->status !== 'pending') abort(422, 'Phiếu chi không ở trạng thái chờ duyệt.');
        if ($decision === 'reject' && trim((string) $reason) === '') abort(422, 'Cần nhập lý do từ chối.');
        if ($decision === 'approve') {
            $line = DB::table('sm_bud_lines')->find($e->line_id);
            $used = (int) DB::table('sm_bud_expenses')->where('line_id', $e->line_id)->where('status', 'approved')->sum('amount');
            if (! $force && $used + $e->amount > $line->planned) abort(422, 'Duyệt phiếu này sẽ vượt dự toán dòng "' . $line->name . '" (còn ' . number_format(max(0, $line->planned - $used), 0, ',', '.') . 'đ). Chọn "Duyệt vượt dự toán" nếu vẫn muốn duyệt.');
        }
        DB::table('sm_bud_expenses')->where('id', $id)->update(['status' => $decision === 'approve' ? 'approved' : 'rejected', 'decided_by' => $staff, 'decided_at' => now(), 'reject_reason' => $decision === 'reject' ? $reason : null, 'updated_at' => now()]);
        $this->log($planId, $decision === 'approve' ? 'exp_approve' : 'exp_reject', $e->voucher_no . ($reason ? " · $reason" : ''), $staff);
    }

    // ───────── Tổng quan, nguồn thu, nhật ký ─────────
    public function overview(int $yearId): array
    {
        $plan = $this->plan($yearId);
        $y = $this->year($yearId);
        $act = $this->revenueActual($yearId);
        $months = [];
        $d = new \DateTime(substr($y->start_date, 0, 7) . '-01');
        for ($i = 0; $i < 12; $i++) { $months[$d->format('Y-m')] = ['m' => $d->format('Y-m'), 'collected' => 0, 'spent' => 0]; $d->modify('+1 month'); }
        foreach (DB::select("SELECT DATE_FORMAT(p.paid_at,'%Y-%m') m, SUM(p.amount) a FROM sm_payments p JOIN sm_invoices i ON i.id=p.invoice_id WHERE p.status='confirmed' AND i.school_year_id=? GROUP BY m", [$yearId]) as $r) if (isset($months[$r->m])) $months[$r->m]['collected'] = (int) $r->a;
        if ($plan) foreach (DB::select("SELECT DATE_FORMAT(spent_at,'%Y-%m') m, SUM(amount) a FROM sm_bud_expenses WHERE plan_id=? AND status='approved' GROUP BY m", [$plan['id']]) as $r) if (isset($months[$r->m])) $months[$r->m]['spent'] = (int) $r->a;

        $alerts = [];
        if (! $plan) $alerts[] = ['level' => 'info', 'text' => 'Năm học này chưa có bản dự toán. Hãy tạo bản dự toán để theo dõi thu chi.'];
        else {
            if ($plan['status'] === 'draft' || $plan['status'] === 'rejected') $alerts[] = ['level' => 'warn', 'text' => $plan['status'] === 'rejected' ? 'Bản dự toán bị từ chối: ' . $plan['reject_reason'] : 'Bản dự toán còn ở dạng nháp, chưa trình duyệt.'];
            if ($plan['status'] === 'submitted') $alerts[] = ['level' => 'info', 'text' => 'Bản dự toán đang chờ Ban Giám hiệu phê duyệt.'];
            foreach ($plan['lines'] as $l) if ($l['kind'] === 'expense' && $l['planned'] > 0) {
                if ($l['pct'] >= 100) $alerts[] = ['level' => 'bad', 'text' => "Dòng chi \"{$l['name']}\" đã dùng {$l['pct']}% dự toán."];
                elseif ($l['pct'] >= 80) $alerts[] = ['level' => 'warn', 'text' => "Dòng chi \"{$l['name']}\" đã dùng {$l['pct']}% dự toán."];
            }
            $pend = (int) DB::table('sm_bud_expenses')->where('plan_id', $plan['id'])->where('status', 'pending')->count();
            if ($pend) $alerts[] = ['level' => 'info', 'text' => "$pend phiếu chi đang chờ duyệt."];
            $t = $plan['totals'];
            if ($t['rev_planned'] > 0 && $t['rev_actual'] / $t['rev_planned'] < 0.5 && date('Y-m-d') > $y->start_date) $alerts[] = ['level' => 'warn', 'text' => 'Số thực thu mới đạt ' . round($t['rev_actual'] / $t['rev_planned'] * 100) . '% dự toán thu.'];
        }
        return ['plan' => $plan, 'invoiced' => $act['invoiced'], 'collected' => $act['collected'], 'debt' => max(0, $act['invoiced'] - $act['collected']), 'months' => array_values($months), 'alerts' => $alerts,
            'students' => (int) DB::table('sm_enrollments')->where('school_year_id', $yearId)->count()];
    }

    public function revenue(int $yearId): array
    {
        $cat = DB::select("SELECT COALESCE(fi.category,'other') k, SUM(l.amount) invoiced, SUM(l.amount * LEAST(1, COALESCE(p.paid,0)/NULLIF(i.total,0))) collected
            FROM sm_invoice_lines l JOIN sm_invoices i ON i.id=l.invoice_id AND i.status='issued' AND i.school_year_id=? LEFT JOIN sm_fee_items fi ON fi.id=l.fee_item_id
            LEFT JOIN (SELECT invoice_id, SUM(amount) paid FROM sm_payments WHERE status='confirmed' GROUP BY invoice_id) p ON p.invoice_id=i.id GROUP BY k", [$yearId]);
        $cls = DB::select("SELECT c.id, c.name, c.grade, COUNT(DISTINCT i.student_id) students, SUM(i.total) invoiced, SUM(COALESCE(p.paid,0)) collected
            FROM sm_invoices i JOIN sm_enrollments e ON e.student_id=i.student_id AND e.school_year_id=i.school_year_id JOIN sm_classes c ON c.id=e.class_id
            LEFT JOIN (SELECT invoice_id, SUM(amount) paid FROM sm_payments WHERE status='confirmed' GROUP BY invoice_id) p ON p.invoice_id=i.id
            WHERE i.status='issued' AND i.school_year_id=? GROUP BY c.id, c.name, c.grade ORDER BY c.grade, c.name", [$yearId]);
        $meth = DB::select("SELECT p.method k, COUNT(*) n, SUM(p.amount) a FROM sm_payments p JOIN sm_invoices i ON i.id=p.invoice_id WHERE p.status='confirmed' AND i.school_year_id=? GROUP BY p.method", [$yearId]);
        $cl = array_map(fn ($c) => ['id' => (int) $c->id, 'name' => $c->name, 'grade' => (int) $c->grade, 'students' => (int) $c->students, 'invoiced' => (int) $c->invoiced, 'collected' => (int) min($c->collected, $c->invoiced)], $cls);
        $gr = [];
        foreach ($cl as $c) { $g = &$gr[$c['grade']]; $g = ($g ?? ['grade' => $c['grade'], 'students' => 0, 'invoiced' => 0, 'collected' => 0]); $g['students'] += $c['students']; $g['invoiced'] += $c['invoiced']; $g['collected'] += $c['collected']; unset($g); }
        return ['by_category' => array_map(fn ($c) => ['key' => $c->k, 'label' => self::REVENUE[$c->k] ?? $c->k, 'invoiced' => (int) $c->invoiced, 'collected' => (int) round($c->collected)], $cat),
            'by_class' => $cl, 'by_grade' => array_values($gr), 'by_method' => array_map(fn ($m) => ['key' => $m->k, 'count' => (int) $m->n, 'amount' => (int) $m->a], $meth)];
    }

    public function logs(int $planId): array
    {
        return DB::table('sm_bud_log')->where('plan_id', $planId)->orderByDesc('id')->limit(100)->get()->map(fn ($r) => (array) $r)->all();
    }
}
