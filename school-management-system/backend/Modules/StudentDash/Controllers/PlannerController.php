<?php

namespace Modules\StudentDash\Controllers;

use App\Http\Controllers\Controller;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;
use Modules\StudentDash\Support\StudentCtx;

/** Mục tiêu học tập, kế hoạch cá nhân (việc cần làm) và nhật ký tự học. Mỗi học sinh chỉ thấy và sửa dữ liệu của chính mình. */
class PlannerController extends Controller
{
    use StudentCtx;

    private function need(): void
    {
        abort_unless(Schema::hasTable('sm_st_goals') && Schema::hasTable('sm_st_todos') && Schema::hasTable('sm_st_study'), 503,
            'Chưa tạo bảng cho Trang chủ học sinh. Hãy chạy "php artisan migrate" hoặc file Modules/StudentDash/Database/schema.sql.');
    }

    /** Môn học của lớp em (để chọn khi đặt mục tiêu / ghi tự học). */
    public function subjects(Request $r)
    {
        $c = $this->me($r);
        return response()->json(['data' => DB::table('sm_class_subjects as cs')->join('sm_subjects as s', 's.id', '=', 'cs.subject_id')->where('cs.class_id', $c['cid'])->orderBy('s.sort_order')->get(['s.id', 's.name'])]);
    }

    private function mySubject(array $c, $id): void
    {
        if ($id) {
            abort_unless(DB::table('sm_class_subjects')->where('class_id', $c['cid'])->where('subject_id', (int) $id)->exists(), 422, 'Môn học không thuộc lớp của em.');
        }
    }

    // ------------------------------------------------------------ MỤC TIÊU
    public function saveGoal(Request $r)
    {
        $this->need();
        $c = $this->me($r);
        $d = $r->validate(['subject_id' => 'nullable|integer|min:0', 'semester' => 'required|integer|in:0,1,2', 'target' => 'required|numeric|min:1|max:10', 'note' => 'nullable|string|max:200'],
            ['target.required' => 'Hãy nhập điểm mục tiêu.', 'target.min' => 'Mục tiêu phải từ 1,0 đến 10.', 'target.max' => 'Mục tiêu phải từ 1,0 đến 10.']);
        $sub = (int) ($d['subject_id'] ?? 0);
        $this->mySubject($c, $sub);
        $now = now();
        $key = ['student_id' => $c['sid'], 'school_year_id' => $c['sy'], 'subject_id' => $sub, 'semester' => (int) $d['semester']];
        $exists = DB::table('sm_st_goals')->where($key)->first();
        $vals = ['target' => round((float) $d['target'], 1), 'note' => $d['note'] ?? null, 'updated_at' => $now];
        if ($exists) DB::table('sm_st_goals')->where('id', $exists->id)->update($vals);
        else DB::table('sm_st_goals')->insert($key + $vals + ['created_at' => $now]);
        return response()->json(['message' => $exists ? 'Đã cập nhật mục tiêu.' : 'Đã đặt mục tiêu.'], $exists ? 200 : 201);
    }

    public function deleteGoal(Request $r, int $id)
    {
        $this->need();
        $c = $this->me($r);
        abort_unless(DB::table('sm_st_goals')->where('id', $id)->where('student_id', $c['sid'])->delete(), 404, 'Không tìm thấy mục tiêu.');
        return response()->json(['message' => 'Đã xóa mục tiêu.']);
    }

    // ------------------------------------------------------------ KẾ HOẠCH
    public function todos(Request $r)
    {
        $this->need();
        $c = $this->me($r);
        $q = DB::table('sm_st_todos as t')->leftJoin('sm_subjects as s', 's.id', '=', 't.subject_id')->where('t.student_id', $c['sid']);
        $st = $r->query('status', 'open');
        if (in_array($st, ['open', 'done'], true)) $q->where('t.status', $st);
        $rows = $q->orderByRaw("t.status = 'done'")->orderByRaw('t.due_date IS NULL')->orderBy('t.due_date')->limit(100)->get(['t.id', 't.title', 't.note', 't.subject_id', 't.homework_id', 't.priority', 't.due_date', 't.status', 't.done_at', 's.name as subject']);
        $cnt = DB::table('sm_st_todos')->where('student_id', $c['sid'])->selectRaw("COALESCE(SUM(status='open'),0) AS open_n, COALESCE(SUM(status='done'),0) AS done_n, COALESCE(SUM(status='open' AND due_date < ?),0) AS overdue_n", [date('Y-m-d')])->first();
        return response()->json(['counts' => ['open' => (int) $cnt->open_n, 'done' => (int) $cnt->done_n, 'overdue' => (int) $cnt->overdue_n], 'data' => $rows]);
    }

    private function todoRules(): array
    {
        return ['title' => 'required|string|min:3|max:160', 'note' => 'nullable|string|max:500', 'subject_id' => 'nullable|integer', 'homework_id' => 'nullable|integer',
            'priority' => 'required|in:low,normal,high', 'due_date' => 'nullable|date'];
    }

    public function storeTodo(Request $r)
    {
        $this->need();
        $c = $this->me($r);
        $d = $r->validate($this->todoRules(), ['title.required' => 'Hãy nhập việc cần làm.', 'title.min' => 'Nội dung cần ít nhất 3 ký tự.']);
        $this->mySubject($c, $d['subject_id'] ?? null);
        $now = now();
        $id = DB::table('sm_st_todos')->insertGetId(['student_id' => $c['sid'], 'title' => trim($d['title']), 'note' => $d['note'] ?? null, 'subject_id' => $d['subject_id'] ?? null, 'homework_id' => $d['homework_id'] ?? null,
            'priority' => $d['priority'], 'due_date' => $d['due_date'] ?? null, 'status' => 'open', 'created_at' => $now, 'updated_at' => $now]);
        return response()->json(['message' => 'Đã thêm vào kế hoạch.', 'id' => $id], 201);
    }

    private function myTodo(array $c, int $id)
    {
        $t = DB::table('sm_st_todos')->where('id', $id)->where('student_id', $c['sid'])->first();
        abort_unless($t, 404, 'Không tìm thấy việc trong kế hoạch của em.');
        return $t;
    }

    public function updateTodo(Request $r, int $id)
    {
        $this->need();
        $c = $this->me($r);
        $this->myTodo($c, $id);
        $d = $r->validate($this->todoRules());
        $this->mySubject($c, $d['subject_id'] ?? null);
        DB::table('sm_st_todos')->where('id', $id)->update(['title' => trim($d['title']), 'note' => $d['note'] ?? null, 'subject_id' => $d['subject_id'] ?? null, 'priority' => $d['priority'], 'due_date' => $d['due_date'] ?? null, 'updated_at' => now()]);
        return response()->json(['message' => 'Đã cập nhật.']);
    }

    public function doneTodo(Request $r, int $id)
    {
        $this->need();
        $c = $this->me($r);
        abort_unless($this->myTodo($c, $id)->status === 'open', 422, 'Việc này đã hoàn thành.');
        DB::table('sm_st_todos')->where('id', $id)->update(['status' => 'done', 'done_at' => now(), 'updated_at' => now()]);
        return response()->json(['message' => 'Đã hoàn thành. Giỏi lắm!']);
    }

    public function reopenTodo(Request $r, int $id)
    {
        $this->need();
        $c = $this->me($r);
        abort_unless($this->myTodo($c, $id)->status === 'done', 422, 'Việc này chưa hoàn thành.');
        DB::table('sm_st_todos')->where('id', $id)->update(['status' => 'open', 'done_at' => null, 'updated_at' => now()]);
        return response()->json(['message' => 'Đã mở lại.']);
    }

    public function deleteTodo(Request $r, int $id)
    {
        $this->need();
        $c = $this->me($r);
        $this->myTodo($c, $id);
        DB::table('sm_st_todos')->where('id', $id)->delete();
        return response()->json(['message' => 'Đã xóa.']);
    }

    // ------------------------------------------------------------ TỰ HỌC
    public function addStudy(Request $r)
    {
        $this->need();
        $c = $this->me($r);
        $d = $r->validate(['subject_id' => 'nullable|integer', 'minutes' => 'required|integer|min:5|max:600', 'studied_on' => 'required|date|before_or_equal:today|after_or_equal:' . date('Y-m-d', strtotime('-30 days')), 'note' => 'nullable|string|max:200'],
            ['minutes.min' => 'Thời gian tự học tối thiểu 5 phút.', 'minutes.max' => 'Thời gian tự học tối đa 600 phút mỗi lần ghi.', 'studied_on.before_or_equal' => 'Không ghi cho ngày chưa đến.', 'studied_on.after_or_equal' => 'Chỉ ghi được trong 30 ngày gần nhất.']);
        $this->mySubject($c, $d['subject_id'] ?? null);
        $today = DB::table('sm_st_study')->where('student_id', $c['sid'])->where('studied_on', $d['studied_on'])->sum('minutes');
        abort_if($today + (int) $d['minutes'] > 960, 422, 'Một ngày tối đa 16 giờ tự học, em hãy kiểm tra lại số phút nhé.');
        $id = DB::table('sm_st_study')->insertGetId(['student_id' => $c['sid'], 'subject_id' => $d['subject_id'] ?? null, 'minutes' => (int) $d['minutes'], 'studied_on' => $d['studied_on'], 'note' => $d['note'] ?? null, 'created_at' => now()]);
        return response()->json(['message' => 'Đã ghi nhận ' . (int) $d['minutes'] . ' phút tự học.', 'id' => $id], 201);
    }

    public function deleteStudy(Request $r, int $id)
    {
        $this->need();
        $c = $this->me($r);
        abort_unless(DB::table('sm_st_study')->where('id', $id)->where('student_id', $c['sid'])->delete(), 404, 'Không tìm thấy bản ghi.');
        return response()->json(['message' => 'Đã xóa bản ghi.']);
    }
}
