<?php

namespace Modules\AdmissionsDesk\Controllers;

use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Modules\AdmissionsDesk\Services\AdmissionsService as A;

/** Danh mục, tổng quan số liệu, danh sách nhắc việc. */
class OverviewController extends BaseController
{
    public function meta(Request $req)
    {
        $yearId = (int) DB::table('sm_school_years')->where('is_current', 1)->value('id');
        $classes = DB::table('sm_classes as c')->join('sm_school_years as y', 'y.id', '=', 'c.school_year_id')
            ->where('c.status', 'active')->where('c.grade', 10)->where('c.school_year_id', '>=', $yearId ?: 0)
            ->orderBy('y.start_date')->orderBy('c.name')
            ->selectRaw('c.id, c.name, c.capacity, y.label AS year_label, (SELECT COUNT(*) FROM sm_enrollments e WHERE e.class_id = c.id) AS filled')->get()
            ->map(fn ($c) => ['id' => (int) $c->id, 'name' => $c->name, 'year_label' => $c->year_label, 'capacity' => (int) $c->capacity, 'filled' => (int) $c->filled])->all();
        $tracks = DB::table('sm_admissions')->select('track')->distinct()->orderBy('track')->pluck('track')->all();
        $staff = DB::table('sm_staff_accounts')->where('status', 'active')->whereIn('role', ['academic', 'giao_vu', 'principal', 'vice_principal'])->orderBy('full_name')->pluck('full_name')->all();
        $schools = DB::table('sm_admissions')->where('middle_school', '<>', 'Chưa cập nhật')->select('middle_school')->distinct()->orderBy('middle_school')->limit(200)->pluck('middle_school')->all();
        return $this->ok([
            'statuses' => A::STATUS, 'priorities' => A::PRIORITY, 'sources' => A::SOURCE, 'docs' => A::DOCS, 'event_kinds' => A::EVENT_KIND,
            'tracks' => array_values(array_unique(array_merge(['Khoa học tự nhiên', 'Khoa học xã hội', 'Chưa xác định'], $tracks))),
            'classes' => $classes, 'staff' => $staff, 'schools' => $schools,
        ]);
    }

    public function overview(Request $req)
    {
        $now = A::now();
        $today = now()->format('Y-m-d');
        $by = DB::table('sm_admissions')->selectRaw('status, COUNT(*) AS n')->groupBy('status')->pluck('n', 'status');
        $total = (int) $by->sum();
        $enrolled = (int) ($by['enrolled'] ?? 0);
        $newToday = (int) DB::table('sm_admissions')->where('created_at', '>=', $today . ' 00:00:00')->count();
        $new7 = (int) DB::table('sm_admissions')->where('created_at', '>=', now()->subDays(7)->format('Y-m-d H:i:s'))->count();
        $prev7 = (int) DB::table('sm_admissions')->whereBetween('created_at', [now()->subDays(14)->format('Y-m-d H:i:s'), now()->subDays(7)->format('Y-m-d H:i:s')])->count();

        $days = [];
        for ($i = 13; $i >= 0; $i--) {
            $d = now()->subDays($i);
            $days[$d->toDateString()] = ['date' => $d->toDateString(), 'label' => $d->format('d/m'), 'count' => 0];
        }
        foreach (DB::table('sm_admissions')->where('created_at', '>=', array_key_first($days) . ' 00:00:00')->selectRaw('DATE(created_at) AS d, COUNT(*) AS n')->groupBy('d')->get() as $r) {
            if (isset($days[$r->d])) { $days[$r->d]['count'] = (int) $r->n; }
        }

        $firstContact = DB::table('sm_admissions as a')->join('sm_adm_events as e', function ($j) {
            $j->on('e.admission_id', '=', 'a.id')->whereIn('e.kind', ['call', 'sms', 'zalo', 'email', 'visit']);
        })->selectRaw('a.id, TIMESTAMPDIFF(HOUR, a.created_at, MIN(e.created_at)) AS h')->groupBy('a.id', 'a.created_at')->get();
        $avgHours = $firstContact->count() ? round($firstContact->avg('h'), 1) : null;

        $overdue = (int) DB::table('sm_adm_tasks')->where('done', 0)->where('due_at', '<', $now)->count();
        $dueToday = (int) DB::table('sm_adm_tasks')->where('done', 0)->whereBetween('due_at', [$now, $today . ' 23:59:59'])->count();
        $noContact = (int) DB::table('sm_admissions as a')->where('a.status', 'new')->where('a.created_at', '<', now()->subDay()->format('Y-m-d H:i:s'))->count();

        $interviews = DB::table('sm_adm_meta as m')->join('sm_admissions as a', 'a.id', '=', 'm.admission_id')->where('m.interview_at', '>=', $now)->orderBy('m.interview_at')->limit(6)
            ->get(['a.id', 'a.code', 'a.full_name', 'm.interview_at'])->map(fn ($r) => ['id' => (int) $r->id, 'code' => $r->code, 'full_name' => $r->full_name, 'interview_at' => $r->interview_at])->all();

        $seats = DB::table('sm_classes as c')->join('sm_school_years as y', 'y.id', '=', 'c.school_year_id')->where('c.status', 'active')->where('c.grade', 10)
            ->where('c.school_year_id', '>=', (int) DB::table('sm_school_years')->where('is_current', 1)->value('id'))
            ->selectRaw('COALESCE(SUM(c.capacity),0) AS cap, COALESCE(SUM((SELECT COUNT(*) FROM sm_enrollments e WHERE e.class_id = c.id)),0) AS filled')->first();

        return $this->ok([
            'total' => $total, 'by_status' => ['new' => (int) ($by['new'] ?? 0), 'contacted' => (int) ($by['contacted'] ?? 0), 'invited' => (int) ($by['invited'] ?? 0), 'enrolled' => $enrolled, 'rejected' => (int) ($by['rejected'] ?? 0)],
            'new_today' => $newToday, 'new_7d' => $new7, 'new_prev_7d' => $prev7,
            'conversion' => $total ? round($enrolled * 100 / $total, 1) : 0.0, 'avg_first_contact_hours' => $avgHours,
            'tasks' => ['overdue' => $overdue, 'due_today' => $dueToday], 'no_contact_24h' => $noContact,
            'daily' => array_values($days),
            'tracks' => DB::table('sm_admissions')->selectRaw('track AS label, COUNT(*) AS n')->groupBy('track')->orderByDesc('n')->get()->map(fn ($r) => ['label' => $r->label, 'count' => (int) $r->n])->all(),
            'schools' => DB::table('sm_admissions')->where('middle_school', '<>', 'Chưa cập nhật')->selectRaw('middle_school AS label, COUNT(*) AS n')->groupBy('middle_school')->orderByDesc('n')->limit(6)->get()->map(fn ($r) => ['label' => $r->label, 'count' => (int) $r->n])->all(),
            'sources' => DB::table('sm_adm_meta')->selectRaw('source AS k, COUNT(*) AS n')->groupBy('source')->get()->map(fn ($r) => ['key' => $r->k, 'label' => A::SOURCE[$r->k] ?? $r->k, 'count' => (int) $r->n])->all(),
            'interviews' => $interviews, 'seats' => ['capacity' => (int) $seats->cap, 'filled' => (int) $seats->filled],
        ]);
    }

    /** Danh sách nhắc việc toàn bộ hồ sơ. scope: open | overdue | today | done */
    public function tasks(Request $req)
    {
        $per = min(max((int) $req->query('per_page', 30), 5), 200);
        $page = max((int) $req->query('page', 1), 1);
        $now = A::now();
        $q = DB::table('sm_adm_tasks as t')->join('sm_admissions as a', 'a.id', '=', 't.admission_id')
            ->selectRaw('t.id, t.admission_id, t.title, t.due_at, t.done, t.done_at, t.done_by, a.code, a.full_name, a.phone, a.status');
        match ($req->query('scope', 'open')) {
            'overdue' => $q->where('t.done', 0)->where('t.due_at', '<', $now),
            'today' => $q->where('t.done', 0)->whereBetween('t.due_at', [$now, now()->format('Y-m-d') . ' 23:59:59']),
            'done' => $q->where('t.done', 1),
            default => $q->where('t.done', 0),
        };
        if ($k = trim((string) $req->query('q', ''))) {
            $q->where(function ($w) use ($k) { $like = "%$k%"; $w->where('t.title', 'like', $like)->orWhere('a.full_name', 'like', $like)->orWhere('a.code', 'like', $like); });
        }
        $total = (clone $q)->count();
        $rows = $q->orderBy('t.due_at', $req->query('scope') === 'done' ? 'desc' : 'asc')->forPage($page, $per)->get();
        return $this->ok([
            'items' => $rows->map(fn ($t) => ['id' => (int) $t->id, 'admission_id' => (int) $t->admission_id, 'title' => $t->title, 'due_at' => $t->due_at, 'done' => (bool) $t->done,
                'done_at' => $t->done_at, 'done_by' => $t->done_by, 'code' => $t->code, 'full_name' => $t->full_name, 'phone' => $t->phone, 'status' => $t->status,
                'overdue' => ! $t->done && $t->due_at < $now])->all(),
            'meta' => ['total' => $total, 'page' => $page, 'per_page' => $per, 'last_page' => max((int) ceil($total / $per), 1)],
        ]);
    }
}