<?php

namespace Modules\HrContact\Controllers;

use Carbon\Carbon;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Modules\HrContact\Services\ContactService;
use Modules\HrSeating\Controllers\HrBaseController;
use Modules\Logs\Support\AuditLogger;

/** Tổng quan, danh bạ phụ huynh, hồ sơ liên hệ từng học sinh, đề xuất liên hệ, báo cáo. */
class ContactController extends HrBaseController
{
    public function __construct(private ContactService $s) {}

    private function find(array $c, int $id): object
    {
        $st = collect($this->s->students($c['class_id']))->firstWhere('id', $id);
        abort_if(! $st, 404, 'Học sinh không thuộc lớp này.');
        return $st;
    }

    public function meta(Request $r)
    {
        $c = $this->ctx($r);
        return $this->success(['context' => ['class' => $c['class'], 'classes' => $c['classes'], 'is_manager' => $c['is_manager'], 'staff' => $c['staff'], 'year_id' => $c['year_id'], 'semester' => $c['semester']],
            'channels' => ContactService::CHANNELS, 'outcomes' => ContactService::OUTCOMES, 'with' => ContactService::WITH, 'topics' => ContactService::TOPICS,
            'templates' => DB::table('sm_hr_msg_templates')->orderByDesc('is_system')->orderBy('name')->get()]);
    }

    /* ---------------------------------------------------------------- TỔNG QUAN */
    public function overview(Request $r)
    {
        $c = $this->ctx($r); $cid = $c['class_id']; $students = $this->s->students($cid); $n = count($students);
        $st = $this->s->contactStats($cid); $sug = $this->s->suggestions($c, $students);
        $withPhone = collect($students)->filter(fn ($s) => collect($this->s->parentsOf($s))->contains(fn ($x) => $x['has_phone']))->count();
        $contacted30 = $st['logs']->filter(fn ($x) => (int) $x->n30 > 0)->count();
        $log = fn () => DB::table('sm_hr_contact_logs')->where('class_id', $cid);
        $names = collect($students)->keyBy('id');

        $due = $log()->where('follow_up_done', 0)->whereNotNull('follow_up_date')->where('follow_up_date', '<=', now()->addDays(7)->toDateString())->orderBy('follow_up_date')->limit(8)
            ->get(['id', 'student_id', 'topic', 'follow_up_date', 'channel'])->map(fn ($x) => (array) $x + ['student' => $names[$x->student_id]->full_name ?? '?', 'overdue' => $x->follow_up_date < now()->toDateString()]);
        $apts = DB::table('sm_hr_appointments')->where('class_id', $cid)->where('status', 'scheduled')->where('scheduled_at', '>=', now()->startOfDay())->orderBy('scheduled_at')->limit(6)
            ->get()->map(fn ($x) => (array) $x + ['student' => $names[$x->student_id]->full_name ?? '?']);
        $recent = $log()->orderByDesc('created_at')->limit(8)->get()->map(fn ($x) => (array) $x + ['student' => $names[$x->student_id]->full_name ?? '?']);
        $trend = $log()->where('created_at', '>=', now()->subDays(29)->startOfDay())->groupBy(DB::raw('DATE(created_at)'))->selectRaw('DATE(created_at) d, COUNT(*) n')->pluck('n', 'd');
        $days = []; for ($i = 29; $i >= 0; $i--) { $d = now()->subDays($i)->toDateString(); $days[] = ['date' => $d, 'n' => (int) ($trend[$d] ?? 0)]; }
        $byChannel = $log()->where('created_at', '>=', now()->subDays(90))->groupBy('channel')->selectRaw('channel, COUNT(*) n')->pluck('n', 'channel');
        $msgs = DB::table('sm_hr_messages as m')->where('m.class_id', $cid)->orderByDesc('m.id')->limit(4)->get();
        $msgStat = DB::table('sm_hr_message_rcpt as r')->join('sm_hr_messages as m', 'm.id', '=', 'r.message_id')->leftJoin('notifications as nt', 'nt.id', '=', 'r.notification_id')->where('m.class_id', $cid)->where('m.created_at', '>=', now()->subDays(30))
            ->selectRaw('COUNT(*) total, SUM(r.delivered) delivered, SUM(nt.is_read = 1) readn')->first();

        return $this->success([
            'class' => $c['class'], 'kpi' => ['students' => $n, 'with_phone' => $withPhone, 'contacted_30d' => $contacted30, 'coverage' => $n ? round($contacted30 / $n * 100, 1) : null,
                'never' => $n - $st['logs']->count(), 'contacts_30d' => (int) $st['logs']->sum('n30'), 'follow_due' => (int) $st['logs']->sum('due'), 'appointments' => $apts->count(), 'need_contact' => count(array_filter($sug, fn ($x) => $x['score'] >= 3)),
                'msg_sent_30d' => (int) ($msgStat->total ?? 0), 'msg_read_pct' => ($msgStat->delivered ?? 0) ? round((int) $msgStat->readn / (int) $msgStat->delivered * 100, 1) : null],
            'suggestions' => array_slice($sug, 0, 8), 'follow_ups' => $due, 'appointments' => $apts, 'recent' => $recent, 'trend' => $days, 'by_channel' => $byChannel, 'messages' => $msgs]);
    }

    public function suggestions(Request $r)
    {
        $c = $this->ctx($r);
        return $this->success($this->s->suggestions($c));
    }

    /* ---------------------------------------------------------------- DANH BẠ */
    public function parents(Request $r)
    {
        $c = $this->ctx($r); $students = $this->s->students($c['class_id']); $st = $this->s->contactStats($c['class_id']); $facts = $this->s->facts($c);
        $rows = array_map(function ($s) use ($st, $facts) {
            $par = $this->s->parentsOf($s); $l = $st['logs'][$s->id] ?? null; $f = $facts[$s->id] ?? null;
            $primary = collect($par)->first(fn ($x) => $x['has_phone'] && in_array($x['kind'], ['mother', 'father', 'guardian'], true));
            return ['id' => (int) $s->id, 'code' => $s->code, 'name' => $s->full_name, 'gender' => $s->gender, 'parents' => $par, 'primary' => $primary['kind'] ?? null,
                'missing_phone' => ! collect($par)->contains(fn ($x) => $x['has_phone']), 'contacts' => (int) ($l->total ?? 0), 'contacts_30d' => (int) ($l->n30 ?? 0), 'last_contact' => $l->last_at ?? null,
                'follow_due' => (int) ($l->due ?? 0), 'next_appointment' => $st['next_appointment'][$s->id] ?? null,
                'risk' => $f['risk'] ?? 0, 'flags' => array_map(fn ($k) => ['key' => $k, 'label' => $this->s->flagLabel($k)], $f['flags'] ?? [])];
        }, $students);
        return $this->success(['items' => $rows, 'class' => $c['class']]);
    }

    /** Hồ sơ liên hệ của một học sinh. */
    public function student(Request $r, int $id)
    {
        $c = $this->ctx($r); $stu = $this->find($c, $id); $f = $this->s->facts($c)[$id] ?? null;
        $logs = DB::table('sm_hr_contact_logs')->where('student_id', $id)->orderByDesc('created_at')->limit(60)->get();
        $apts = DB::table('sm_hr_appointments')->where('student_id', $id)->orderByDesc('scheduled_at')->limit(20)->get();
        $msgs = DB::table('sm_hr_message_rcpt as r')->join('sm_hr_messages as m', 'm.id', '=', 'r.message_id')->leftJoin('notifications as nt', 'nt.id', '=', 'r.notification_id')->where('r.student_id', $id)
            ->orderByDesc('m.id')->limit(15)->get(['m.id', 'm.title', 'r.body_final as body', 'm.created_at', 'm.priority', 'r.delivered', 'nt.is_read', 'nt.read_at']);
        $sug = collect($this->s->suggestions($c, [$stu]))->first();
        return $this->success(['student' => ['id' => (int) $stu->id, 'code' => $stu->code, 'name' => $stu->full_name, 'gender' => $stu->gender, 'dob' => $stu->birth_date, 'class' => $c['class']['name']],
            'parents' => $this->s->parentsOf($stu), 'academic' => $f ? array_intersect_key($f, array_flip(['avg', 'level', 'att_rate', 'unexcused', 'late', 'conduct', 'debt', 'disc_n', 'flags', 'risk'])) : null,
            'suggestion' => $sug, 'logs' => $logs, 'appointments' => $apts, 'messages' => $msgs]);
    }

    /** Hiện số điện thoại đầy đủ – có ghi vào Nhật ký hệ thống (ai xem số của ai, lúc nào). */
    public function reveal(Request $r, int $id)
    {
        $c = $this->ctx($r); $stu = $this->find($c, $id);
        AuditLogger::log(['module' => 'student', 'action' => 'homeroom.reveal_parent_phone', 'entity_type' => 'student', 'entity_id' => $id, 'entity_label' => $stu->full_name,
            'summary' => "GVCN {$c['staff']['name']} xem số điện thoại phụ huynh của {$stu->full_name} ({$stu->code})", 'actor_id' => $c['staff']['id'], 'actor_name' => $c['staff']['name'], 'actor_role' => $c['staff']['role'], 'severity' => 'info']);
        return $this->success($this->s->parentsOf($stu, true));
    }

    /* ---------------------------------------------------------------- BÁO CÁO */
    public function report(Request $r)
    {
        $c = $this->ctx($r); $cid = $c['class_id']; $students = $this->s->students($cid); $n = count($students); $names = collect($students)->keyBy('id');
        $days = in_array((int) $r->query('days'), [30, 60, 90, 180], true) ? (int) $r->query('days') : 90; $from = now()->subDays($days)->startOfDay();
        $log = fn () => DB::table('sm_hr_contact_logs')->where('class_id', $cid)->where('created_at', '>=', $from);
        $per = $log()->groupBy('student_id')->selectRaw('student_id, COUNT(*) n')->pluck('n', 'student_id');
        $monthly = DB::table('sm_hr_contact_logs')->where('class_id', $cid)->where('created_at', '>=', now()->subMonths(5)->startOfMonth())->groupBy(DB::raw("DATE_FORMAT(created_at,'%Y-%m')"))->orderBy(DB::raw("DATE_FORMAT(created_at,'%Y-%m')"))
            ->selectRaw("DATE_FORMAT(created_at,'%Y-%m') m, COUNT(*) n, SUM(outcome IN ('success','promised')) ok")->get();
        $fu = DB::table('sm_hr_contact_logs')->where('class_id', $cid)->whereNotNull('follow_up_date')->selectRaw('COUNT(*) n, SUM(follow_up_done = 1) done, SUM(follow_up_done = 0 AND follow_up_date < CURDATE()) overdue')->first();
        $apt = DB::table('sm_hr_appointments')->where('class_id', $cid)->where('scheduled_at', '>=', $from)->groupBy('status')->selectRaw('status, COUNT(*) n')->pluck('n', 'status');
        $never = collect($students)->filter(fn ($s) => ! isset($per[$s->id]))->map(fn ($s) => ['id' => (int) $s->id, 'code' => $s->code, 'name' => $s->full_name])->values();
        $dist = ['0' => 0, '1' => 0, '2-3' => 0, '4+' => 0];
        foreach ($students as $s) { $k = $per[$s->id] ?? 0; $dist[$k === 0 ? '0' : ($k === 1 ? '1' : ($k <= 3 ? '2-3' : '4+'))]++; }
        return $this->success(['days' => $days, 'students' => $n, 'contacted' => count($per), 'coverage' => $n ? round(count($per) / $n * 100, 1) : null, 'total_contacts' => (int) $log()->count(),
            'avg_per_student' => $n ? round($log()->count() / $n, 2) : 0, 'by_channel' => $log()->groupBy('channel')->selectRaw('channel, COUNT(*) n')->pluck('n', 'channel'), 'by_outcome' => $log()->groupBy('outcome')->selectRaw('outcome, COUNT(*) n')->pluck('n', 'outcome'),
            'by_topic' => $log()->groupBy('topic')->orderByDesc(DB::raw('COUNT(*)'))->limit(8)->selectRaw('topic, COUNT(*) n')->get(), 'monthly' => $monthly, 'distribution' => $dist,
            'follow_up' => ['total' => (int) $fu->n, 'done' => (int) $fu->done, 'overdue' => (int) $fu->overdue], 'appointments' => $apt, 'never_contacted' => $never,
            'top_contacted' => collect($per)->sortDesc()->take(5)->map(fn ($v, $k) => ['id' => $k, 'name' => $names[$k]->full_name ?? '?', 'n' => $v])->values()]);
    }
}
