<?php

namespace Modules\HrContact\Controllers;

use Carbon\Carbon;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\Rule;
use Modules\HrContact\Services\ContactService;
use Modules\HrSeating\Controllers\HrBaseController;

/** Lịch hẹn gặp / gọi phụ huynh. Hẹn xong → tự ghi vào sổ liên lạc. */
class AppointmentController extends HrBaseController
{
    public function __construct(private ContactService $s) {}

    private const MODE = ['offline' => 'Gặp trực tiếp', 'phone' => 'Gọi điện', 'online' => 'Họp trực tuyến'];

    private function mine(array $c, int $id): object
    {
        $a = DB::table('sm_hr_appointments')->where('id', $id)->where('class_id', $c['class_id'])->first(); abort_if(! $a, 404, 'Không tìm thấy lịch hẹn.'); return $a;
    }

    public function index(Request $r)
    {
        $c = $this->ctx($r); $names = DB::table('sm_students')->pluck('full_name', 'id');
        $q = DB::table('sm_hr_appointments')->where('class_id', $c['class_id']);
        $tab = $r->query('tab', 'upcoming');
        if ($tab === 'upcoming') $q->where('status', 'scheduled')->where('scheduled_at', '>=', now()->startOfDay())->orderBy('scheduled_at');
        elseif ($tab === 'overdue') $q->where('status', 'scheduled')->where('scheduled_at', '<', now()->startOfDay())->orderByDesc('scheduled_at');
        else $q->whereIn('status', ['done', 'cancelled', 'no_show'])->orderByDesc('scheduled_at');
        if ($v = $r->query('student_id')) $q->where('student_id', $v);
        $items = $q->limit(150)->get()->map(fn ($x) => (array) $x + ['student' => $names[$x->student_id] ?? '?']);
        $cnt = DB::table('sm_hr_appointments')->where('class_id', $c['class_id'])->selectRaw("SUM(status='scheduled' AND scheduled_at >= CURDATE()) up, SUM(status='scheduled' AND scheduled_at < CURDATE()) late, SUM(status='done') done, SUM(status='no_show') ns, SUM(status='cancelled') cx")->first();
        return $this->success(['items' => $items, 'counts' => $cnt, 'modes' => self::MODE]);
    }

    public function store(Request $r)
    {
        $c = $this->ctx($r);
        $v = $r->validate(['student_id' => 'required|integer', 'parent_kind' => ['required', Rule::in(['father', 'mother', 'guardian', 'both'])], 'mode' => ['required', Rule::in(array_keys(self::MODE))],
            'scheduled_at' => 'required|date|after:now', 'duration_min' => 'nullable|integer|min:5|max:240', 'place' => 'nullable|string|max:120', 'topic' => 'required|string|min:3|max:120', 'note' => 'nullable|string|max:500', 'notify' => 'sometimes|boolean']);
        abort_unless(DB::table('sm_enrollments')->where('class_id', $c['class_id'])->where('student_id', $v['student_id'])->exists(), 422, 'Học sinh không thuộc lớp này.');
        $notify = (bool) ($v['notify'] ?? true); unset($v['notify']);
        $id = DB::table('sm_hr_appointments')->insertGetId($v + ['school_year_id' => $c['year_id'], 'class_id' => $c['class_id'], 'teacher_id' => $c['teacher_id'] ?: null, 'duration_min' => $v['duration_min'] ?? 30, 'status' => 'scheduled',
            'created_by_name' => $c['staff']['name'], 'created_at' => now()]);
        $sent = null;
        if ($notify) {
            $when = Carbon::parse($v['scheduled_at'])->format('H:i \n\g\à\y d/m/Y');
            $sent = $this->s->notify((int) $v['student_id'], 'Lịch hẹn với giáo viên chủ nhiệm', "GVCN {$c['staff']['name']} mời quý phụ huynh trao đổi về: {$v['topic']}. Thời gian: $when" . (! empty($v['place']) ? ". Địa điểm: {$v['place']}" : '') . '.', 'homeroom_appointment');
            DB::table('sm_hr_appointments')->where('id', $id)->update(['notified' => $sent ? 1 : 0]);
        }
        return $this->success(DB::table('sm_hr_appointments')->find($id), $notify && ! $sent ? 'Đã tạo lịch hẹn (học sinh chưa có tài khoản nên chưa gửi thông báo)' : 'Đã tạo lịch hẹn', 201);
    }

    public function update(Request $r, int $id)
    {
        $c = $this->ctx($r); $a = $this->mine($c, $id); abort_if($a->status !== 'scheduled', 422, 'Chỉ sửa được lịch đang chờ.');
        $v = $r->validate(['parent_kind' => ['required', Rule::in(['father', 'mother', 'guardian', 'both'])], 'mode' => ['required', Rule::in(array_keys(self::MODE))], 'scheduled_at' => 'required|date', 'duration_min' => 'nullable|integer|min:5|max:240',
            'place' => 'nullable|string|max:120', 'topic' => 'required|string|min:3|max:120', 'note' => 'nullable|string|max:500']);
        DB::table('sm_hr_appointments')->where('id', $id)->update($v + ['updated_at' => now()]);
        return $this->success(DB::table('sm_hr_appointments')->find($id), 'Đã cập nhật lịch hẹn');
    }

    /** Hoàn thành / hủy / vắng mặt. Hoàn thành → tự tạo bản ghi trong sổ liên lạc. */
    public function status(Request $r, int $id)
    {
        $c = $this->ctx($r); $a = $this->mine($c, $id);
        $v = $r->validate(['status' => ['required', Rule::in(['done', 'cancelled', 'no_show'])], 'result_note' => 'nullable|string|max:600', 'follow_up_date' => 'nullable|date|after_or_equal:today']);
        abort_if($v['status'] === 'done' && mb_strlen(trim((string) ($v['result_note'] ?? ''))) < 5, 422, 'Hãy ghi kết quả buổi trao đổi (ít nhất 5 ký tự).');
        DB::transaction(function () use ($id, $a, $v, $c) {
            DB::table('sm_hr_appointments')->where('id', $id)->update(['status' => $v['status'], 'result_note' => $v['result_note'] ?? null, 'done_at' => now(), 'updated_at' => now()]);
            if ($v['status'] === 'done') {
                DB::table('sm_hr_contact_logs')->insert(['school_year_id' => $c['year_id'], 'class_id' => $c['class_id'], 'student_id' => $a->student_id, 'teacher_id' => $c['teacher_id'] ?: null, 'contact_with' => $a->parent_kind === 'both' ? 'father' : $a->parent_kind,
                    'channel' => $a->mode === 'phone' ? 'call' : 'meeting', 'topic' => mb_substr($a->topic, 0, 80), 'content' => $v['result_note'], 'outcome' => 'success', 'follow_up_date' => $v['follow_up_date'] ?? null, 'follow_up_done' => 0,
                    'duration_min' => $a->duration_min, 'source' => 'appointment', 'created_at' => now(), 'updated_at' => now()]);
            }
        });
        return $this->success(DB::table('sm_hr_appointments')->find($id), $v['status'] === 'done' ? 'Đã hoàn thành và ghi vào sổ liên lạc' : 'Đã cập nhật trạng thái');
    }

    public function destroy(Request $r, int $id)
    {
        $c = $this->ctx($r); $this->mine($c, $id); DB::table('sm_hr_appointments')->where('id', $id)->delete();
        return $this->success(['deleted' => true], 'Đã xóa lịch hẹn');
    }
}
