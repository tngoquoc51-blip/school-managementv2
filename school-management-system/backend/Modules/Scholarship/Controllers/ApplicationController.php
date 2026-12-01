<?php

namespace Modules\Scholarship\Controllers;

use App\Http\Controllers\Controller;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Modules\Scholarship\Services\Eligibility;
use Modules\Scholarship\Services\SchGuard;
use Symfony\Component\HttpKernel\Exception\HttpException;

class ApplicationController extends Controller
{
    private const PENDING = ['submitted', 'reviewing', 'need_info', 'recommended'];
    private const FINAL = ['approved', 'rejected', 'withdrawn'];

    public function __construct(private SchGuard $g, private Eligibility $el) {}

    private function app(int $id): object
    {
        $a = DB::table('sm_sch_applications')->where('id', $id)->first();
        abort_unless($a, 404, 'Không tìm thấy hồ sơ.');
        return $a;
    }

    private function base(Request $r)
    {
        return DB::table('sm_sch_applications as a')
            ->join('sm_students as s', 's.id', '=', 'a.student_id')->join('sm_classes as c', 'c.id', '=', 'a.class_id')
            ->join('sm_sch_programs as p', 'p.id', '=', 'a.program_id')
            ->where('a.school_year_id', $this->g->year($r))
            ->when($r->query('program_id'), fn ($x, $v) => $x->where('a.program_id', $v))
            ->when($r->query('class_id'), fn ($x, $v) => $x->where('a.class_id', $v))
            ->when($r->query('grade'), fn ($x, $v) => $x->where('c.grade', $v))
            ->when($r->query('source'), fn ($x, $v) => $x->where('a.source', $v))
            ->when($r->query('q'), function ($x, $v) {
                $like = '%' . trim($v) . '%';
                $x->where(fn ($w) => $w->where('s.full_name', 'like', $like)->orWhere('s.code', 'like', $like)->orWhere('a.code', 'like', $like));
            });
    }

    /* -------------------------------------------------------- applications */

    public function index(Request $r)
    {
        $this->g->need($r);
        $counts = $this->base($r)->selectRaw('a.status, COUNT(*) n')->groupBy('a.status')->pluck('n', 'status');
        $q = $this->base($r)->when($r->query('status'), function ($x, $v) {
            $v === 'pending' ? $x->whereIn('a.status', self::PENDING) : $x->where('a.status', $v);
        });
        $sort = $r->query('sort') === 'score' ? 'a.score' : 'a.created_at';
        $list = $q->orderBy($sort, 'desc')->orderByDesc('a.id')
            ->select('a.*', 's.code as student_code', 's.full_name as student_name', 'c.name as class_name', 'c.grade', 'p.name as program_name', 'p.code as program_code', 'p.kind', 'p.amount as program_amount')
            ->paginate(min((int) $r->query('per_page', 15), 100));
        return ['counts' => $counts, 'list' => $list];
    }

    public function show(Request $r, int $id)
    {
        $this->g->need($r);
        $a = $this->app($id);
        $p = DB::table('sm_sch_programs')->where('id', $a->program_id)->first();
        $stu = DB::table('sm_students')->where('id', $a->student_id)->first(['id', 'code', 'full_name', 'gender', 'birth_date']);
        $cls = DB::table('sm_classes')->where('id', $a->class_id)->first(['id', 'name', 'grade']);
        $snap = $this->el->snapshot($p, $a->student_id, $a->school_year_id);
        $checks = $this->el->checks($p, $snap);
        $award = DB::table('sm_sch_awards')->where('application_id', $id)->first();
        $a->docs = json_decode($a->docs ?? '{}', true) ?: (object) [];
        $p->docs = json_decode($p->docs ?? '[]', true);
        $usage = $this->el->usage($p->id);
        $fund = $p->fund_id ? DB::table('sm_sch_funds')->where('id', $p->fund_id)->first() : null;
        return [
            'application' => $a, 'program' => $p, 'student' => $stu, 'class' => $cls, 'snapshot' => $snap, 'checks' => $checks, 'eligible' => $this->el->eligible($checks),
            'award' => $award, 'payouts' => $award ? DB::table('sm_sch_payouts')->where('award_id', $award->id)->orderBy('installment_no')->get() : [],
            'usage' => $usage, 'fund_available' => $fund ? max(0, (int) $fund->total_amount - $this->el->fundCommitted($fund->id)) : null,
            'logs' => DB::table('sm_sch_logs')->where('entity', 'application')->where('entity_id', $id)->orderByDesc('id')->get(),
            'history' => DB::table('sm_sch_awards as w')->join('sm_sch_programs as g', 'g.id', '=', 'w.program_id')->where('w.student_id', $a->student_id)->where('w.application_id', '<>', $id)
                ->orderByDesc('w.id')->limit(6)->get(['w.id', 'g.name as program_name', 'w.amount', 'w.status', 'w.start_date']),
            'limits' => ['approval_limit' => $this->g->settings()['approval_limit'], 'can_manage' => $this->g->can($r, 'manage')],
        ];
    }

    public function store(Request $r)
    {
        $this->g->need($r);
        $v = $r->validate(['program_id' => 'required|integer|exists:sm_sch_programs,id', 'student_id' => 'required|integer|exists:sm_students,id',
            'reason' => 'nullable|string|max:800', 'source' => 'nullable|in:student,teacher,accountant', 'force' => 'boolean']);
        $p = DB::table('sm_sch_programs')->where('id', $v['program_id'])->first();
        abort_unless($p->status === 'open', 422, 'Chương trình chưa mở đăng ký hoặc đã đóng.');
        $year = $this->g->year($r);
        $snap = $this->el->snapshot($p, $v['student_id'], $year);
        abort_unless($snap['enrolled'], 422, 'Học sinh chưa được xếp lớp trong năm học này.');
        $checks = $this->el->checks($p, $snap);
        if (! $this->el->eligible($checks) && ! ($v['force'] ?? false)) {
            return response()->json(['message' => 'Học sinh chưa đáp ứng đủ tiêu chí của chương trình.', 'checks' => $checks, 'can_force' => true], 422);
        }
        $id = $this->el->createApplication($p, $v['student_id'], $year, $v['source'] ?? 'accountant', $this->g->actor($r), $v['reason'] ?? null);
        abort_unless($id, 422, 'Học sinh đã có hồ sơ còn hiệu lực ở chương trình này.');
        return response()->json(['id' => $id, 'message' => 'Đã tiếp nhận hồ sơ.'], 201);
    }

    public function docs(Request $r, int $id)
    {
        $this->g->need($r);
        $a = $this->app($id);
        abort_if(in_array($a->status, self::FINAL), 422, 'Hồ sơ đã chốt, không thể sửa danh mục giấy tờ.');
        $v = $r->validate(['docs' => 'required|array|max:20', 'docs.*' => 'boolean']);
        DB::table('sm_sch_applications')->where('id', $id)->update(['docs' => json_encode($v['docs'], JSON_UNESCAPED_UNICODE), 'updated_at' => now()]);
        $this->g->log('application', $id, $a->student_id, 'docs', 'Cập nhật danh mục giấy tờ', $r);
        return ['message' => 'Đã lưu danh mục giấy tờ.'];
    }

    public function action(Request $r, int $id)
    {
        $this->g->need($r);
        $v = $r->validate(['action' => 'required|in:review,need_info,recommend,approve,reject,withdraw,reopen', 'note' => 'nullable|string|max:255',
            'amount' => 'nullable|integer|min:0|max:1000000000', 'installments' => 'nullable|integer|min:1|max:12', 'first_due' => 'nullable|date', 'force' => 'boolean']);
        return ['message' => $this->doAction($r, $id, $v)];
    }

    public function bulk(Request $r)
    {
        $this->g->need($r);
        $v = $r->validate(['ids' => 'required|array|min:1|max:100', 'ids.*' => 'integer', 'action' => 'required|in:review,recommend,approve,reject',
            'note' => 'nullable|string|max:255', 'force' => 'boolean']);
        $done = 0; $failed = [];
        foreach (array_unique($v['ids']) as $id) {
            try { $this->doAction($r, (int) $id, ['action' => $v['action'], 'note' => $v['note'] ?? null, 'force' => $v['force'] ?? false]); $done++; }
            catch (HttpException $e) { $failed[] = ['id' => $id, 'message' => $e->getMessage()]; }
        }
        return ['done' => $done, 'failed' => $failed, 'message' => "Đã xử lý $done hồ sơ" . ($failed ? ', ' . count($failed) . ' hồ sơ không thực hiện được.' : '.')];
    }

    private function doAction(Request $r, int $id, array $v): string
    {
        $a = $this->app($id);
        $p = DB::table('sm_sch_programs')->where('id', $a->program_id)->first();
        $note = $v['note'] ?? null;
        $actor = $this->g->actor($r);
        $upd = ['reviewer_name' => $actor, 'reviewed_at' => now(), 'review_note' => $note, 'updated_at' => now()];
        $final = in_array($a->status, self::FINAL);

        switch ($v['action']) {
            case 'review':
                abort_unless(in_array($a->status, ['submitted', 'need_info', 'recommended']), 422, 'Hồ sơ không ở trạng thái có thể tiếp nhận thẩm định.');
                DB::table('sm_sch_applications')->where('id', $id)->update(['status' => 'reviewing'] + $upd);
                $this->g->log('application', $id, $a->student_id, 'review', 'Tiếp nhận thẩm định', $r);
                return 'Đã chuyển sang thẩm định.';
            case 'need_info':
                abort_if($final, 422, 'Hồ sơ đã chốt.');
                abort_if(blank($note), 422, 'Vui lòng ghi rõ nội dung cần bổ sung.');
                DB::table('sm_sch_applications')->where('id', $id)->update(['status' => 'need_info'] + $upd);
                $this->g->log('application', $id, $a->student_id, 'need_info', 'Yêu cầu bổ sung: ' . $note, $r);
                return 'Đã yêu cầu bổ sung hồ sơ.';
            case 'recommend':
                abort_if($final || $a->status === 'recommended', 422, 'Hồ sơ không thể đề xuất ở trạng thái hiện tại.');
                $amt = (int) ($v['amount'] ?? $a->proposed_amount ?? $p->amount);
                abort_if($p->amount > 0 && $amt > $p->amount, 422, 'Vượt mức cấp tối đa của chương trình (' . SchGuard::vnd($p->amount) . ').');
                DB::table('sm_sch_applications')->where('id', $id)->update(['status' => 'recommended', 'proposed_amount' => $amt] + $upd);
                $this->g->log('application', $id, $a->student_id, 'recommend', 'Đề xuất Ban giám hiệu duyệt ' . SchGuard::vnd($amt), $r);
                return 'Đã đề xuất Ban giám hiệu duyệt.';
            case 'reject':
                abort_if($final, 422, 'Hồ sơ đã chốt.');
                abort_if(blank($note), 422, 'Vui lòng ghi lý do từ chối.');
                DB::table('sm_sch_applications')->where('id', $id)->update(['status' => 'rejected'] + $upd);
                $this->g->log('application', $id, $a->student_id, 'reject', 'Từ chối: ' . $note, $r);
                return 'Đã từ chối hồ sơ.';
            case 'withdraw':
                abort_if($final, 422, 'Hồ sơ đã chốt.');
                DB::table('sm_sch_applications')->where('id', $id)->update(['status' => 'withdrawn'] + $upd);
                $this->g->log('application', $id, $a->student_id, 'withdraw', 'Rút hồ sơ' . ($note ? ': ' . $note : ''), $r);
                return 'Đã rút hồ sơ.';
            case 'reopen':
                $this->g->need($r, 'manage');
                abort_unless(in_array($a->status, ['rejected', 'withdrawn']), 422, 'Chỉ mở lại được hồ sơ đã từ chối hoặc đã rút.');
                abort_if(DB::table('sm_sch_applications')->where('program_id', $a->program_id)->where('student_id', $a->student_id)->where('school_year_id', $a->school_year_id)
                    ->where('id', '<>', $id)->whereNotIn('status', ['rejected', 'withdrawn'])->exists(), 422, 'Học sinh đã có hồ sơ khác còn hiệu lực.');
                DB::table('sm_sch_applications')->where('id', $id)->update(['status' => 'submitted', 'reviewer_name' => null, 'reviewed_at' => null, 'review_note' => null, 'updated_at' => now()]);
                $this->g->log('application', $id, $a->student_id, 'reopen', 'Mở lại hồ sơ', $r);
                return 'Đã mở lại hồ sơ.';
            case 'approve':
                return $this->approve($r, $a, $p, $v);
        }
        abort(422, 'Thao tác không hợp lệ.');
    }

    private function approve(Request $r, object $a, object $p, array $v): string
    {
        abort_if(in_array($a->status, self::FINAL), 422, 'Hồ sơ đã chốt.');
        $amount = (int) ($v['amount'] ?? $a->proposed_amount ?? $p->amount);
        abort_if($amount <= 0, 422, 'Số tiền cấp phải lớn hơn 0.');
        abort_if($p->amount > 0 && $amount > $p->amount, 422, 'Vượt mức cấp tối đa của chương trình (' . SchGuard::vnd($p->amount) . ').');
        $limit = $this->g->settings()['approval_limit'];
        abort_if(! $this->g->can($r, 'manage') && $amount > $limit, 403, 'Số tiền vượt hạn mức kế toán tự duyệt (' . SchGuard::vnd($limit) . '). Hãy chọn "Đề xuất Ban giám hiệu duyệt".');
        $missing = array_keys(array_filter(json_decode($a->docs ?? '{}', true) ?: [], fn ($x) => ! $x));
        abort_if($missing && ! ($v['force'] ?? false), 422, 'Hồ sơ còn thiếu giấy tờ: ' . implode(', ', $missing) . '. Bổ sung giấy tờ hoặc chọn "duyệt dù thiếu giấy tờ".');
        $n = (int) ($v['installments'] ?? ($p->cycle === 'semester' ? 2 : 1));
        $first = $v['first_due'] ?? date('Y-m-d', strtotime('+7 days'));
        $actor = $this->g->actor($r);

        DB::transaction(function () use ($a, $p, $amount, $n, $first, $v, $actor, $r) {
            DB::table('sm_sch_programs')->where('id', $p->id)->lockForUpdate()->first(); // tuần tự hóa việc duyệt cùng chương trình
            $u = $this->el->usage($p->id);
            abort_if($p->quota > 0 && $u['awards'] >= $p->quota, 422, "Chương trình đã hết suất ({$p->quota} suất).");
            abort_if($p->budget > 0 && $u['committed'] + $amount > $p->budget, 422, 'Vượt ngân sách chương trình. Còn lại ' . SchGuard::vnd(max(0, $p->budget - $u['committed'])) . '.');
            if ($p->fund_id) {
                $f = DB::table('sm_sch_funds')->where('id', $p->fund_id)->lockForUpdate()->first();
                $left = (int) $f->total_amount - $this->el->fundCommitted($f->id);
                abort_if($f->status !== 'active', 422, "Nguồn quỹ \"{$f->name}\" đã đóng.");
                abort_if($left < $amount, 422, "Nguồn quỹ \"{$f->name}\" không đủ, còn " . SchGuard::vnd($left) . '.');
            }
            $now = now();
            $awardId = DB::table('sm_sch_awards')->insertGetId(['application_id' => $a->id, 'program_id' => $p->id, 'student_id' => $a->student_id, 'school_year_id' => $a->school_year_id,
                'amount' => $amount, 'installments' => $n, 'start_date' => date('Y-m-d'), 'status' => 'active', 'note' => $v['note'] ?? null, 'approved_by' => $actor, 'created_at' => $now, 'updated_at' => $now]);
            $each = intdiv($amount, $n);
            for ($i = 1; $i <= $n; $i++) {
                DB::table('sm_sch_payouts')->insert(['award_id' => $awardId, 'student_id' => $a->student_id, 'installment_no' => $i,
                    'due_date' => date('Y-m-d', strtotime($first . ' +' . (($i - 1) * 30) . ' days')), 'amount' => $i === $n ? $amount - $each * ($n - 1) : $each, 'status' => 'scheduled', 'created_at' => $now]);
            }
            DB::table('sm_sch_applications')->where('id', $a->id)->update(['status' => 'approved', 'proposed_amount' => $amount, 'reviewer_name' => $actor, 'reviewed_at' => $now,
                'review_note' => $v['note'] ?? null, 'updated_at' => $now]);
            $this->g->log('application', $a->id, $a->student_id, 'approve', 'Duyệt cấp ' . SchGuard::vnd($amount) . " ($n đợt) – {$p->name}", $r);
            $this->g->log('award', $awardId, $a->student_id, 'create', 'Tạo suất ' . SchGuard::vnd($amount) . " – {$p->name}", $r);
        });
        return 'Đã duyệt cấp ' . SchGuard::vnd($amount) . ' và tạo lịch chi trả ' . $n . ' đợt.';
    }

    /* ------------------------------------------------------------- waivers */

    public function waivers(Request $r)
    {
        $this->g->need($r);
        $year = $this->g->year($r);
        $q = fn () => DB::table('sm_fee_waivers as w')->join('sm_students as s', 's.id', '=', 'w.student_id')
            ->leftJoin('sm_enrollments as e', fn ($j) => $j->on('e.student_id', '=', 'w.student_id')->where('e.school_year_id', $year))
            ->leftJoin('sm_classes as c', 'c.id', '=', 'e.class_id')->where('w.school_year_id', $year)
            ->when($r->query('kind'), fn ($x, $v) => $x->where('w.kind', $v))
            ->when($r->query('q'), fn ($x, $v) => $x->where(fn ($w) => $w->where('s.full_name', 'like', "%$v%")->orWhere('s.code', 'like', "%$v%")));
        return ['summary' => DB::table('sm_fee_waivers')->where('school_year_id', $year)->groupBy('kind')->selectRaw('kind, COUNT(*) n, MAX(percent) pct')->get(),
            'list' => $q()->orderByDesc('w.id')->select('w.*', 's.code as student_code', 's.full_name as student_name', 'c.name as class_name', 'c.grade')->paginate(min((int) $r->query('per_page', 15), 100))];
    }

    private function waiverRules(): array
    {
        return ['kind' => 'required|in:poor_household,near_poor,policy_family,sibling,other', 'label' => 'nullable|string|max:120', 'percent' => 'required|integer|min:0|max:100', 'note' => 'nullable|string|max:255'];
    }

    public function waiverStore(Request $r)
    {
        $this->g->need($r);
        $v = $r->validate($this->waiverRules() + ['student_id' => 'required|integer|exists:sm_students,id']);
        $year = $this->g->year($r);
        abort_if(DB::table('sm_fee_waivers')->where('student_id', $v['student_id'])->where('school_year_id', $year)->where('kind', $v['kind'])->exists(), 422, 'Học sinh đã có diện miễn giảm này trong năm học.');
        $id = DB::table('sm_fee_waivers')->insertGetId(['student_id' => $v['student_id'], 'school_year_id' => $year, 'kind' => $v['kind'], 'label' => $v['label'] ?: (Eligibility::KIND_LABEL[$v['kind']] ?? 'Miễn giảm'),
            'percent' => $v['percent'], 'note' => $v['note'] ?? null, 'approved_by' => $this->g->actor($r), 'created_at' => now()]);
        $this->g->log('waiver', $id, $v['student_id'], 'create', "Cấp miễn giảm {$v['percent']}% (" . ($v['label'] ?: $v['kind']) . ')', $r);
        return response()->json(['id' => $id, 'message' => 'Đã cấp miễn giảm học phí. Áp dụng cho hóa đơn phát hành từ nay.'], 201);
    }

    public function waiverUpdate(Request $r, int $id)
    {
        $this->g->need($r);
        $w = DB::table('sm_fee_waivers')->where('id', $id)->first();
        abort_unless($w, 404, 'Không tìm thấy bản ghi miễn giảm.');
        $v = $r->validate($this->waiverRules());
        abort_if(DB::table('sm_fee_waivers')->where('student_id', $w->student_id)->where('school_year_id', $w->school_year_id)->where('kind', $v['kind'])->where('id', '<>', $id)->exists(), 422, 'Học sinh đã có diện miễn giảm này trong năm học.');
        DB::table('sm_fee_waivers')->where('id', $id)->update(['kind' => $v['kind'], 'label' => $v['label'] ?: (Eligibility::KIND_LABEL[$v['kind']] ?? $w->label), 'percent' => $v['percent'], 'note' => $v['note'] ?? null]);
        $this->g->log('waiver', $id, $w->student_id, 'update', "Cập nhật miễn giảm thành {$v['percent']}%", $r);
        return ['message' => 'Đã cập nhật miễn giảm.'];
    }

    public function waiverDestroy(Request $r, int $id)
    {
        $this->g->need($r, 'manage');
        $w = DB::table('sm_fee_waivers')->where('id', $id)->first();
        abort_unless($w, 404, 'Không tìm thấy bản ghi miễn giảm.');
        DB::table('sm_fee_waivers')->where('id', $id)->delete();
        $this->g->log('waiver', null, $w->student_id, 'delete', "Thu hồi miễn giảm {$w->percent}% ({$w->label})", $r);
        return ['message' => 'Đã thu hồi miễn giảm.'];
    }

    /* ------------------------------------------------------------- students */

    public function studentSearch(Request $r)
    {
        $this->g->need($r);
        $year = $this->g->year($r);
        $like = '%' . trim((string) $r->query('q', '')) . '%';
        $rows = DB::table('sm_students as s')
            ->join('sm_enrollments as e', fn ($j) => $j->on('e.student_id', '=', 's.id')->where('e.school_year_id', $year))
            ->join('sm_classes as c', 'c.id', '=', 'e.class_id')
            ->leftJoin('v_sch_gpa as g', fn ($j) => $j->on('g.student_id', '=', 's.id')->where('g.school_year_id', $year))
            ->leftJoin('sm_conduct as cd', fn ($j) => $j->on('cd.student_id', '=', 's.id')->where('cd.school_year_id', $year))
            ->where(fn ($w) => $w->where('s.full_name', 'like', $like)->orWhere('s.code', 'like', $like))
            ->orderBy('s.full_name')->limit(12)
            ->get(['s.id', 's.code', 's.full_name', 'c.name as class_name', 'c.grade', 'g.gpa_year as gpa', 'cd.year_result as conduct']);
        return $rows->map(function ($x) use ($year) { $x->need_tag = $this->el->needTag($x->id, $year); return $x; });
    }

    public function studentProfile(Request $r, int $id)
    {
        $this->g->need($r);
        $year = $this->g->year($r);
        $st = DB::table('sm_students')->where('id', $id)->first();
        abort_unless($st, 404, 'Không tìm thấy học sinh.');
        $cls = DB::table('sm_enrollments as e')->join('sm_classes as c', 'c.id', '=', 'e.class_id')->where('e.student_id', $id)->where('e.school_year_id', $year)->first(['c.id', 'c.name', 'c.grade']);
        $wallet = DB::table('sm_wallets')->where('student_code', $st->code)->first();
        $openPrograms = DB::table('sm_sch_programs')->where('status', 'open')->get();
        $fit = $openPrograms->map(function ($p) use ($id, $year) {
            $snap = $this->el->snapshot($p, $id, $year);
            $checks = $this->el->checks($p, $snap);
            $has = DB::table('sm_sch_applications')->where('program_id', $p->id)->where('student_id', $id)->where('school_year_id', $year)->whereNotIn('status', ['rejected', 'withdrawn'])->exists();
            return ['program_id' => $p->id, 'name' => $p->name, 'amount' => $p->amount, 'eligible' => $this->el->eligible($checks), 'score' => $snap['score'], 'applied' => $has,
                'failed' => array_values(array_map(fn ($c) => $c['label'], array_filter($checks, fn ($c) => ! $c['ok'])))];
        })->values();
        return [
            'student' => $st, 'class' => $cls, 'year_id' => $year,
            'gpa' => DB::table('v_sch_gpa')->where('student_id', $id)->orderByDesc('school_year_id')->get(),
            'conduct' => DB::table('sm_conduct')->where('student_id', $id)->orderByDesc('school_year_id')->get(),
            'need_tag' => $this->el->needTag($id, $year),
            'waivers' => DB::table('sm_fee_waivers')->where('student_id', $id)->orderByDesc('school_year_id')->orderByDesc('id')->get(),
            'applications' => DB::table('sm_sch_applications as a')->join('sm_sch_programs as p', 'p.id', '=', 'a.program_id')->where('a.student_id', $id)->orderByDesc('a.id')->get(['a.id', 'a.code', 'a.status', 'a.score', 'p.name as program_name', 'a.created_at']),
            'awards' => DB::table('sm_sch_awards as w')->join('sm_sch_programs as p', 'p.id', '=', 'w.program_id')->where('w.student_id', $id)->orderByDesc('w.id')->get(['w.id', 'w.amount', 'w.status', 'w.start_date', 'p.name as program_name']),
            'received' => (int) DB::table('sm_sch_payouts')->where('student_id', $id)->where('status', 'paid')->sum('amount'),
            'scheduled' => (int) DB::table('sm_sch_payouts')->where('student_id', $id)->where('status', 'scheduled')->sum('amount'),
            'wallet' => $wallet, 'wallet_tx' => DB::table('sm_wallet_tx')->where('student_code', $st->code)->orderByDesc('id')->limit(5)->get(),
            'invoices' => DB::table('sm_invoices')->where('student_id', $id)->where('school_year_id', $year)->selectRaw("COUNT(*) n, COALESCE(SUM(total),0) total, SUM(status NOT IN ('paid','cancelled')) open_n")->first(),
            'fit' => $fit, 'timeline' => DB::table('sm_sch_logs')->where('student_id', $id)->orderByDesc('id')->limit(20)->get(),
        ];
    }
}
