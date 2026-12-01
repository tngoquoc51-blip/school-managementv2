<?php

namespace Modules\HrContact\Controllers;

use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\Rule;
use Modules\HrContact\Services\ContactService as S;
use Modules\HrSeating\Controllers\HrBaseController;

/** Sổ liên lạc với phụ huynh: ghi, sửa, xóa, hẹn liên hệ lại. */
class LogController extends HrBaseController
{
    private function rules(): array
    {
        return ['student_id' => 'required|integer', 'contact_with' => ['required', Rule::in(array_keys(S::WITH))], 'channel' => ['required', Rule::in(array_keys(S::CHANNELS))],
            'topic' => 'required|string|max:80', 'content' => 'required|string|min:5|max:2000', 'outcome' => ['nullable', Rule::in(array_keys(S::OUTCOMES))],
            'follow_up_date' => 'nullable|date|after_or_equal:today', 'parent_name' => 'nullable|string|max:80', 'duration_min' => 'nullable|integer|min:0|max:600'];
    }

    private function inClass(array $c, int $studentId): void
    {
        abort_unless(DB::table('sm_enrollments')->where('class_id', $c['class_id'])->where('student_id', $studentId)->exists(), 422, 'Học sinh không thuộc lớp này.');
    }

    private function mine(array $c, int $id): object
    {
        $l = DB::table('sm_hr_contact_logs')->where('id', $id)->where('class_id', $c['class_id'])->first(); abort_if(! $l, 404, 'Không tìm thấy bản ghi liên hệ.'); return $l;
    }

    public function index(Request $r)
    {
        $c = $this->ctx($r); $names = DB::table('sm_students')->pluck('full_name', 'id');
        $q = DB::table('sm_hr_contact_logs as l')->join('sm_students as s', 's.id', '=', 'l.student_id')->where('l.class_id', $c['class_id']);
        foreach (['student_id', 'channel', 'outcome', 'contact_with'] as $k) if ($v = $r->query($k)) $q->where("l.$k", $v);
        if ($v = $r->query('from')) $q->whereDate('l.created_at', '>=', $v); if ($v = $r->query('to')) $q->whereDate('l.created_at', '<=', $v);
        if ($v = $r->query('follow')) { if ($v === 'open') $q->where('l.follow_up_done', 0)->whereNotNull('l.follow_up_date'); if ($v === 'overdue') $q->where('l.follow_up_done', 0)->whereNotNull('l.follow_up_date')->where('l.follow_up_date', '<', now()->toDateString()); if ($v === 'done') $q->where('l.follow_up_done', 1); }
        if ($v = trim((string) $r->query('q'))) $q->where(fn ($w) => $w->where('s.full_name', 'like', "%$v%")->orWhere('l.content', 'like', "%$v%")->orWhere('l.topic', 'like', "%$v%"));
        $per = 20; $total = (clone $q)->count(); $page = max(1, (int) $r->query('page', 1));
        $items = $q->orderByDesc('l.created_at')->orderByDesc('l.id')->forPage($page, $per)->get(['l.*', 's.full_name as student', 's.code as student_code']);
        return $this->success(['items' => $items, 'total' => $total, 'page' => $page, 'pages' => (int) ceil($total / $per)]);
    }

    public function store(Request $r)
    {
        $c = $this->ctx($r); $v = $r->validate($this->rules()); $this->inClass($c, (int) $v['student_id']);
        $id = DB::table('sm_hr_contact_logs')->insertGetId($v + ['school_year_id' => $c['year_id'], 'class_id' => $c['class_id'], 'teacher_id' => $c['teacher_id'] ?: null, 'follow_up_done' => 0, 'source' => 'manual', 'created_at' => now(), 'updated_at' => now()]);
        return $this->success(DB::table('sm_hr_contact_logs')->find($id), 'Đã ghi vào sổ liên lạc', 201);
    }

    public function update(Request $r, int $id)
    {
        $c = $this->ctx($r); $l = $this->mine($c, $id); $v = $r->validate(array_merge($this->rules(), ['follow_up_date' => 'nullable|date']));
        unset($v['student_id']); DB::table('sm_hr_contact_logs')->where('id', $id)->update($v + ['updated_at' => now()]);
        return $this->success(DB::table('sm_hr_contact_logs')->find($id), 'Đã cập nhật');
    }

    public function destroy(Request $r, int $id)
    {
        $c = $this->ctx($r); $this->mine($c, $id); DB::table('sm_hr_contact_logs')->where('id', $id)->delete();
        return $this->success(['deleted' => true], 'Đã xóa bản ghi');
    }

    /** Đánh dấu đã liên hệ lại xong (có thể tạo luôn bản ghi mới). */
    public function followDone(Request $r, int $id)
    {
        $c = $this->ctx($r); $this->mine($c, $id);
        DB::table('sm_hr_contact_logs')->where('id', $id)->update(['follow_up_done' => 1, 'follow_up_done_at' => now(), 'updated_at' => now()]);
        return $this->success(['id' => $id], 'Đã hoàn tất liên hệ lại');
    }
}
