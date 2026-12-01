<?php

namespace Modules\Scholarship\Controllers;

use App\Http\Controllers\Controller;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\Rule;
use Modules\Scholarship\Services\Eligibility;
use Modules\Scholarship\Services\SchGuard;

class CatalogController extends Controller
{
    private const KINDS = ['merit', 'need', 'talent', 'emergency', 'external'];

    public function __construct(private SchGuard $g, private Eligibility $el) {}

    private function program(int $id): object
    {
        $p = DB::table('sm_sch_programs')->where('id', $id)->first();
        abort_unless($p, 404, 'Không tìm thấy chương trình.');
        return $p;
    }

    /* -------------------------------------------------------------- meta */

    public function meta(Request $r)
    {
        $this->g->need($r);
        $year = $this->g->year($r);
        return [
            'year_id' => $year, 'server_date' => now()->format('Y-m-d'),
            'years' => DB::table('sm_school_years')->orderByDesc('id')->get(['id', 'label', 'is_current']),
            'classes' => DB::table('sm_classes')->where('school_year_id', $year)->orderBy('grade')->orderBy('name')->get(['id', 'name', 'grade']),
            'programs' => DB::table('sm_sch_programs')->orderBy('id')->get(['id', 'code', 'name', 'kind', 'status', 'amount']),
            'funds' => DB::table('sm_sch_funds')->orderBy('id')->get(['id', 'name', 'status']),
            'settings' => $this->g->settings(),
            'permissions' => ['manage' => $this->g->can($r, 'manage'), 'edit' => $this->g->can($r, 'view')],
            'staff' => $this->g->identity($r)['name'],
        ];
    }

    /* ---------------------------------------------------------- programs */

    public function programs(Request $r)
    {
        $this->g->need($r);
        $rows = DB::table('sm_sch_programs as p')->leftJoin('sm_sch_funds as f', 'f.id', '=', 'p.fund_id')
            ->when($r->query('status'), fn ($x, $v) => $x->where('p.status', $v))
            ->when($r->query('kind'), fn ($x, $v) => $x->where('p.kind', $v))
            ->when($r->query('q'), fn ($x, $v) => $x->where(fn ($w) => $w->where('p.name', 'like', "%$v%")->orWhere('p.code', 'like', "%$v%")))
            ->orderByRaw("FIELD(p.status,'open','draft','closed')")->orderBy('p.id')
            ->get(['p.*', 'f.name as fund_name']);
        return $rows->map(function ($p) {
            $p->docs = json_decode($p->docs ?? '[]', true);
            $p->usage = $this->el->usage($p->id);
            return $p;
        });
    }

    public function programShow(Request $r, int $id)
    {
        $this->g->need($r);
        $p = $this->program($id);
        $p->docs = json_decode($p->docs ?? '[]', true);
        $fund = $p->fund_id ? DB::table('sm_sch_funds')->where('id', $p->fund_id)->first() : null;
        return ['program' => $p, 'usage' => $this->el->usage($id), 'fund' => $fund,
            'by_status' => DB::table('sm_sch_applications')->where('program_id', $id)->groupBy('status')->selectRaw('status, COUNT(*) n')->pluck('n', 'status'),
            'recent' => DB::table('sm_sch_applications as a')->join('sm_students as s', 's.id', '=', 'a.student_id')->where('a.program_id', $id)
                ->orderByDesc('a.id')->limit(8)->get(['a.id', 'a.code', 'a.status', 'a.score', 's.full_name', 's.code as student_code'])];
    }

    private function programRules(?int $ignore = null): array
    {
        return [
            'code' => ['required', 'string', 'max:20', Rule::unique('sm_sch_programs', 'code')->ignore($ignore)],
            'name' => 'required|string|min:3|max:160', 'kind' => ['required', Rule::in(self::KINDS)],
            'description' => 'nullable|string|max:500', 'amount' => 'required|integer|min:0|max:1000000000',
            'cycle' => 'required|in:semester,year,once', 'gpa_basis' => 'required|in:sem1,sem2,year',
            'min_gpa' => 'nullable|numeric|min:0|max:10', 'min_conduct' => 'nullable|in:Chưa đạt,Đạt,Khá,Tốt',
            'need_required' => 'boolean', 'grades' => ['required', 'regex:/^(10|11|12)(,(10|11|12))*$/'],
            'quota' => 'required|integer|min:0|max:100000', 'budget' => 'required|integer|min:0|max:100000000000',
            'fund_id' => 'nullable|integer|exists:sm_sch_funds,id', 'open_date' => 'nullable|date', 'close_date' => 'nullable|date|after_or_equal:open_date',
            'docs' => 'nullable|array|max:12', 'docs.*' => 'string|max:80',
        ];
    }

    public function programStore(Request $r)
    {
        $this->g->need($r);
        $v = $r->validate($this->programRules());
        $id = DB::table('sm_sch_programs')->insertGetId($this->programRow($v) + ['status' => 'draft', 'created_by' => $this->g->actor($r), 'created_at' => now(), 'updated_at' => now()]);
        $this->g->log('program', $id, null, 'create', 'Tạo chương trình: ' . $v['name'], $r);
        return response()->json(['id' => $id, 'message' => 'Đã tạo chương trình (bản nháp). Ban giám hiệu mở đăng ký để bắt đầu nhận hồ sơ.'], 201);
    }

    public function programUpdate(Request $r, int $id)
    {
        $this->g->need($r);
        $old = $this->program($id);
        $v = $r->validate($this->programRules($id));
        if ($old->status !== 'draft') {
            abort_unless($this->g->can($r, 'manage'), 403, 'Chương trình đã mở đăng ký, chỉ Ban giám hiệu được chỉnh sửa.');
            abort_if(DB::table('sm_sch_awards')->where('program_id', $id)->exists() && (int) $v['amount'] !== (int) $old->amount, 422, 'Chương trình đã cấp suất, không thể đổi mức cấp.');
        }
        DB::table('sm_sch_programs')->where('id', $id)->update($this->programRow($v) + ['updated_at' => now()]);
        $this->g->log('program', $id, null, 'update', 'Cập nhật chương trình: ' . $v['name'], $r);
        return ['message' => 'Đã cập nhật chương trình.'];
    }

    private function programRow(array $v): array
    {
        return ['code' => strtoupper($v['code']), 'name' => $v['name'], 'kind' => $v['kind'], 'description' => $v['description'] ?? null, 'amount' => $v['amount'],
            'cycle' => $v['cycle'], 'gpa_basis' => $v['gpa_basis'], 'min_gpa' => $v['min_gpa'] ?? null, 'min_conduct' => $v['min_conduct'] ?? null,
            'need_required' => (int) ($v['need_required'] ?? 0), 'grades' => $v['grades'], 'quota' => $v['quota'], 'budget' => $v['budget'], 'fund_id' => $v['fund_id'] ?? null,
            'open_date' => $v['open_date'] ?? null, 'close_date' => $v['close_date'] ?? null, 'docs' => json_encode(array_values($v['docs'] ?? []), JSON_UNESCAPED_UNICODE)];
    }

    public function programStatus(Request $r, int $id)
    {
        $this->g->need($r, 'manage');
        $p = $this->program($id);
        $v = $r->validate(['status' => 'required|in:draft,open,closed']);
        if ($v['status'] === 'open') {
            abort_if((int) $p->amount <= 0, 422, 'Cần khai báo mức cấp trước khi mở đăng ký.');
            abort_if($p->close_date && $p->close_date < date('Y-m-d'), 422, 'Hạn đăng ký đã qua, hãy gia hạn ngày đóng trước khi mở.');
        }
        abort_if($v['status'] === 'draft' && DB::table('sm_sch_applications')->where('program_id', $id)->exists(), 422, 'Chương trình đã có hồ sơ, không thể chuyển về bản nháp.');
        DB::table('sm_sch_programs')->where('id', $id)->update(['status' => $v['status'], 'updated_at' => now()]);
        $this->g->log('program', $id, null, 'status', "Chuyển chương trình {$p->name} sang: {$v['status']}", $r);
        return ['message' => ['open' => 'Đã mở đăng ký.', 'closed' => 'Đã đóng chương trình.', 'draft' => 'Đã chuyển về bản nháp.'][$v['status']]];
    }

    public function programDestroy(Request $r, int $id)
    {
        $this->g->need($r, 'manage');
        $p = $this->program($id);
        abort_if(DB::table('sm_sch_applications')->where('program_id', $id)->exists(), 422, 'Chương trình đã có hồ sơ nên không thể xóa. Hãy đóng chương trình.');
        DB::table('sm_sch_programs')->where('id', $id)->delete();
        $this->g->log('program', null, null, 'delete', 'Xóa chương trình: ' . $p->name, $r);
        return ['message' => 'Đã xóa chương trình.'];
    }

    public function candidates(Request $r, int $id)
    {
        $this->g->need($r);
        $p = $this->program($id);
        $c = $this->el->candidates($p, $this->g->year($r), min(500, max(10, (int) $r->query('limit', 200))));
        return ['program' => ['id' => $p->id, 'name' => $p->name, 'quota' => $p->quota], 'total' => $c['total'], 'list' => $c['list']];
    }

    public function candidatesApply(Request $r, int $id)
    {
        $this->g->need($r);
        $p = $this->program($id);
        abort_unless($p->status === 'open', 422, 'Chương trình chưa mở đăng ký.');
        $v = $r->validate(['student_ids' => 'required|array|min:1|max:300', 'student_ids.*' => 'integer', 'reason' => 'nullable|string|max:800']);
        $year = $this->g->year($r);
        $ok = 0;
        foreach (array_unique($v['student_ids']) as $sid) {
            if ($this->el->createApplication($p, (int) $sid, $year, 'auto', $this->g->actor($r), $v['reason'] ?? 'Đề cử tự động theo tiêu chí chương trình.')) $ok++;
        }
        $this->g->log('program', $id, null, 'candidates', "Tạo $ok hồ sơ từ danh sách ứng viên: {$p->name}", $r);
        return ['created' => $ok, 'skipped' => count(array_unique($v['student_ids'])) - $ok, 'message' => "Đã tạo $ok hồ sơ để thẩm định."];
    }

    /* ------------------------------------------------------------- funds */

    public function funds(Request $r)
    {
        $this->g->need($r);
        return DB::table('sm_sch_funds')->orderByRaw("FIELD(status,'active','closed')")->orderBy('id')->get()->map(function ($f) {
            $committed = $this->el->fundCommitted($f->id);
            $paid = (int) DB::table('sm_sch_payouts as p')->join('sm_sch_awards as w', 'w.id', '=', 'p.award_id')->join('sm_sch_programs as g', 'g.id', '=', 'w.program_id')
                ->where('g.fund_id', $f->id)->where('p.status', 'paid')->sum('p.amount');
            $f->committed = $committed; $f->paid = $paid; $f->available = max(0, (int) $f->total_amount - $committed);
            $f->programs = DB::table('sm_sch_programs')->where('fund_id', $f->id)->count();
            return $f;
        });
    }

    private function fundRules(): array
    {
        return ['name' => 'required|string|min:3|max:120', 'donor' => 'nullable|string|max:120', 'total_amount' => 'required|integer|min:0|max:100000000000',
            'received_date' => 'nullable|date', 'note' => 'nullable|string|max:255', 'status' => 'nullable|in:active,closed'];
    }

    public function fundStore(Request $r)
    {
        $this->g->need($r, 'manage');
        $v = $r->validate($this->fundRules());
        $id = DB::table('sm_sch_funds')->insertGetId($v + ['status' => $v['status'] ?? 'active', 'created_at' => now(), 'updated_at' => now()]);
        $this->g->log('fund', $id, null, 'create', 'Thêm nguồn quỹ: ' . $v['name'], $r);
        return response()->json(['id' => $id, 'message' => 'Đã thêm nguồn quỹ.'], 201);
    }

    public function fundUpdate(Request $r, int $id)
    {
        $this->g->need($r, 'manage');
        $v = $r->validate($this->fundRules());
        abort_unless(DB::table('sm_sch_funds')->where('id', $id)->exists(), 404, 'Không tìm thấy nguồn quỹ.');
        abort_if((int) $v['total_amount'] < $this->el->fundCommitted($id), 422, 'Tổng quỹ không được nhỏ hơn số tiền đã cam kết chi.');
        DB::table('sm_sch_funds')->where('id', $id)->update($v + ['updated_at' => now()]);
        $this->g->log('fund', $id, null, 'update', 'Cập nhật nguồn quỹ: ' . $v['name'], $r);
        return ['message' => 'Đã cập nhật nguồn quỹ.'];
    }

    public function fundDeposit(Request $r, int $id)
    {
        $this->g->need($r, 'manage');
        $v = $r->validate(['amount' => 'required|integer|min:1|max:100000000000', 'note' => 'nullable|string|max:200']);
        $f = DB::table('sm_sch_funds')->where('id', $id)->first();
        abort_unless($f, 404, 'Không tìm thấy nguồn quỹ.');
        DB::table('sm_sch_funds')->where('id', $id)->update(['total_amount' => DB::raw('total_amount + ' . (int) $v['amount']), 'updated_at' => now()]);
        $this->g->log('fund', $id, null, 'deposit', 'Nhận thêm ' . SchGuard::vnd($v['amount']) . " vào quỹ {$f->name}" . (($v['note'] ?? '') ? ': ' . $v['note'] : ''), $r);
        return ['message' => 'Đã ghi nhận khoản đóng góp ' . SchGuard::vnd($v['amount']) . '.'];
    }

    public function fundDestroy(Request $r, int $id)
    {
        $this->g->need($r, 'manage');
        abort_if(DB::table('sm_sch_programs')->where('fund_id', $id)->exists(), 422, 'Quỹ đang được chương trình sử dụng nên không thể xóa.');
        DB::table('sm_sch_funds')->where('id', $id)->delete();
        return ['message' => 'Đã xóa nguồn quỹ.'];
    }

    /* ---------------------------------------------------------- settings */

    public function settings(Request $r)
    {
        $this->g->need($r);
        return $this->g->settings();
    }

    public function settingsUpdate(Request $r)
    {
        $this->g->need($r, 'manage');
        $v = $r->validate(['w_gpa' => 'required|integer|min:0|max:100', 'w_conduct' => 'required|integer|min:0|max:100', 'w_need' => 'required|integer|min:0|max:100',
            'approval_limit' => 'required|integer|min:0|max:1000000000', 'review_sla_days' => 'required|integer|min:1|max:90', 'low_fund_pct' => 'required|integer|min:1|max:90',
            'close_soon_days' => 'required|integer|min:1|max:60', 'default_method' => 'required|in:wallet,bank,cash']);
        abort_if($v['w_gpa'] + $v['w_conduct'] + $v['w_need'] <= 0, 422, 'Tổng trọng số phải lớn hơn 0.');
        foreach ($v as $k => $val) DB::table('sm_sch_settings')->updateOrInsert(['k' => $k], ['v' => (string) $val]);
        $this->g->forget();
        $this->g->log('settings', null, null, 'update', 'Cập nhật quy chế xét học bổng', $r);
        return ['message' => 'Đã lưu quy chế.', 'settings' => $this->g->settings()];
    }
}
