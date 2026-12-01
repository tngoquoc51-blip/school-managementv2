<?php

namespace Modules\AcademicTrack\Controllers;

use App\Http\Controllers\Controller;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;
use Modules\AcademicTrack\Services\TrackService;

/** Hồ sơ học lực của MỘT học sinh + ghi chú, kế hoạch hỗ trợ, mục tiêu, đề xuất khen thưởng. */
class StudentController extends Controller
{
    public function __construct(private TrackService $svc)
    {
    }

    /** Chỉ GVCN của chính lớp học sinh đó mới được ghi; Ban Giám hiệu chỉ xem */
    private function writer(Request $r, object $st): object
    {
        $u = $r->user();
        abort_if($u->is_bgh, 403, 'Ban Giám hiệu chỉ xem, không ghi thay giáo viên chủ nhiệm.');
        abort_unless($this->svc->isHomeroom($u, $st->class), 403, 'Chỉ giáo viên chủ nhiệm của lớp mới được ghi cho học sinh này.');
        return $u;
    }

    public function profile(Request $r, int $id): JsonResponse
    {
        $u = $r->user();
        $st = $this->svc->studentOrFail($id, $u, (int) $r->query('year_id') ?: null);
        $yid = (int) $st->year->id;
        $cid = (int) $st->class->id;
        $subjects = $this->svc->subjects();

        $periods = [];
        foreach (['1', '2', 'year'] as $k) {
            $sem = $k === 'year' ? 'year' : (int) $k;
            $board = $this->svc->board($cid, $yid, $sem);
            $row = collect($board)->firstWhere('id', $id);
            $subs = [];
            foreach ($subjects as $s) {
                $cell = $row['cells'][$s->id] ?? null;
                if (!$cell) {
                    continue;
                }
                $vals = array_filter(array_map(fn ($b) => $b['cells'][$s->id]['tbm'] ?? null, $board), fn ($v) => $v !== null);
                $ca = $vals ? round(array_sum($vals) / count($vals), 2) : null;
                $subs[] = ['subject_id' => $s->id, 'name' => $s->name, 'code' => $s->code, 'assessed' => $s->assessed, 'tx' => $cell['tx'], 'gk' => $cell['gk'], 'ck' => $cell['ck'],
                    'tbm' => $cell['tbm'], 'assessment' => $cell['assessment'], 'hk1' => $cell['hk1'] ?? null, 'hk2' => $cell['hk2'] ?? null, 'class_avg' => $ca,
                    'delta' => ($cell['tbm'] !== null && $ca !== null) ? round($cell['tbm'] - $ca, 2) : null];
            }
            $periods[$k] = ['avg' => $row['avg'], 'level' => $row['level'], 'rank' => $row['rank'], 'class_size' => count($board), 'conduct' => $row['conduct'],
                'below5' => $row['below5'], 'below35' => $row['below35'], 'subjects' => $subs];
        }

        // Lịch sử học lực qua các năm của chính học sinh này
        $history = [];
        foreach (DB::table('sm_grades')->where('student_id', $id)->distinct()->orderBy('school_year_id')->pluck('school_year_id') as $yy) {
            $lab = DB::table('sm_school_years')->where('id', $yy)->value('label');
            $cond = $this->svc->conduct([$id], (int) $yy)[$id] ?? [];
            $h = ['year_id' => (int) $yy, 'label' => $lab];
            foreach (['1', '2', 'year'] as $k) {
                $cells = $this->svc->grades((int) $yy, $k === 'year' ? 'year' : (int) $k, ['student_id' => $id])[$id] ?? [];
                $ev = $this->svc->evaluate($cells);
                $h[$k] = ['avg' => $ev['avg'], 'level' => $ev['level'], 'conduct' => $cond[$k] ?? null];
            }
            $history[] = $h;
        }

        $att = DB::table('sm_att_lessons')->where('student_id', $id)->where('school_year_id', $yid)
            ->selectRaw("COUNT(*) AS total, COALESCE(SUM(status='present'),0) AS present, COALESCE(SUM(status='late'),0) AS late, COALESCE(SUM(status='excused'),0) AS excused, COALESCE(SUM(status='unexcused'),0) AS unexcused")->first();

        $default = (string) $this->svc->defaultSemester($yid);
        $sub = collect($periods[$default]['subjects'])->filter(fn ($s) => $s['delta'] !== null)->sortByDesc('delta')->values();

        return response()->json([
            'student' => ['id' => $st->id, 'code' => $st->code, 'full_name' => $st->full_name, 'gender' => $st->gender, 'birth_date' => $st->birth_date],
            'class' => ['id' => $cid, 'name' => $st->class->name, 'homeroom_name' => $st->class->homeroom_name], 'year' => ['id' => $yid, 'label' => $st->year->label],
            'default_semester' => $default, 'periods' => $periods, 'history' => $history,
            'strengths' => $sub->take(3)->all(), 'weaknesses' => $sub->reverse()->take(3)->values()->all(),
            'attendance' => ['total' => (int) $att->total, 'present' => (int) $att->present, 'late' => (int) $att->late, 'excused' => (int) $att->excused, 'unexcused' => (int) $att->unexcused,
                'rate' => $att->total ? round($att->present / $att->total * 100, 1) : null],
            'lesson_notes' => Schema::hasTable('sm_ll_notes') ? DB::table('sm_ll_notes')->where('student_id', $id)->orderByDesc('note_date')->limit(6)->get(['id', 'note_date', 'kind', 'content']) : [],
            'awards' => Schema::hasTable('sm_rw_awards') ? DB::table('sm_rw_awards')->where('student_id', $id)->orderByDesc('id')->limit(6)->get(['id', 'title', 'kind', 'status', 'created_at']) : [],
            'notes' => DB::table('sm_pt_notes')->where('student_id', $id)->where('school_year_id', $yid)->orderByDesc('id')->limit(50)->get(['id', 'kind', 'content', 'created_by_name', 'created_at']),
            'plans' => DB::table('sm_pt_plans as p')->leftJoin('sm_subjects as s', 's.id', '=', 'p.subject_id')->where('p.student_id', $id)->where('p.school_year_id', $yid)->orderByRaw("FIELD(p.status,'doing','todo','done')")->orderByDesc('p.id')
                ->get(['p.id', 'p.title', 'p.subject_id', 's.name as subject_name', 'p.actions', 'p.owner_name', 'p.due_date', 'p.status', 'p.result_note', 'p.created_at']),
            'goals' => DB::table('sm_pt_goals')->where('student_id', $id)->where('school_year_id', $yid)->get(['semester', 'target_avg', 'note']),
            'can_write' => !$u->is_bgh && $this->svc->isHomeroom($u, $st->class),
        ]);
    }

    /* ===================== Mục tiêu ===================== */

    public function saveGoal(Request $r, int $id): JsonResponse
    {
        $st = $this->svc->studentOrFail($id, $r->user(), (int) $r->input('year_id') ?: null);
        $u = $this->writer($r, $st);
        $v = $r->validate(['semester' => 'required|in:1,2', 'target_avg' => 'required|numeric|min:3|max:10', 'note' => 'nullable|string|max:255']);
        $now = now()->toDateTimeString();
        $key = ['student_id' => $id, 'school_year_id' => $st->year->id, 'semester' => (int) $v['semester']];
        $ex = DB::table('sm_pt_goals')->where($key)->first();
        $data = ['target_avg' => round((float) $v['target_avg'], 1), 'note' => $v['note'] ?? null, 'created_by_name' => $u->name, 'updated_at' => $now];
        $ex ? DB::table('sm_pt_goals')->where('id', $ex->id)->update($data) : DB::table('sm_pt_goals')->insert($key + $data + ['created_at' => $now]);
        $this->svc->log($u, (int) $st->class->id, $id, 'goal', "Đặt mục tiêu ĐTB {$data['target_avg']} HK{$v['semester']} cho {$st->full_name}");
        return response()->json(['message' => 'Đã lưu mục tiêu điểm trung bình.']);
    }

    /* ===================== Ghi chú theo dõi / liên hệ phụ huynh ===================== */

    public function addNote(Request $r, int $id): JsonResponse
    {
        $st = $this->svc->studentOrFail($id, $r->user(), (int) $r->input('year_id') ?: null);
        $u = $this->writer($r, $st);
        $v = $r->validate(['kind' => 'required|in:follow,parent,praise,warn', 'content' => 'required|string|min:3|max:1000'], ['content.required' => 'Nhập nội dung ghi chú.', 'content.min' => 'Nội dung ghi chú quá ngắn.']);
        DB::table('sm_pt_notes')->insert(['school_year_id' => $st->year->id, 'class_id' => $st->class->id, 'student_id' => $id, 'kind' => $v['kind'], 'content' => trim($v['content']),
            'source' => 'manual', 'created_by' => $u->id, 'created_by_name' => $u->name, 'created_at' => now()->toDateTimeString()]);
        $this->svc->log($u, (int) $st->class->id, $id, 'note', 'Ghi chú theo dõi học sinh ' . $st->full_name);
        return response()->json(['message' => 'Đã ghi vào hồ sơ theo dõi.'], 201);
    }

    public function deleteNote(Request $r, int $id): JsonResponse
    {
        $n = DB::table('sm_pt_notes')->find($id);
        abort_unless($n, 404, 'Không tìm thấy ghi chú.');
        $st = $this->svc->studentOrFail((int) $n->student_id, $r->user(), (int) $n->school_year_id);
        $u = $this->writer($r, $st);
        DB::table('sm_pt_notes')->where('id', $id)->delete();
        $this->svc->log($u, (int) $st->class->id, (int) $st->id, 'note_delete', 'Xóa ghi chú theo dõi của ' . $st->full_name);
        return response()->json(['message' => 'Đã xóa ghi chú.']);
    }

    /* ===================== Kế hoạch hỗ trợ ===================== */

    public function plans(Request $r): JsonResponse
    {
        $c = $this->svc->classOrFail((int) $r->query('class_id'), $r->user());
        $q = DB::table('sm_pt_plans as p')->join('sm_students as st', 'st.id', '=', 'p.student_id')->leftJoin('sm_subjects as s', 's.id', '=', 'p.subject_id')
            ->where('p.class_id', $c->id)->where('p.school_year_id', $c->school_year_id);
        if (in_array($r->query('status'), ['todo', 'doing', 'done'], true)) {
            $q->where('p.status', $r->query('status'));
        }
        $rows = $q->orderByRaw("FIELD(p.status,'doing','todo','done')")->orderBy('p.due_date')->limit(300)
            ->get(['p.id', 'p.student_id', 'st.full_name', 'st.code', 'p.title', 'p.subject_id', 's.name as subject_name', 'p.actions', 'p.owner_name', 'p.due_date', 'p.status', 'p.result_note']);
        $count = DB::table('sm_pt_plans')->where('class_id', $c->id)->where('school_year_id', $c->school_year_id)->selectRaw("COALESCE(SUM(status='todo'),0) AS todo, COALESCE(SUM(status='doing'),0) AS doing, COALESCE(SUM(status='done'),0) AS done")->first();
        return response()->json(['data' => $rows, 'counts' => ['todo' => (int) $count->todo, 'doing' => (int) $count->doing, 'done' => (int) $count->done]]);
    }

    public function addPlan(Request $r, int $id): JsonResponse
    {
        $st = $this->svc->studentOrFail($id, $r->user(), (int) $r->input('year_id') ?: null);
        $u = $this->writer($r, $st);
        $v = $r->validate(['title' => 'required|string|min:3|max:160', 'subject_id' => 'nullable|integer|exists:sm_subjects,id', 'actions' => 'nullable|string|max:1500',
            'owner_name' => 'nullable|string|max:120', 'due_date' => 'nullable|date_format:Y-m-d']);
        $title = trim($v['title']);
        abort_if(DB::table('sm_pt_plans')->where('student_id', $id)->where('school_year_id', $st->year->id)->where('title', $title)->exists(), 409, 'Học sinh này đã có kế hoạch cùng tên.');
        $now = now()->toDateTimeString();
        DB::table('sm_pt_plans')->insert(['school_year_id' => $st->year->id, 'class_id' => $st->class->id, 'student_id' => $id, 'subject_id' => $v['subject_id'] ?? null, 'title' => $title,
            'actions' => $v['actions'] ?? null, 'owner_name' => $v['owner_name'] ?? $u->name, 'due_date' => $v['due_date'] ?? null, 'status' => 'todo', 'source' => 'manual',
            'created_by' => $u->id, 'created_by_name' => $u->name, 'created_at' => $now, 'updated_at' => $now]);
        $this->svc->log($u, (int) $st->class->id, $id, 'plan', "Lập kế hoạch hỗ trợ: $title");
        return response()->json(['message' => 'Đã lập kế hoạch hỗ trợ học sinh.'], 201);
    }

    public function updatePlan(Request $r, int $id): JsonResponse
    {
        $p = DB::table('sm_pt_plans')->find($id);
        abort_unless($p, 404, 'Không tìm thấy kế hoạch.');
        $st = $this->svc->studentOrFail((int) $p->student_id, $r->user(), (int) $p->school_year_id);
        $u = $this->writer($r, $st);
        $v = $r->validate(['status' => 'nullable|in:todo,doing,done', 'result_note' => 'nullable|string|max:500', 'actions' => 'nullable|string|max:1500', 'due_date' => 'nullable|date_format:Y-m-d', 'owner_name' => 'nullable|string|max:120']);
        $upd = array_intersect_key($v, array_flip(['status', 'result_note', 'actions', 'due_date', 'owner_name']));
        abort_unless($upd, 422, 'Không có nội dung nào để cập nhật.');
        DB::table('sm_pt_plans')->where('id', $id)->update($upd + ['updated_at' => now()->toDateTimeString()]);
        $this->svc->log($u, (int) $st->class->id, (int) $st->id, 'plan', 'Cập nhật kế hoạch "' . $p->title . '"' . (isset($v['status']) ? ' → ' . ['todo' => 'Chưa làm', 'doing' => 'Đang làm', 'done' => 'Hoàn thành'][$v['status']] : ''));
        return response()->json(['message' => 'Đã cập nhật kế hoạch.']);
    }

    public function deletePlan(Request $r, int $id): JsonResponse
    {
        $p = DB::table('sm_pt_plans')->find($id);
        abort_unless($p, 404, 'Không tìm thấy kế hoạch.');
        $st = $this->svc->studentOrFail((int) $p->student_id, $r->user(), (int) $p->school_year_id);
        $u = $this->writer($r, $st);
        DB::table('sm_pt_plans')->where('id', $id)->delete();
        $this->svc->log($u, (int) $st->class->id, (int) $st->id, 'plan_delete', 'Xóa kế hoạch "' . $p->title . '"');
        return response()->json(['message' => 'Đã xóa kế hoạch.']);
    }

    /* ===================== Liên kết: đề xuất khen thưởng gửi Ban Giám hiệu ===================== */

    public function proposeAward(Request $r, int $id): JsonResponse
    {
        abort_unless(Schema::hasTable('sm_rw_awards'), 422, 'Chưa cài phân hệ Khen thưởng.');
        $st = $this->svc->studentOrFail($id, $r->user(), (int) $r->input('year_id') ?: null);
        $u = $this->writer($r, $st);
        $v = $r->validate(['title' => 'required|string|min:3|max:150', 'reason' => 'required|string|min:5|max:1000', 'period_label' => 'nullable|string|max:60']);
        $now = now()->toDateTimeString();
        DB::table('sm_rw_awards')->insert(['school_year_id' => $st->year->id, 'target_type' => 'student', 'class_id' => $st->class->id, 'student_id' => $id, 'kind' => 'khen_thuong',
            'title' => $v['title'], 'reason' => $v['reason'], 'level' => 'Lớp', 'period_label' => $v['period_label'] ?? null, 'status' => 'pending',
            'proposed_by' => $u->id, 'proposed_by_name' => $u->name . ' (GVCN – Theo dõi học lực)', 'created_at' => $now, 'updated_at' => $now]);
        $this->svc->log($u, (int) $st->class->id, $id, 'award', 'Đề xuất khen thưởng cho ' . $st->full_name);
        return response()->json(['message' => 'Đã gửi đề xuất khen thưởng tới Ban Giám hiệu (xem trong mục Phê duyệt).'], 201);
    }
}
