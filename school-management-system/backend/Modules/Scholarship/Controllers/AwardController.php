<?php

namespace Modules\Scholarship\Controllers;

use App\Http\Controllers\Controller;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Modules\Scholarship\Services\Eligibility;
use Modules\Scholarship\Services\SchGuard;
use Symfony\Component\HttpFoundation\StreamedResponse;
use Symfony\Component\HttpKernel\Exception\HttpException;

class AwardController extends Controller
{
    public function __construct(private SchGuard $g, private Eligibility $el) {}

    /* ---------------------------------------------------------- overview */

    public function overview(Request $r)
    {
        $this->g->need($r);
        $year = $this->g->year($r);
        $today = date('Y-m-d');
        $apps = DB::table('sm_sch_applications')->where('school_year_id', $year)->groupBy('status')->selectRaw('status, COUNT(*) n')->pluck('n', 'status');
        $aw = DB::table('sm_sch_awards')->where('school_year_id', $year)->whereIn('status', ['active', 'suspended', 'completed'])
            ->selectRaw('COUNT(*) n, COALESCE(SUM(amount),0) total, COUNT(DISTINCT student_id) students')->first();
        $payBase = fn () => DB::table('sm_sch_payouts as p')->join('sm_sch_awards as w', 'w.id', '=', 'p.award_id')->where('w.school_year_id', $year);
        $paid = (clone $payBase())->where('p.status', 'paid')->selectRaw('COUNT(*) n, COALESCE(SUM(p.amount),0) total')->first();
        $sched = (clone $payBase())->where('p.status', 'scheduled')->selectRaw("COUNT(*) n, COALESCE(SUM(p.amount),0) total, SUM(p.due_date < ?) overdue, COALESCE(SUM(CASE WHEN p.due_date <= ? THEN p.amount END),0) due7", [$today, date('Y-m-d', strtotime('+7 days'))])->first();
        $funds = DB::table('sm_sch_funds')->where('status', 'active')->get();
        $fundTotal = (int) $funds->sum('total_amount');
        $fundCommitted = (int) $funds->sum(fn ($f) => $this->el->fundCommitted($f->id));
        $programs = DB::table('sm_sch_programs')->orderByRaw("FIELD(status,'open','draft','closed')")->orderBy('id')->get()->map(function ($p) {
            $u = $this->el->usage($p->id);
            return ['id' => $p->id, 'code' => $p->code, 'name' => $p->name, 'kind' => $p->kind, 'status' => $p->status, 'quota' => (int) $p->quota, 'budget' => (int) $p->budget, 'amount' => (int) $p->amount] + $u;
        });
        $alerts = $this->buildAlerts($r);

        return [
            'year_id' => $year,
            'kpi' => ['programs_open' => $programs->where('status', 'open')->count(), 'programs_total' => $programs->count(),
                'pending' => (int) collect(['submitted', 'reviewing', 'need_info', 'recommended'])->sum(fn ($s) => (int) ($apps[$s] ?? 0)),
                'recommended' => (int) ($apps['recommended'] ?? 0), 'awards' => (int) $aw->n, 'awarded' => (int) $aw->total, 'students' => (int) $aw->students,
                'paid' => (int) $paid->total, 'paid_n' => (int) $paid->n, 'scheduled' => (int) $sched->total, 'scheduled_n' => (int) $sched->n,
                'overdue' => (int) $sched->overdue, 'due7' => (int) $sched->due7, 'fund_total' => $fundTotal, 'fund_committed' => $fundCommitted, 'fund_available' => max(0, $fundTotal - $fundCommitted)],
            'funnel' => $apps, 'programs' => $programs,
            'by_grade' => DB::table('sm_sch_awards as w')->join('sm_enrollments as e', fn ($j) => $j->on('e.student_id', '=', 'w.student_id')->on('e.school_year_id', '=', 'w.school_year_id'))
                ->join('sm_classes as c', 'c.id', '=', 'e.class_id')->where('w.school_year_id', $year)->whereIn('w.status', ['active', 'suspended', 'completed'])
                ->groupBy('c.grade')->orderBy('c.grade')->selectRaw('c.grade, COUNT(*) n, SUM(w.amount) total')->get(),
            'by_kind' => DB::table('sm_sch_awards as w')->join('sm_sch_programs as p', 'p.id', '=', 'w.program_id')->where('w.school_year_id', $year)->whereIn('w.status', ['active', 'suspended', 'completed'])
                ->groupBy('p.kind')->selectRaw('p.kind, COUNT(*) n, SUM(w.amount) total')->get(),
            'by_month' => $this->payoutMonths($year),
            'recent' => DB::table('sm_sch_applications as a')->join('sm_students as s', 's.id', '=', 'a.student_id')->join('sm_classes as c', 'c.id', '=', 'a.class_id')->join('sm_sch_programs as p', 'p.id', '=', 'a.program_id')
                ->where('a.school_year_id', $year)->orderByDesc('a.id')->limit(7)->get(['a.id', 'a.code', 'a.status', 'a.score', 's.full_name', 'c.name as class_name', 'p.name as program_name']),
            'upcoming' => (clone $payBase())->join('sm_students as s', 's.id', '=', 'p.student_id')->where('p.status', 'scheduled')->orderBy('p.due_date')->limit(6)
                ->get(['p.id', 'p.due_date', 'p.amount', 's.full_name']),
            'alerts' => $alerts,
        ];
    }

    private function payoutMonths(int $year): array
    {
        $rows = DB::table('sm_sch_payouts as p')->join('sm_sch_awards as w', 'w.id', '=', 'p.award_id')->where('w.school_year_id', $year)->where('p.status', 'paid')
            ->where('p.paid_at', '>=', now()->subMonths(11)->startOfMonth())->groupBy(DB::raw("DATE_FORMAT(p.paid_at,'%Y-%m')"))
            ->selectRaw("DATE_FORMAT(p.paid_at,'%Y-%m') m, COUNT(*) n, SUM(p.amount) total")->get()->keyBy('m');
        $out = [];
        for ($i = 11; $i >= 0; $i--) {
            $m = now()->subMonths($i)->format('Y-m');
            $out[] = ['month' => $m, 'n' => (int) ($rows[$m]->n ?? 0), 'total' => (int) ($rows[$m]->total ?? 0)];
        }
        return $out;
    }

    /* ------------------------------------------------------------ alerts */

    private function buildAlerts(Request $r): array
    {
        $s = $this->g->settings();
        $today = date('Y-m-d');
        $a = [];
        $late = DB::table('sm_sch_applications')->whereIn('status', ['submitted', 'reviewing', 'need_info'])->where('created_at', '<', now()->subDays($s['review_sla_days']))->count();
        if ($late) $a[] = ['key' => 'late_review', 'level' => 'warn', 'tab' => 'applications', 'filter' => ['status' => 'pending'], 'count' => $late,
            'title' => "$late hồ sơ chờ thẩm định quá {$s['review_sla_days']} ngày", 'message' => 'Cần xử lý để không chậm quyền lợi của học sinh.'];
        if ($this->g->can($r, 'manage')) {
            $rec = DB::table('sm_sch_applications')->where('status', 'recommended')->count();
            if ($rec) $a[] = ['key' => 'recommended', 'level' => 'info', 'tab' => 'applications', 'filter' => ['status' => 'recommended'], 'count' => $rec,
                'title' => "$rec hồ sơ Kế toán đề xuất chờ Ban giám hiệu duyệt", 'message' => 'Mức cấp vượt hạn mức kế toán tự duyệt.'];
        }
        $over = DB::table('sm_sch_payouts')->where('status', 'scheduled')->where('due_date', '<', $today)->count();
        if ($over) $a[] = ['key' => 'overdue_pay', 'level' => 'danger', 'tab' => 'payouts', 'filter' => ['status' => 'overdue'], 'count' => $over,
            'title' => "$over khoản chi trả đã quá hạn", 'message' => 'Chi trả cho học sinh hoặc điều chỉnh lịch.'];
        $due = DB::table('sm_sch_payouts')->where('status', 'scheduled')->whereBetween('due_date', [$today, date('Y-m-d', strtotime('+7 days'))])->count();
        if ($due) $a[] = ['key' => 'due_soon', 'level' => 'info', 'tab' => 'payouts', 'filter' => ['status' => 'due'], 'count' => $due,
            'title' => "$due khoản chi trả đến hạn trong 7 ngày", 'message' => 'Chuẩn bị tiền mặt hoặc lệnh chuyển khoản.'];
        $low = 0;
        foreach (DB::table('sm_sch_funds')->where('status', 'active')->where('total_amount', '>', 0)->get() as $f) {
            $left = (int) $f->total_amount - $this->el->fundCommitted($f->id);
            if ($left / $f->total_amount * 100 < $s['low_fund_pct']) $low++;
        }
        if ($low) $a[] = ['key' => 'low_fund', 'level' => 'warn', 'tab' => 'funds', 'count' => $low, 'title' => "$low nguồn quỹ sắp hết", 'message' => "Còn dưới {$s['low_fund_pct']}% tổng quỹ."];
        $closing = DB::table('sm_sch_programs')->where('status', 'open')->whereNotNull('close_date')->whereBetween('close_date', [$today, date('Y-m-d', strtotime("+{$s['close_soon_days']} days"))])->count();
        if ($closing) $a[] = ['key' => 'closing', 'level' => 'info', 'tab' => 'programs', 'count' => $closing, 'title' => "$closing chương trình sắp hết hạn đăng ký", 'message' => "Trong {$s['close_soon_days']} ngày tới."];
        return $a;
    }

    public function alerts(Request $r)
    {
        $this->g->need($r);
        $a = $this->buildAlerts($r);
        return ['alerts' => $a, 'total' => array_sum(array_column($a, 'count'))];
    }

    /* ------------------------------------------------------------ awards */

    private function awardQuery(Request $r)
    {
        $year = $this->g->year($r);
        return DB::table('sm_sch_awards as w')->join('sm_students as s', 's.id', '=', 'w.student_id')->join('sm_sch_programs as p', 'p.id', '=', 'w.program_id')
            ->leftJoin('sm_enrollments as e', fn ($j) => $j->on('e.student_id', '=', 'w.student_id')->on('e.school_year_id', '=', 'w.school_year_id'))
            ->leftJoin('sm_classes as c', 'c.id', '=', 'e.class_id')->where('w.school_year_id', $year)
            ->when($r->query('program_id'), fn ($x, $v) => $x->where('w.program_id', $v))
            ->when($r->query('status'), fn ($x, $v) => $x->where('w.status', $v))
            ->when($r->query('grade'), fn ($x, $v) => $x->where('c.grade', $v))
            ->when($r->query('q'), fn ($x, $v) => $x->where(fn ($q) => $q->where('s.full_name', 'like', "%$v%")->orWhere('s.code', 'like', "%$v%")));
    }

    public function awards(Request $r)
    {
        $this->g->need($r);
        $sum = $this->awardQuery($r)->selectRaw("COUNT(*) n, COALESCE(SUM(w.amount),0) total, SUM(w.status = 'active') active, SUM(w.status = 'suspended') suspended, SUM(w.status = 'revoked') revoked")->first();
        $list = $this->awardQuery($r)->orderByDesc('w.id')
            ->select('w.*', 's.code as student_code', 's.full_name as student_name', 'c.name as class_name', 'c.grade', 'p.name as program_name', 'p.kind', 'p.code as program_code',
                DB::raw("(SELECT COALESCE(SUM(x.amount),0) FROM sm_sch_payouts x WHERE x.award_id = w.id AND x.status = 'paid') AS paid"))
            ->paginate(min((int) $r->query('per_page', 15), 100));
        return ['summary' => $sum, 'list' => $list];
    }

    public function awardShow(Request $r, int $id)
    {
        $this->g->need($r);
        $w = DB::table('sm_sch_awards as w')->join('sm_students as s', 's.id', '=', 'w.student_id')->join('sm_sch_programs as p', 'p.id', '=', 'w.program_id')->where('w.id', $id)
            ->first(['w.*', 's.code as student_code', 's.full_name as student_name', 'p.name as program_name', 'p.kind', 'p.cycle']);
        abort_unless($w, 404, 'Không tìm thấy suất học bổng.');
        return ['award' => $w, 'payouts' => DB::table('sm_sch_payouts')->where('award_id', $id)->orderBy('installment_no')->get(),
            'logs' => DB::table('sm_sch_logs')->where('entity', 'award')->where('entity_id', $id)->orderByDesc('id')->get()];
    }

    public function awardStatus(Request $r, int $id)
    {
        $this->g->need($r);
        $v = $r->validate(['status' => 'required|in:active,suspended,revoked,completed', 'note' => 'nullable|string|max:255']);
        $w = DB::table('sm_sch_awards')->where('id', $id)->first();
        abort_unless($w, 404, 'Không tìm thấy suất học bổng.');
        abort_if($w->status === 'revoked', 422, 'Suất đã bị thu hồi.');
        if (in_array($v['status'], ['suspended', 'revoked'])) abort_if(blank($v['note'] ?? null), 422, 'Vui lòng ghi lý do.');
        if ($v['status'] === 'revoked') $this->g->need($r, 'manage');
        DB::transaction(function () use ($id, $v, $w, $r) {
            DB::table('sm_sch_awards')->where('id', $id)->update(['status' => $v['status'], 'note' => $v['note'] ?? $w->note, 'updated_at' => now()]);
            if ($v['status'] === 'revoked') DB::table('sm_sch_payouts')->where('award_id', $id)->where('status', 'scheduled')->update(['status' => 'cancelled', 'note' => 'Thu hồi suất']);
            $this->g->log('award', $id, $w->student_id, $v['status'], ['active' => 'Tiếp tục cấp', 'suspended' => 'Tạm dừng cấp', 'revoked' => 'Thu hồi suất', 'completed' => 'Hoàn thành suất'][$v['status']] . (($v['note'] ?? '') ? ': ' . $v['note'] : ''), $r);
        });
        return ['message' => ['active' => 'Đã tiếp tục cấp.', 'suspended' => 'Đã tạm dừng cấp.', 'revoked' => 'Đã thu hồi suất, các khoản chưa chi được hủy.', 'completed' => 'Đã đánh dấu hoàn thành.'][$v['status']]];
    }

    /* ----------------------------------------------------------- payouts */

    private function payQuery(Request $r, bool $withStatus = true)
    {
        $year = $this->g->year($r);
        $today = date('Y-m-d');
        return DB::table('sm_sch_payouts as p')->join('sm_sch_awards as w', 'w.id', '=', 'p.award_id')->join('sm_students as s', 's.id', '=', 'p.student_id')->join('sm_sch_programs as g', 'g.id', '=', 'w.program_id')
            ->leftJoin('sm_enrollments as e', fn ($j) => $j->on('e.student_id', '=', 'p.student_id')->on('e.school_year_id', '=', 'w.school_year_id'))
            ->leftJoin('sm_classes as c', 'c.id', '=', 'e.class_id')->where('w.school_year_id', $year)
            ->when($r->query('program_id'), fn ($x, $v) => $x->where('w.program_id', $v))
            ->when($r->query('method'), fn ($x, $v) => $x->where('p.method', $v))
            ->when($r->query('from'), fn ($x, $v) => $x->where('p.due_date', '>=', $v))
            ->when($r->query('to'), fn ($x, $v) => $x->where('p.due_date', '<=', $v))
            ->when($r->query('q'), fn ($x, $v) => $x->where(fn ($q) => $q->where('s.full_name', 'like', "%$v%")->orWhere('s.code', 'like', "%$v%")))
            ->when($withStatus ? $r->query('status') : null, function ($x, $v) use ($today) {
                match ($v) {
                    'overdue' => $x->where('p.status', 'scheduled')->where('p.due_date', '<', $today),
                    'due' => $x->where('p.status', 'scheduled')->whereBetween('p.due_date', [$today, date('Y-m-d', strtotime('+7 days'))]),
                    default => $x->where('p.status', $v),
                };
            });
    }

    public function payouts(Request $r)
    {
        $this->g->need($r);
        $today = date('Y-m-d');
        $sum = $this->payQuery($r, false)->selectRaw("COUNT(*) n, COALESCE(SUM(CASE WHEN p.status='paid' THEN p.amount END),0) paid, SUM(p.status='paid') paid_n,
            COALESCE(SUM(CASE WHEN p.status='scheduled' THEN p.amount END),0) scheduled, SUM(p.status='scheduled') scheduled_n,
            SUM(p.status='scheduled' AND p.due_date < ?) overdue_n, COALESCE(SUM(CASE WHEN p.status='scheduled' AND p.due_date < ? THEN p.amount END),0) overdue", [$today, $today])->first();
        $list = $this->payQuery($r)->orderByRaw("FIELD(p.status,'scheduled','paid','cancelled')")->orderBy('p.due_date')->orderBy('p.id')
            ->select('p.*', 's.code as student_code', 's.full_name as student_name', 'c.name as class_name', 'g.name as program_name', 'w.status as award_status')
            ->paginate(min((int) $r->query('per_page', 15), 100));
        return ['summary' => $sum, 'list' => $list];
    }

    private function payOne(Request $r, int $id, string $method, ?string $ref, ?string $note): void
    {
        DB::transaction(function () use ($r, $id, $method, $ref, $note) {
            $p = DB::table('sm_sch_payouts')->where('id', $id)->lockForUpdate()->first();
            abort_unless($p, 404, 'Không tìm thấy khoản chi.');
            abort_unless($p->status === 'scheduled', 422, 'Khoản chi này đã được xử lý.');
            $w = DB::table('sm_sch_awards')->where('id', $p->award_id)->first();
            abort_unless($w->status === 'active', 422, 'Suất học bổng đang tạm dừng hoặc đã kết thúc, không thể chi.');
            $prog = DB::table('sm_sch_programs')->where('id', $w->program_id)->first();
            $stu = DB::table('sm_students')->where('id', $p->student_id)->first();
            $txRef = $ref;
            if ($method === 'wallet') {
                $wal = DB::table('sm_wallets')->where('student_code', $stu->code)->lockForUpdate()->first();
                if ($wal) DB::table('sm_wallets')->where('id', $wal->id)->update(['balance' => $wal->balance + $p->amount, 'updated_at' => now()]);
                else DB::table('sm_wallets')->insert(['student_code' => $stu->code, 'balance' => $p->amount, 'updated_at' => now()]);
                $txRef = 'SCH-' . $p->id;
                DB::table('sm_wallet_tx')->insert(['student_code' => $stu->code, 'type' => 'scholarship', 'amount' => $p->amount, 'method' => 'scholarship', 'status' => 'success',
                    'gateway_ref' => $txRef, 'title' => mb_substr('Học bổng / hỗ trợ: ' . $prog->name, 0, 255), 'created_at' => now()]);
            }
            DB::table('sm_sch_payouts')->where('id', $id)->update(['status' => 'paid', 'method' => $method, 'paid_at' => now(), 'paid_by' => $this->g->actor($r), 'ref' => $txRef, 'note' => $note]);
            if (! DB::table('sm_sch_payouts')->where('award_id', $p->award_id)->where('status', 'scheduled')->exists()) {
                DB::table('sm_sch_awards')->where('id', $p->award_id)->update(['status' => 'completed', 'updated_at' => now()]);
            }
            $this->g->log('award', $p->award_id, $p->student_id, 'pay', 'Chi ' . SchGuard::vnd($p->amount) . ' đợt ' . $p->installment_no . ' qua ' . ['wallet' => 'ví học sinh', 'bank' => 'chuyển khoản', 'cash' => 'tiền mặt'][$method], $r);
        });
    }

    public function pay(Request $r, int $id)
    {
        $this->g->need($r);
        $v = $r->validate(['method' => 'required|in:wallet,bank,cash', 'ref' => 'nullable|string|max:120', 'note' => 'nullable|string|max:255']);
        abort_if($v['method'] === 'bank' && strlen(trim($v['ref'] ?? '')) < 3, 422, 'Vui lòng nhập mã giao dịch chuyển khoản.');
        $this->payOne($r, $id, $v['method'], $v['ref'] ?? null, $v['note'] ?? null);
        return ['message' => $v['method'] === 'wallet' ? 'Đã cộng tiền vào ví học sinh.' : 'Đã ghi nhận chi trả.'];
    }

    public function bulkPay(Request $r)
    {
        $this->g->need($r);
        $v = $r->validate(['ids' => 'required|array|min:1|max:200', 'ids.*' => 'integer', 'method' => 'required|in:wallet,cash,bank', 'ref' => 'nullable|string|max:120']);
        abort_if($v['method'] === 'bank' && strlen(trim($v['ref'] ?? '')) < 3, 422, 'Nhập mã lô chuyển khoản (UNC) để đối chiếu.');
        $done = 0; $failed = [];
        foreach (array_unique($v['ids']) as $id) {
            try { $this->payOne($r, (int) $id, $v['method'], $v['ref'] ?? null, null); $done++; }
            catch (HttpException $e) { $failed[] = ['id' => $id, 'message' => $e->getMessage()]; }
        }
        return ['done' => $done, 'failed' => $failed, 'message' => "Đã chi $done khoản" . ($failed ? ', ' . count($failed) . ' khoản không thực hiện được.' : '.')];
    }

    public function payoutCancel(Request $r, int $id)
    {
        $this->g->need($r, 'manage');
        $v = $r->validate(['note' => 'required|string|min:3|max:255']);
        $p = DB::table('sm_sch_payouts')->where('id', $id)->first();
        abort_unless($p && $p->status === 'scheduled', 422, 'Chỉ hủy được khoản chi chưa thực hiện.');
        DB::table('sm_sch_payouts')->where('id', $id)->update(['status' => 'cancelled', 'note' => $v['note']]);
        $this->g->log('award', $p->award_id, $p->student_id, 'cancel_pay', 'Hủy khoản chi ' . SchGuard::vnd($p->amount) . ': ' . $v['note'], $r);
        return ['message' => 'Đã hủy khoản chi.'];
    }

    /* ----------------------------------------------------------- reports */

    public function reports(Request $r)
    {
        $this->g->need($r);
        $year = $this->g->year($r);
        return [
            'by_program' => DB::table('sm_sch_programs as p')
                ->leftJoin('sm_sch_applications as a', fn ($j) => $j->on('a.program_id', '=', 'p.id')->where('a.school_year_id', $year))
                ->groupBy('p.id', 'p.code', 'p.name', 'p.kind', 'p.quota', 'p.budget')->orderBy('p.id')
                ->selectRaw("p.id, p.code, p.name, p.kind, p.quota, p.budget, COUNT(a.id) apps, COALESCE(SUM(a.status='approved'),0) approved, COALESCE(SUM(a.status='rejected'),0) rejected,
                    COALESCE(SUM(a.status IN ('submitted','reviewing','need_info','recommended')),0) pending")->get()
                ->map(function ($x) use ($year) {
                    $aw = DB::table('sm_sch_awards')->where('program_id', $x->id)->where('school_year_id', $year)->whereIn('status', ['active', 'suspended', 'completed'])->selectRaw('COUNT(*) n, COALESCE(SUM(amount),0) total')->first();
                    $x->awards = (int) $aw->n; $x->awarded = (int) $aw->total;
                    $x->paid = (int) DB::table('sm_sch_payouts as p2')->join('sm_sch_awards as w', 'w.id', '=', 'p2.award_id')->where('w.program_id', $x->id)->where('w.school_year_id', $year)->where('p2.status', 'paid')->sum('p2.amount');
                    return $x;
                }),
            'by_class' => DB::table('sm_sch_awards as w')->join('sm_enrollments as e', fn ($j) => $j->on('e.student_id', '=', 'w.student_id')->on('e.school_year_id', '=', 'w.school_year_id'))
                ->join('sm_classes as c', 'c.id', '=', 'e.class_id')->where('w.school_year_id', $year)->whereIn('w.status', ['active', 'suspended', 'completed'])
                ->groupBy('c.id', 'c.name', 'c.grade')->orderByDesc(DB::raw('COUNT(*)'))->limit(20)->selectRaw('c.name, c.grade, COUNT(*) n, SUM(w.amount) total')->get(),
            'by_month' => $this->payoutMonths($year),
            'by_method' => DB::table('sm_sch_payouts as p')->join('sm_sch_awards as w', 'w.id', '=', 'p.award_id')->where('w.school_year_id', $year)->where('p.status', 'paid')
                ->groupBy('p.method')->selectRaw('p.method, COUNT(*) n, SUM(p.amount) total')->get(),
        ];
    }

    public function export(Request $r): StreamedResponse
    {
        $this->g->need($r);
        $type = in_array($r->query('type'), ['awards', 'payouts', 'applications']) ? $r->query('type') : 'payouts';
        $this->g->log('export', null, null, 'export', "Xuất danh sách $type (CSV)", $r);
        $year = $this->g->year($r);
        return response()->streamDownload(function () use ($type, $r, $year) {
            $f = fopen('php://output', 'w');
            fwrite($f, "\xEF\xBB\xBF");
            if ($type === 'payouts') {
                fputcsv($f, ['Mã HS', 'Họ tên', 'Lớp', 'Chương trình', 'Đợt', 'Hạn chi', 'Số tiền', 'Hình thức', 'Trạng thái', 'Ngày chi', 'Người chi', 'Mã giao dịch']);
                foreach ($this->payQuery($r)->orderBy('p.due_date')->select('p.*', 's.code as sc', 's.full_name as sn', 'c.name as cn', 'g.name as pn')->cursor() as $x) {
                    fputcsv($f, [$x->sc, $x->sn, $x->cn, $x->pn, $x->installment_no, $x->due_date, $x->amount, $x->method, $x->status, $x->paid_at, $x->paid_by, $x->ref]);
                }
            } elseif ($type === 'awards') {
                fputcsv($f, ['Mã HS', 'Họ tên', 'Lớp', 'Chương trình', 'Số tiền', 'Số đợt', 'Trạng thái', 'Ngày bắt đầu', 'Người duyệt']);
                foreach ($this->awardQuery($r)->orderBy('w.id')->select('w.*', 's.code as sc', 's.full_name as sn', 'c.name as cn', 'p.name as pn')->cursor() as $x) {
                    fputcsv($f, [$x->sc, $x->sn, $x->cn, $x->pn, $x->amount, $x->installments, $x->status, $x->start_date, $x->approved_by]);
                }
            } else {
                fputcsv($f, ['Mã hồ sơ', 'Mã HS', 'Họ tên', 'Lớp', 'Chương trình', 'Điểm TB', 'Hạnh kiểm', 'Điểm ưu tiên', 'Trạng thái', 'Mức đề xuất', 'Người xử lý', 'Ngày tạo']);
                $q = DB::table('sm_sch_applications as a')->join('sm_students as s', 's.id', '=', 'a.student_id')->join('sm_classes as c', 'c.id', '=', 'a.class_id')->join('sm_sch_programs as p', 'p.id', '=', 'a.program_id')
                    ->where('a.school_year_id', $year)->orderBy('a.id')->select('a.*', 's.code as sc', 's.full_name as sn', 'c.name as cn', 'p.name as pn');
                foreach ($q->cursor() as $x) fputcsv($f, [$x->code, $x->sc, $x->sn, $x->cn, $x->pn, $x->gpa, $x->conduct, $x->score, $x->status, $x->proposed_amount, $x->reviewer_name, $x->created_at]);
            }
            fclose($f);
        }, "hoc-bong-$type-" . date('Ymd-His') . '.csv', ['Content-Type' => 'text/csv; charset=UTF-8']);
    }

    public function logs(Request $r)
    {
        $this->g->need($r);
        return DB::table('sm_sch_logs')->when($r->query('entity'), fn ($x, $v) => $x->where('entity', $v))->when($r->query('student_id'), fn ($x, $v) => $x->where('student_id', $v))
            ->orderByDesc('id')->paginate(min((int) $r->query('per_page', 20), 100));
    }
}
