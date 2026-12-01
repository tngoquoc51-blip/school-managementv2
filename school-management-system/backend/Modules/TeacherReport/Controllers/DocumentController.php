<?php

namespace Modules\TeacherReport\Controllers;

use Illuminate\Routing\Controller;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Modules\TeacherReport\Services\TrService as T;

/** Báo cáo chuyên môn: soạn nháp → nộp → tổ trưởng/BGH duyệt hoặc trả lại. */
class DocumentController extends Controller
{
    private const FIELDS = ['title', 'period_type', 'period_label', 'semester', 'summary', 'achievements', 'difficulties', 'solutions', 'proposals'];

    private function log(int $id, string $action, $u, ?string $note = null): void
    {
        DB::table('tr_report_logs')->insert(['report_id' => $id, 'action' => $action, 'actor_id' => $u->id, 'actor_name' => $u->name ?? ('#' . $u->id), 'note' => $note, 'created_at' => now()]);
    }

    private function snapshot(int $tid, int $year, int $sem): array
    {
        $rows = T::classRows($tid, $year, $sem);
        return ['semester' => $sem, 'kpi' => T::kpi($rows, $tid, $year), 'classes' => $rows, 'at' => now()->toDateTimeString()];
    }

    private function find($id)
    {
        return DB::table('tr_reports as r')->join('sm_teachers as t', 't.id', '=', 'r.teacher_id')->leftJoin('sm_subjects as s', 's.id', '=', 't.main_subject_id')
            ->where('r.id', (int) $id)->first(['r.*', 't.full_name as teacher_name', 't.code as teacher_code', 's.name as subject']);
    }

    private function clean(Request $r): array
    {
        $d = [];
        foreach (self::FIELDS as $f) if ($r->has($f)) $d[$f] = is_string($r->input($f)) ? trim($r->input($f)) : $r->input($f);
        if (isset($d['semester'])) $d['semester'] = in_array((int) $d['semester'], [1, 2]) ? (int) $d['semester'] : 1;
        if (isset($d['period_type']) && ! in_array($d['period_type'], ['week', 'month', 'semester', 'year'])) $d['period_type'] = 'month';
        foreach (['title' => 200, 'period_label' => 60] as $k => $m) if (isset($d[$k])) $d[$k] = mb_substr($d[$k], 0, $m);
        foreach (['summary', 'achievements', 'difficulties', 'solutions', 'proposals'] as $k) if (isset($d[$k])) $d[$k] = mb_substr($d[$k], 0, 8000);
        return $d;
    }

    public function index(Request $r)
    {
        $u = T::actor($r);
        $y = T::year($r);
        $mine = T::myTeacherId($u);
        $scope = $r->query('scope', 'mine');
        $q = DB::table('tr_reports as r')->join('sm_teachers as t', 't.id', '=', 'r.teacher_id')->leftJoin('sm_subjects as s', 's.id', '=', 't.main_subject_id')
            ->where('r.school_year_id', $y);
        if ($scope === 'review' && T::isReviewer($u)) {
            $q->where('r.status', '!=', 'draft');
            if (! $u->hasAnyRole(['super_admin', 'principal', 'vice_principal', 'academic']) && $mine) {
                $q->where('t.main_subject_id', DB::table('sm_teachers')->where('id', $mine)->value('main_subject_id'));
            }
            if ($r->filled('teacher_id')) $q->where('r.teacher_id', (int) $r->query('teacher_id'));
        } else {
            if (! $mine) return T::ok(['items' => [], 'counts' => ['draft' => 0, 'submitted' => 0, 'approved' => 0, 'returned' => 0]]);
            $q->where('r.teacher_id', $mine);
        }
        $counts = (clone $q)->selectRaw('r.status, COUNT(*) n')->groupBy('r.status')->pluck('n', 'status');
        if ($r->filled('status')) $q->where('r.status', $r->query('status'));
        $items = $q->orderByRaw("FIELD(r.status,'submitted','returned','draft','approved')")->orderByDesc('r.updated_at')->limit(200)
            ->get(['r.id', 'r.title', 'r.period_type', 'r.period_label', 'r.semester', 'r.status', 'r.submitted_at', 'r.reviewed_at', 'r.reviewer_name', 'r.review_note', 'r.updated_at', 'r.teacher_id', 't.full_name as teacher_name', 's.name as subject']);
        return T::ok(['items' => $items, 'counts' => [
            'draft' => (int) ($counts['draft'] ?? 0), 'submitted' => (int) ($counts['submitted'] ?? 0), 'approved' => (int) ($counts['approved'] ?? 0), 'returned' => (int) ($counts['returned'] ?? 0)]]);
    }

    public function prefill(Request $r)
    {
        $tid = T::teacherId($r);
        if (! $tid) return T::fail('Tài khoản này chưa liên kết hồ sơ giáo viên.', 403);
        $y = T::year($r); $s = T::semester($r, $y);
        $snap = $this->snapshot($tid, $y, $s);
        $label = $r->query('period_label') ?: ('học kỳ ' . $s);
        return T::ok(['metrics' => $snap, 'suggest' => T::suggest($snap['classes'], $snap['kpi'], $label)]);
    }

    public function store(Request $r)
    {
        $u = T::actor($r);
        $tid = T::myTeacherId($u);
        if (! $tid) return T::fail('Chỉ giáo viên có hồ sơ liên kết mới tạo được báo cáo.', 403);
        $d = $this->clean($r);
        if (empty($d['title'])) return T::fail('Vui lòng nhập tiêu đề báo cáo.');
        $y = T::year($r); $s = $d['semester'] ?? T::semester($r, $y);
        $id = DB::table('tr_reports')->insertGetId($d + [
            'teacher_id' => $tid, 'school_year_id' => $y, 'semester' => $s, 'status' => 'draft',
            'metrics_json' => json_encode($this->snapshot($tid, $y, $s), JSON_UNESCAPED_UNICODE), 'created_at' => now(), 'updated_at' => now(),
        ]);
        $this->log($id, 'create', $u);
        return T::ok(['id' => $id], 201);
    }

    public function show(Request $r, $id)
    {
        $u = T::actor($r);
        $d = $this->find($id);
        if (! $d) return T::fail('Không tìm thấy báo cáo.', 404);
        $own = T::myTeacherId($u) === (int) $d->teacher_id;
        if (! $own && ! (T::isReviewer($u) && $d->status !== 'draft' && T::canView($u, (int) $d->teacher_id))) return T::fail('Bạn không có quyền xem báo cáo này.', 403);
        $d->metrics = $d->metrics_json ? json_decode($d->metrics_json, true) : null;
        unset($d->metrics_json);
        $d->logs = DB::table('tr_report_logs')->where('report_id', $d->id)->orderByDesc('id')->limit(50)->get(['action', 'actor_name', 'note', 'created_at']);
        $d->is_owner = $own;
        $d->can_review = ! $own || $u->hasRole('super_admin') ? (T::isReviewer($u) && $d->status === 'submitted' && T::canView($u, (int) $d->teacher_id)) : false;
        return T::ok($d);
    }

    public function update(Request $r, $id)
    {
        $u = T::actor($r);
        $d = $this->find($id);
        if (! $d) return T::fail('Không tìm thấy báo cáo.', 404);
        if (T::myTeacherId($u) !== (int) $d->teacher_id) return T::fail('Chỉ tác giả được sửa báo cáo.', 403);
        if (! in_array($d->status, ['draft', 'returned'])) return T::fail('Báo cáo đã nộp hoặc đã duyệt, không thể sửa.', 409);
        $data = $this->clean($r);
        if (array_key_exists('title', $data) && $data['title'] === '') return T::fail('Tiêu đề không được để trống.');
        if ($r->boolean('refresh_metrics')) $data['metrics_json'] = json_encode($this->snapshot((int) $d->teacher_id, (int) $d->school_year_id, $data['semester'] ?? (int) $d->semester), JSON_UNESCAPED_UNICODE);
        DB::table('tr_reports')->where('id', $d->id)->update($data + ['updated_at' => now()]);
        $this->log((int) $d->id, 'update', $u);
        return T::ok(['id' => (int) $d->id]);
    }

    public function destroy(Request $r, $id)
    {
        $u = T::actor($r);
        $d = $this->find($id);
        if (! $d) return T::fail('Không tìm thấy báo cáo.', 404);
        if (T::myTeacherId($u) !== (int) $d->teacher_id) return T::fail('Chỉ tác giả được xóa báo cáo.', 403);
        if ($d->status !== 'draft') return T::fail('Chỉ xóa được báo cáo đang ở dạng nháp.', 409);
        DB::table('tr_reports')->where('id', $d->id)->delete();
        DB::table('tr_report_logs')->where('report_id', $d->id)->delete();
        return T::ok(['deleted' => true]);
    }

    public function submit(Request $r, $id)
    {
        $u = T::actor($r);
        $d = $this->find($id);
        if (! $d) return T::fail('Không tìm thấy báo cáo.', 404);
        if (T::myTeacherId($u) !== (int) $d->teacher_id) return T::fail('Chỉ tác giả được nộp báo cáo.', 403);
        if (! in_array($d->status, ['draft', 'returned'])) return T::fail('Báo cáo này đã được nộp.', 409);
        if (trim((string) $d->summary) === '') return T::fail('Hãy điền phần "Tổng kết chung" trước khi nộp.');
        DB::table('tr_reports')->where('id', $d->id)->update([
            'status' => 'submitted', 'submitted_at' => now(), 'review_note' => null, 'reviewer_id' => null, 'reviewer_name' => null, 'reviewed_at' => null,
            'metrics_json' => json_encode($this->snapshot((int) $d->teacher_id, (int) $d->school_year_id, (int) $d->semester), JSON_UNESCAPED_UNICODE), 'updated_at' => now()]);
        $this->log((int) $d->id, 'submit', $u);
        return T::ok(['status' => 'submitted']);
    }

    public function review(Request $r, $id)
    {
        $u = T::actor($r);
        $d = $this->find($id);
        if (! $d) return T::fail('Không tìm thấy báo cáo.', 404);
        if (! T::isReviewer($u) || ! T::canView($u, (int) $d->teacher_id)) return T::fail('Bạn không có quyền duyệt báo cáo này.', 403);
        if (T::myTeacherId($u) === (int) $d->teacher_id && ! $u->hasRole('super_admin')) return T::fail('Không thể tự duyệt báo cáo của chính mình.', 403);
        if ($d->status !== 'submitted') return T::fail('Báo cáo không ở trạng thái chờ duyệt.', 409);
        $act = $r->input('action');
        if (! in_array($act, ['approve', 'return'])) return T::fail('Hành động không hợp lệ.');
        $note = trim((string) $r->input('note', ''));
        if ($act === 'return' && $note === '') return T::fail('Hãy nhập lý do trả lại để giáo viên chỉnh sửa.');
        DB::table('tr_reports')->where('id', $d->id)->update([
            'status' => $act === 'approve' ? 'approved' : 'returned', 'reviewer_id' => $u->id, 'reviewer_name' => $u->name ?? ('#' . $u->id),
            'review_note' => mb_substr($note, 0, 1000) ?: null, 'reviewed_at' => now(), 'updated_at' => now()]);
        $this->log((int) $d->id, $act, $u, $note ?: null);
        return T::ok(['status' => $act === 'approve' ? 'approved' : 'returned']);
    }
}
