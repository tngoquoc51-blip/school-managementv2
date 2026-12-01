<?php

namespace Modules\ParentPortal\Services;

use Carbon\Carbon;
use Illuminate\Support\Facades\Crypt;
use Illuminate\Support\Facades\DB;
use Modules\ParentPortal\Support\Ctx;
use Modules\ParentPortal\Support\PortalException;

/** Chuyên cần, thời khóa biểu, xin nghỉ phép, nhắn GVCN, hồ sơ con. */
class LifeService
{
    public const STATUS_LABEL = [
        'present' => 'Có mặt', 'late' => 'Đi muộn', 'absent_excused' => 'Nghỉ có phép', 'absent_unexcused' => 'Nghỉ không phép',
    ];

    public function __construct(private AcademicService $academic) {}

    // ------------------------------------------------------------ Chuyên cần
    public function attendance(int $sid, ?string $month = null): array
    {
        $month = $month && preg_match('/^\d{4}-\d{2}$/', $month) ? $month : now()->format('Y-m');
        $start = Carbon::createFromFormat('Y-m-d', $month . '-01')->startOfDay();
        $end = (clone $start)->endOfMonth();

        $rows = DB::table('pp_attendance')->where('student_id', $sid)
            ->whereBetween('att_date', [$start->toDateString(), $end->toDateString()])
            ->get(['att_date', 'status', 'note'])->keyBy('att_date');

        $days = [];
        $stat = ['present' => 0, 'late' => 0, 'absent_excused' => 0, 'absent_unexcused' => 0];
        for ($d = clone $start; $d->lte($end); $d->addDay()) {
            $key = $d->toDateString();
            $rec = $rows[$key] ?? null;
            if ($rec) $stat[$rec->status] = ($stat[$rec->status] ?? 0) + 1;
            $days[] = [
                'date' => $key, 'day' => (int) $d->format('j'), 'dow' => (int) $d->format('N'),
                'status' => $rec->status ?? null, 'note' => $rec->note ?? null,
                'is_sunday' => $d->format('N') === '7', 'is_future' => $d->gt(now()),
            ];
        }
        $recorded = array_sum($stat);
        $att = $stat['present'] + $stat['late'];

        // Cả năm học (từ đầu năm học hiện tại)
        $since = DB::table('pp_attendance')->where('student_id', $sid)
            ->selectRaw('status, COUNT(*) n')->groupBy('status')->pluck('n', 'status')->all();

        // Chuỗi ngày đi học liên tiếp gần nhất
        $streak = 0;
        foreach (DB::table('pp_attendance')->where('student_id', $sid)->orderByDesc('att_date')->limit(60)->pluck('status') as $st) {
            if (in_array($st, ['present', 'late'], true)) $streak++; else break;
        }

        $recent = DB::table('pp_attendance')->where('student_id', $sid)->whereIn('status', ['late', 'absent_excused', 'absent_unexcused'])
            ->orderByDesc('att_date')->limit(10)->get(['att_date', 'status', 'note'])->map(fn ($r) => [
                'date' => $r->att_date, 'status' => $r->status, 'label' => self::STATUS_LABEL[$r->status] ?? $r->status, 'note' => $r->note,
            ])->all();

        return [
            'month' => $month,
            'days' => $days,
            'stats' => $stat + ['recorded' => $recorded, 'rate' => $recorded ? round($att * 100 / $recorded, 1) : null],
            'overall' => [
                'present' => (int) ($since['present'] ?? 0), 'late' => (int) ($since['late'] ?? 0),
                'absent_excused' => (int) ($since['absent_excused'] ?? 0), 'absent_unexcused' => (int) ($since['absent_unexcused'] ?? 0),
            ],
            'streak' => $streak,
            'recent' => $recent,
            'labels' => self::STATUS_LABEL,
        ];
    }

    /** 6 buổi học gần nhất (cho thẻ tổng quan). */
    public function lastDays(int $sid, int $n = 6): array
    {
        return DB::table('pp_attendance')->where('student_id', $sid)->orderByDesc('att_date')->limit($n)->get(['att_date', 'status'])
            ->reverse()->values()->map(fn ($r) => ['date' => $r->att_date, 'status' => $r->status, 'label' => self::STATUS_LABEL[$r->status] ?? $r->status])->all();
    }

    // ----------------------------------------------------- Thời khóa biểu
    public function timetable(int $sid): array
    {
        $en = $this->academic->current($sid);
        if (!$en) return ['class_name' => null, 'periods' => [], 'rows' => [], 'today' => []];

        $periods = DB::table('sm_periods')->orderBy('id')->get(['id', 'start_time', 'end_time'])
            ->map(fn ($p) => ['period' => (int) $p->id, 'start' => substr($p->start_time, 0, 5), 'end' => substr($p->end_time, 0, 5)])->all();

        $rows = DB::table('sm_timetable as tt')
            ->join('sm_class_subjects as cs', 'cs.id', '=', 'tt.class_subject_id')
            ->join('sm_subjects as s', 's.id', '=', 'cs.subject_id')
            ->leftJoin('sm_teachers as t', 't.id', '=', 'cs.teacher_id')
            ->where('tt.class_id', $en['class_id'])
            ->orderBy('tt.weekday')->orderBy('tt.period')
            ->get(['tt.weekday', 'tt.period', 's.name as subject', 's.code', 't.full_name as teacher'])
            ->map(fn ($r) => ['weekday' => (int) $r->weekday, 'period' => (int) $r->period, 'subject' => $r->subject, 'code' => $r->code, 'teacher' => $r->teacher])->all();

        $dow = (int) now()->format('N');
        $todayNo = $dow <= 6 ? $dow + 1 : null; // TKB: 2 = Thứ hai … 7 = Thứ bảy
        $today = array_values(array_filter($rows, fn ($r) => $r['weekday'] === $todayNo));

        return ['class_name' => $en['class_name'], 'periods' => $periods, 'rows' => $rows, 'today' => $today, 'today_weekday' => $todayNo];
    }

    // --------------------------------------------------------- Nghỉ phép
    public function leaves(int $sid): array
    {
        $items = DB::table('pp_leaves')->where('student_id', $sid)->orderByDesc('created_at')->limit(50)->get()->map(function ($r) {
            $days = (int) Carbon::parse($r->from_date)->diffInDays(Carbon::parse($r->to_date)) + 1;
            return [
                'id' => (int) $r->id, 'from_date' => $r->from_date, 'to_date' => $r->to_date, 'days' => $days,
                'type' => $r->leave_type, 'reason' => $r->reason, 'status' => $r->status,
                'reviewed_by' => $r->reviewed_by, 'reviewed_at' => $r->reviewed_at, 'review_note' => $r->review_note,
                'created_at' => $r->created_at, 'can_cancel' => $r->status === 'pending',
            ];
        })->all();
        return [
            'items' => $items,
            'counts' => [
                'pending' => count(array_filter($items, fn ($i) => $i['status'] === 'pending')),
                'approved' => count(array_filter($items, fn ($i) => $i['status'] === 'approved')),
                'rejected' => count(array_filter($items, fn ($i) => $i['status'] === 'rejected')),
            ],
        ];
    }

    public function createLeave(int $sid, array $in, string $by): array
    {
        $from = Carbon::parse($in['from_date'])->startOfDay();
        $to = Carbon::parse($in['to_date'])->startOfDay();
        if ($to->lt($from)) throw new PortalException('Ngày kết thúc phải sau hoặc bằng ngày bắt đầu.', 422, ['to_date' => 'Ngày kết thúc không hợp lệ']);
        if ($from->lt(now()->startOfDay()->subDay())) throw new PortalException('Không thể xin nghỉ cho ngày đã qua quá 1 ngày.', 422, ['from_date' => 'Ngày bắt đầu đã qua']);
        if ((int) $from->diffInDays($to) + 1 > 14) throw new PortalException('Mỗi đơn xin nghỉ tối đa 14 ngày. Nghỉ dài hơn vui lòng liên hệ GVCN.', 422, ['to_date' => 'Tối đa 14 ngày']);
        $reason = trim((string) $in['reason']);
        if (mb_strlen($reason) < 10) throw new PortalException('Lý do cần ghi rõ (ít nhất 10 ký tự).', 422, ['reason' => 'Quá ngắn']);

        $overlap = DB::table('pp_leaves')->where('student_id', $sid)->whereIn('status', ['pending', 'approved'])
            ->where('from_date', '<=', $to->toDateString())->where('to_date', '>=', $from->toDateString())->exists();
        if ($overlap) throw new PortalException('Đã có đơn xin nghỉ trùng thời gian này.', 422);

        $id = DB::table('pp_leaves')->insertGetId([
            'student_id' => $sid, 'from_date' => $from->toDateString(), 'to_date' => $to->toDateString(),
            'leave_type' => in_array($in['leave_type'] ?? '', ['sick', 'family', 'other'], true) ? $in['leave_type'] : 'other',
            'reason' => mb_substr($reason, 0, 500), 'status' => 'pending', 'created_by' => $by, 'created_at' => now(),
        ]);
        return ['id' => $id];
    }

    public function cancelLeave(int $sid, int $id): void
    {
        $n = DB::table('pp_leaves')->where('id', $id)->where('student_id', $sid)->where('status', 'pending')
            ->update(['status' => 'cancelled', 'reviewed_at' => now()]);
        if (!$n) throw new PortalException('Chỉ hủy được đơn đang chờ duyệt.', 422);
    }

    // ------------------------------------------------------ Nhắn GVCN
    public function homeroom(int $sid): ?array
    {
        $en = $this->academic->current($sid);
        if (!$en || !$en['homeroom_teacher_id']) return null;
        $t = DB::table('sm_teachers as t')->leftJoin('sm_subjects as s', 's.id', '=', 't.main_subject_id')
            ->where('t.id', $en['homeroom_teacher_id'])->first(['t.id', 't.code', 't.full_name', 't.gender', 's.name as subject']);
        return $t ? ['id' => (int) $t->id, 'code' => $t->code, 'name' => $t->full_name, 'gender' => $t->gender, 'subject' => $t->subject] : null;
    }

    public function messages(int $sid): array
    {
        $teacher = $this->homeroom($sid);
        DB::table('pp_messages')->where('student_id', $sid)->where('sender', 'teacher')->whereNull('read_at')->update(['read_at' => now()]);
        $items = DB::table('pp_messages')->where('student_id', $sid)->orderBy('created_at')->orderBy('id')->limit(200)->get()
            ->map(fn ($m) => ['id' => (int) $m->id, 'sender' => $m->sender, 'body' => preg_replace('/^\[Demo\]\s*/', '', $m->body), 'created_at' => $m->created_at, 'read' => $m->read_at !== null])->all();
        return ['teacher' => $teacher, 'items' => $items];
    }

    public function sendMessage(int $sid, string $body): array
    {
        $teacher = $this->homeroom($sid);
        if (!$teacher) throw new PortalException('Lớp của em chưa có giáo viên chủ nhiệm.', 422);
        $body = trim($body);
        if ($body === '' || mb_strlen($body) > 2000) throw new PortalException('Nội dung tin nhắn phải từ 1 đến 2000 ký tự.', 422);
        $id = DB::table('pp_messages')->insertGetId(['student_id' => $sid, 'teacher_id' => $teacher['id'], 'sender' => 'parent', 'body' => $body, 'created_at' => now()]);
        return ['id' => $id];
    }

    public function unreadMessages(int $sid): int
    {
        return (int) DB::table('pp_messages')->where('student_id', $sid)->where('sender', 'teacher')->whereNull('read_at')->count();
    }

    // ------------------------------------------------------ Hồ sơ con
    private function dec(?string $v): ?string
    {
        if ($v === null || $v === '') return null;
        if (!str_starts_with($v, 'eyJ')) return $v;
        try {
            return Crypt::decryptString($v);
        } catch (\Throwable) {
            return null;
        }
    }

    public function profile(int $sid): array
    {
        $s = DB::table('sm_students')->where('id', $sid)->first();
        if (!$s) throw new PortalException('Không tìm thấy học sinh.', 404);
        $p = DB::table('sm_student_profiles')->where('student_id', $sid)->first();
        $en = $this->academic->current($sid);
        $acc = DB::table('sm_accounts')->where('student_id', $sid)->first(['username', 'email', 'last_login_at', 'status']);
        return [
            'id' => (int) $s->id, 'code' => $s->code, 'full_name' => $s->full_name, 'gender' => $s->gender,
            'birth_date' => $s->birth_date, 'age' => Carbon::parse($s->birth_date)->age, 'admission_year' => (int) $s->admission_year,
            'class_name' => $en['class_name'] ?? null, 'grade' => isset($en['grade']) ? (int) $en['grade'] : null, 'school_year' => $en['label'] ?? null,
            'homeroom' => $this->homeroom($sid),
            'personal' => $p ? [
                'ethnicity' => $p->ethnicity, 'religion' => $p->religion, 'birth_place' => $p->birth_place, 'hometown' => $p->hometown,
                'permanent_address' => $this->dec($p->permanent_address), 'current_address' => $this->dec($p->current_address), 'phone' => $this->dec($p->phone),
                'youth_union' => (bool) $p->youth_union,
            ] : null,
            'family' => $p ? [
                'father' => ['name' => $p->father_name, 'job' => $p->father_job, 'phone' => $this->dec($p->father_phone), 'birth_year' => $p->father_birth_year],
                'mother' => ['name' => $p->mother_name, 'job' => $p->mother_job, 'phone' => $this->dec($p->mother_phone), 'birth_year' => $p->mother_birth_year],
                'guardian' => ['name' => $p->guardian_name, 'relation' => $p->guardian_relation, 'phone' => $this->dec($p->guardian_phone)],
                'emergency' => ['name' => $p->emergency_name, 'relation' => $p->emergency_relation, 'phone' => $this->dec($p->emergency_phone)],
            ] : null,
            'health' => $p ? ['blood_type' => $p->blood_type, 'height_cm' => $p->height_cm, 'weight_kg' => $p->weight_kg, 'note' => $this->dec($p->health_note)] : null,
            'account' => $acc ? ['username' => $acc->username, 'email' => $acc->email, 'last_login_at' => $acc->last_login_at] : null,
        ];
    }
}
