<?php

namespace App\Services\Meetings;

use Carbon\Carbon;
use Illuminate\Support\Collection;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;
use Illuminate\Validation\ValidationException;

/**
 * Nghiệp vụ Lịch công tác & Họp: danh sách / lịch / thống kê, kiểm tra trùng phòng – trùng người,
 * lặp lịch, vòng đời cuộc họp, người dự + điểm danh, chương trình, biên bản, nhiệm vụ sau họp, thông báo.
 * $actor = ['id' => ?int, 'name' => string] – người thao tác (ghi vào nhật ký).
 */
class MeetingService
{
    private const FMT = 'Y-m-d\TH:i:s';

    private static bool $ready = false;

    /** Tự tạo 5 bảng họp nếu chưa có (dùng đúng migration) – tránh lỗi 500 khi quên chạy SQL / migrate. */
    public function __construct()
    {
        self::ensureSchema();
    }

    public static function ensureSchema(): void
    {
        if (self::$ready) {
            return;
        }
        foreach (['sm_meetings', 'sm_meeting_attendees', 'sm_meeting_agenda_items', 'sm_meeting_actions', 'sm_meeting_activities'] as $t) {
            if (! Schema::hasTable($t)) {
                (require database_path('migrations/2026_11_21_000001_create_sm_meetings_tables.php'))->up();
                break;
            }
        }
        self::$ready = true;
    }

    private function bad(string $field, string $message): ValidationException
    {
        return ValidationException::withMessages([$field => [$message]]);
    }

    private function cfg(string $k): array
    {
        return config("school_meetings.$k");
    }

    private function dt($v): ?string
    {
        return $v ? Carbon::parse($v)->format(self::FMT) : null;
    }

    public function log(int $mid, string $type, string $message, array $actor): void
    {
        DB::table('sm_meeting_activities')->insert([
            'meeting_id' => $mid, 'type' => $type, 'message' => mb_substr($message, 0, 500),
            'user_id' => $actor['id'] ?? null, 'user_name' => $actor['name'] ?? 'Hệ thống', 'created_at' => now(),
        ]);
    }

    /* ===================== tùy chọn cho giao diện ===================== */

    public function options(): array
    {
        $staff = Schema::hasTable('sm_staff_accounts')
            ? DB::table('sm_staff_accounts')->where('status', 'active')->orderBy('full_name')->get(['id', 'full_name', 'role'])
                ->map(fn ($s) => ['id' => (int) $s->id, 'name' => $s->full_name, 'role' => $s->role, 'role_label' => config('school_meetings.role_labels')[$s->role] ?? $s->role])->all()
            : [];

        $rooms = Schema::hasTable('cat_rooms')
            ? DB::table('cat_rooms')->where('is_active', 1)->orderBy('building')->orderBy('name')->get(['id', 'name', 'building', 'capacity', 'room_type'])
                ->map(fn ($r) => ['id' => (int) $r->id, 'name' => $r->name, 'building' => $r->building, 'capacity' => (int) $r->capacity, 'room_type' => $r->room_type])->all()
            : [];

        $departments = Schema::hasTable('cat_departments')
            ? DB::table('cat_departments')->where('is_active', 1)->orderBy('sort_order')->pluck('name')->all()
            : [];

        $plans = Schema::hasTable('school_plans')
            ? DB::table('school_plans')->whereNull('deleted_at')->whereIn('status', ['approved', 'running', 'paused'])->orderByDesc('updated_at')->limit(60)->get(['id', 'code', 'title'])
                ->map(fn ($p) => ['id' => (int) $p->id, 'code' => $p->code, 'title' => $p->title])->all()
            : [];

        $now = Carbon::now();
        $y = $now->month >= 8 ? $now->year : $now->year - 1;

        return [
            'types' => $this->cfg('types'), 'statuses' => $this->cfg('statuses'), 'priorities' => $this->cfg('priorities'),
            'modes' => $this->cfg('modes'), 'recurrences' => $this->cfg('recurrences'), 'attendee_roles' => $this->cfg('attendee_roles'),
            'rsvp' => $this->cfg('rsvp'), 'attendance' => $this->cfg('attendance'), 'action_statuses' => $this->cfg('action_statuses'),
            'transitions' => $this->cfg('transitions'), 'agenda_templates' => $this->cfg('agenda_templates'),
            'staff' => $staff, 'rooms' => $rooms, 'departments' => $departments, 'plans' => $plans, 'school_year' => $y . '-' . ($y + 1),
        ];
    }

    /* ===================== danh sách / lịch ===================== */

    private function filtered(array $f)
    {
        $q = DB::table('sm_meetings as m')->whereNull('m.deleted_at');

        if (! empty($f['q'])) {
            $k = '%' . trim($f['q']) . '%';
            $q->where(fn ($w) => $w->where('m.title', 'like', $k)->orWhere('m.code', 'like', $k)->orWhere('m.location', 'like', $k)
                ->orWhere('m.room_name', 'like', $k)->orWhere('m.chair_name', 'like', $k));
        }
        foreach (['type', 'department', 'priority', 'mode'] as $col) {
            if (! empty($f[$col])) {
                $q->where("m.$col", $f[$col]);
            }
        }
        if (! empty($f['from'])) {
            $q->where('m.starts_at', '>=', Carbon::parse($f['from'])->startOfDay());
        }
        if (! empty($f['to'])) {
            $q->where('m.starts_at', '<=', Carbon::parse($f['to'])->endOfDay());
        }
        if (! empty($f['mine'])) {
            $q->whereExists(fn ($s) => $s->select(DB::raw(1))->from('sm_meeting_attendees as a')->whereColumn('a.meeting_id', 'm.id')->where('a.staff_id', (int) $f['mine']));
        }

        return $q;
    }

    public function list(array $f): array
    {
        $base = $this->filtered($f);

        $summary = array_fill_keys(array_keys($this->cfg('statuses')), 0);
        foreach ((clone $base)->selectRaw('m.status, COUNT(*) c')->groupBy('m.status')->pluck('c', 'status') as $k => $v) {
            $summary[$k] = (int) $v;
        }

        $q = clone $base;
        if (! empty($f['status'])) {
            $q->where('m.status', $f['status']);
        }
        $now = now();
        switch ($f['view'] ?? '') {
            case 'today': $q->whereBetween('m.starts_at', [Carbon::today(), Carbon::today()->endOfDay()]); break;
            case 'week': $q->whereBetween('m.starts_at', [Carbon::now()->startOfWeek(), Carbon::now()->endOfWeek()]); break;
            case 'upcoming': $q->where('m.ends_at', '>=', $now)->whereIn('m.status', ['scheduled', 'ongoing']); break;
            case 'past': $q->where('m.ends_at', '<', $now); break;
            case 'minutes_missing': $q->where('m.status', 'completed')->where(fn ($w) => $w->whereNull('m.minutes')->orWhere('m.minutes', '')); break;
        }

        $dir = ($f['dir'] ?? 'asc') === 'desc' ? 'desc' : 'asc';
        $q->orderBy('m.starts_at', $dir)->orderBy('m.id', $dir);

        $total = (clone $q)->count();
        if (! empty($f['all'])) {
            $rows = $q->limit(1000)->get();
            $page = 1; $last = 1;
        } else {
            $per = max(1, min(100, (int) ($f['per_page'] ?? 20)));
            $page = max(1, (int) ($f['page'] ?? 1));
            $last = max(1, (int) ceil($total / $per));
            $rows = $q->forPage($page, $per)->get();
        }

        return ['rows' => $this->enrich($rows), 'meta' => ['current_page' => $page, 'last_page' => $last, 'total' => $total, 'summary' => $summary]];
    }

    private function enrich(Collection $rows): array
    {
        if ($rows->isEmpty()) {
            return [];
        }
        $ids = $rows->pluck('id')->all();

        $att = DB::table('sm_meeting_attendees')->whereIn('meeting_id', $ids)
            ->selectRaw("meeting_id, COUNT(*) total, SUM(rsvp='accepted') accepted, SUM(rsvp='declined') declined, SUM(attendance IN ('present','late')) present")
            ->groupBy('meeting_id')->get()->keyBy('meeting_id');
        $agenda = DB::table('sm_meeting_agenda_items')->whereIn('meeting_id', $ids)->selectRaw('meeting_id, COUNT(*) c, SUM(duration_min) mins')->groupBy('meeting_id')->get()->keyBy('meeting_id');
        $acts = DB::table('sm_meeting_actions')->whereIn('meeting_id', $ids)->selectRaw("meeting_id, COUNT(*) total, SUM(status<>'done') open")->groupBy('meeting_id')->get()->keyBy('meeting_id');

        return $rows->map(function ($r) use ($att, $agenda, $acts) {
            $a = $att[$r->id] ?? null; $g = $agenda[$r->id] ?? null; $c = $acts[$r->id] ?? null;
            return [
                'id' => (int) $r->id, 'code' => $r->code, 'title' => $r->title, 'type' => $r->type, 'status' => $r->status, 'priority' => $r->priority, 'mode' => $r->mode,
                'starts_at' => $this->dt($r->starts_at), 'ends_at' => $this->dt($r->ends_at), 'location' => $r->location, 'room_id' => $r->room_id ? (int) $r->room_id : null,
                'room_name' => $r->room_name, 'online_url' => $r->online_url, 'department' => $r->department, 'plan_id' => $r->plan_id ? (int) $r->plan_id : null,
                'organizer_name' => $r->organizer_name, 'chair_name' => $r->chair_name, 'secretary_name' => $r->secretary_name, 'description' => $r->description,
                'minutes_status' => $r->minutes_status, 'has_minutes' => trim((string) $r->minutes) !== '', 'recurrence' => $r->recurrence, 'series_id' => $r->series_id,
                'remind_minutes' => (int) $r->remind_minutes, 'cancel_reason' => $r->cancel_reason,
                'attendee_count' => (int) ($a->total ?? 0), 'accepted_count' => (int) ($a->accepted ?? 0), 'declined_count' => (int) ($a->declined ?? 0), 'present_count' => (int) ($a->present ?? 0),
                'agenda_count' => (int) ($g->c ?? 0), 'agenda_minutes' => (int) ($g->mins ?? 0),
                'action_total' => (int) ($c->total ?? 0), 'action_open' => (int) ($c->open ?? 0),
            ];
        })->all();
    }

    public function show(int $id): array
    {
        $m = DB::table('sm_meetings')->where('id', $id)->whereNull('deleted_at')->first();
        if (! $m) {
            throw $this->bad('id', 'Không tìm thấy cuộc họp.');
        }
        $row = $this->enrich(collect([$m]))[0];
        $row['minutes'] = $m->minutes;
        $row['conclusion'] = $m->conclusion;
        $row['plan'] = $m->plan_id && Schema::hasTable('school_plans') ? DB::table('school_plans')->where('id', $m->plan_id)->first(['id', 'code', 'title']) : null;
        $row['attendees'] = DB::table('sm_meeting_attendees')->where('meeting_id', $id)->orderByRaw("FIELD(role,'chair','secretary','member','guest')")->orderBy('name')->get()->map(fn ($a) => (array) $a)->all();
        $row['agenda'] = DB::table('sm_meeting_agenda_items')->where('meeting_id', $id)->orderBy('position')->orderBy('id')->get()->map(fn ($a) => (array) $a)->all();
        $row['actions'] = DB::table('sm_meeting_actions')->where('meeting_id', $id)->orderByRaw("status='done'")->orderBy('due_date')->get()->map(fn ($a) => (array) $a)->all();
        $row['activities'] = DB::table('sm_meeting_activities')->where('meeting_id', $id)->orderByDesc('id')->limit(60)->get()->map(fn ($a) => (array) $a)->all();
        $row['allowed'] = $this->cfg('transitions')[$m->status] ?? [];
        $row['series_total'] = $m->series_id ? DB::table('sm_meetings')->where('series_id', $m->series_id)->whereNull('deleted_at')->count() : 0;

        return $row;
    }

    /* ===================== thống kê ===================== */

    public function stats(): array
    {
        $now = Carbon::now();
        $live = fn () => DB::table('sm_meetings')->whereNull('deleted_at');
        $notCancelled = fn () => $live()->whereNotIn('status', ['cancelled']);

        $next = $live()->whereIn('status', ['scheduled', 'ongoing'])->where('ends_at', '>=', $now)->orderBy('starts_at')->first();
        $monthStart = $now->copy()->startOfMonth();
        $byType = $notCancelled()->whereBetween('starts_at', [$monthStart, $now->copy()->endOfMonth()])->selectRaw('type, COUNT(*) c')->groupBy('type')->pluck('c', 'type');
        $byStatus = $live()->whereBetween('starts_at', [$monthStart, $now->copy()->endOfMonth()])->selectRaw('status, COUNT(*) c')->groupBy('status')->pluck('c', 'status');

        $trend = [];
        for ($i = 5; $i >= 0; $i--) {
            $s = $now->copy()->subMonths($i)->startOfMonth();
            $trend[] = ['label' => 'T' . $s->month, 'count' => $notCancelled()->whereBetween('starts_at', [$s, $s->copy()->endOfMonth()])->count()];
        }

        $att = DB::table('sm_meeting_attendees as a')->join('sm_meetings as m', 'm.id', '=', 'a.meeting_id')->whereNull('m.deleted_at')
            ->where('m.status', 'completed')->where('m.starts_at', '>=', $now->copy()->subDays(90))->where('a.attendance', '<>', 'unknown')
            ->selectRaw("COUNT(*) total, SUM(a.attendance IN ('present','late')) present")->first();

        $actOpen = DB::table('sm_meeting_actions as x')->join('sm_meetings as m', 'm.id', '=', 'x.meeting_id')->whereNull('m.deleted_at')->where('x.status', '<>', 'done');

        return [
            'today' => $notCancelled()->whereBetween('starts_at', [Carbon::today(), Carbon::today()->endOfDay()])->count(),
            'week' => $notCancelled()->whereBetween('starts_at', [$now->copy()->startOfWeek(), $now->copy()->endOfWeek()])->count(),
            'upcoming7' => $live()->where('status', 'scheduled')->whereBetween('starts_at', [$now, $now->copy()->addDays(7)])->count(),
            'ongoing' => $live()->where('status', 'ongoing')->count(),
            'minutes_missing' => $live()->where('status', 'completed')->where(fn ($w) => $w->whereNull('minutes')->orWhere('minutes', ''))->count(),
            'actions_open' => (clone $actOpen)->count(),
            'actions_overdue' => (clone $actOpen)->whereNotNull('x.due_date')->where('x.due_date', '<', Carbon::today())->count(),
            'attendance_rate' => ($att->total ?? 0) > 0 ? (int) round(100 * $att->present / $att->total) : null,
            'by_type' => $byType, 'by_status' => $byStatus, 'trend' => $trend,
            'next' => $next ? $this->enrich(collect([$next]))[0] : null,
            'recent' => DB::table('sm_meeting_activities as a')->join('sm_meetings as m', 'm.id', '=', 'a.meeting_id')->whereNull('m.deleted_at')
                ->orderByDesc('a.id')->limit(8)->get(['a.id', 'a.meeting_id', 'a.type', 'a.message', 'a.user_name', 'a.created_at', 'm.title'])->map(fn ($r) => (array) $r)->all(),
        ];
    }

    /* ===================== kiểm tra trùng lịch ===================== */

    public function conflicts(array $d, ?int $ignoreId = null): array
    {
        $s = Carbon::parse($d['starts_at']);
        $e = Carbon::parse($d['ends_at']);

        $q = fn () => DB::table('sm_meetings as m')->whereNull('m.deleted_at')->whereIn('m.status', ['scheduled', 'ongoing'])
            ->where('m.starts_at', '<', $e)->where('m.ends_at', '>', $s)
            ->when($ignoreId, fn ($x) => $x->where('m.id', '<>', $ignoreId));

        $room = [];
        if (! empty($d['room_id'])) {
            $room = $q()->where('m.room_id', (int) $d['room_id'])->get(['m.id', 'm.code', 'm.title', 'm.starts_at', 'm.ends_at', 'm.room_name'])->map(fn ($r) => (array) $r)->all();
        }

        $people = [];
        $staffIds = array_values(array_filter(array_map(fn ($a) => $a['staff_id'] ?? null, $d['attendees'] ?? [])));
        if ($staffIds) {
            $people = $q()->join('sm_meeting_attendees as a', 'a.meeting_id', '=', 'm.id')->whereIn('a.staff_id', $staffIds)
                ->get(['m.id', 'm.code', 'm.title', 'm.starts_at', 'm.ends_at', 'a.name', 'a.staff_id'])->map(fn ($r) => (array) $r)->all();
        }

        return ['room' => $room, 'people' => $people, 'has' => (bool) ($room || $people)];
    }

    private function conflictMessage(array $c): string
    {
        $parts = [];
        if ($c['room']) {
            $r = $c['room'][0];
            $parts[] = 'Phòng "' . $r['room_name'] . '" đã có cuộc họp "' . $r['title'] . '" (' . Carbon::parse($r['starts_at'])->format('H:i d/m') . ')';
        }
        if ($c['people']) {
            $names = collect($c['people'])->pluck('name')->unique()->take(3)->implode(', ');
            $parts[] = 'Người dự bận họp khác: ' . $names . (count($c['people']) > 3 ? '…' : '');
        }
        return 'Trùng lịch – ' . implode('; ', $parts) . '.';
    }

    /* ===================== tạo / sửa / xóa ===================== */

    private function normalize(array $d): array
    {
        $s = Carbon::parse($d['starts_at']);
        $e = Carbon::parse($d['ends_at']);
        if ($e->lessThanOrEqualTo($s)) {
            throw $this->bad('ends_at', 'Giờ kết thúc phải sau giờ bắt đầu.');
        }
        return [$s, $e];
    }

    private function roomName(?int $roomId): ?string
    {
        return $roomId && Schema::hasTable('cat_rooms') ? DB::table('cat_rooms')->where('id', $roomId)->value('name') : null;
    }

    private const FIELDS = ['title', 'type', 'priority', 'mode', 'location', 'room_id', 'online_url', 'department', 'plan_id', 'chair_name', 'secretary_name', 'description', 'remind_minutes', 'school_year'];

    public function store(array $d, array $actor): array
    {
        [$s, $e] = $this->normalize($d);
        $d['attendees'] = $d['attendees'] ?? [];

        if (empty($d['force'])) {
            $c = $this->conflicts($d);
            if ($c['has']) {
                throw $this->bad('starts_at', $this->conflictMessage($c));
            }
        }

        $rec = $d['recurrence'] ?? 'none';
        $count = $rec === 'none' ? 1 : max(2, min(26, (int) ($d['repeat_count'] ?? 4)));
        $series = $rec === 'none' ? null : substr(md5(uniqid('', true)), 0, 16);
        $ids = [];

        DB::transaction(function () use ($d, $s, $e, $rec, $count, $series, $actor, &$ids) {
            for ($i = 0; $i < $count; $i++) {
                $step = fn (Carbon $x) => match ($rec) {
                    'weekly' => $x->copy()->addWeeks($i), 'biweekly' => $x->copy()->addWeeks(2 * $i), 'monthly' => $x->copy()->addMonthsNoOverflow($i), default => $x->copy(),
                };
                $row = ['code' => 'TMP' . uniqid(), 'status' => 'scheduled', 'starts_at' => $step($s), 'ends_at' => $step($e), 'recurrence' => $rec, 'series_id' => $series,
                    'organizer_id' => $actor['id'] ?? null, 'organizer_name' => $actor['name'] ?? null, 'created_by' => $actor['id'] ?? null,
                    'minutes_status' => 'none', 'created_at' => now(), 'updated_at' => now()];
                foreach (self::FIELDS as $f) {
                    $row[$f] = $d[$f] ?? ($f === 'type' ? 'bgh' : ($f === 'priority' ? 'normal' : ($f === 'mode' ? 'offline' : ($f === 'remind_minutes' ? 30 : null))));
                }
                $row['room_name'] = $this->roomName($row['room_id'] ? (int) $row['room_id'] : null);
                $row['school_year'] = $row['school_year'] ?: ($s->month >= 8 ? $s->year . '-' . ($s->year + 1) : ($s->year - 1) . '-' . $s->year);

                $id = DB::table('sm_meetings')->insertGetId($row);
                DB::table('sm_meetings')->where('id', $id)->update(['code' => sprintf('HP-%s-%04d', $s->format('Y'), $id)]);
                $this->putAttendees($id, $d['attendees']);
                $this->putAgenda($id, $d['agenda'] ?? []);
                $this->log($id, 'create', $count > 1 ? "Tạo cuộc họp (lịch lặp {$count} lần, lần " . ($i + 1) . ')' : 'Tạo cuộc họp', $actor);
                $ids[] = $id;
            }
        });

        if (! empty($d['notify'])) {
            $this->notify($ids[0], null, $actor, true);
        }

        return ['id' => $ids[0], 'ids' => $ids, 'created' => count($ids)];
    }

    public function update(int $id, array $d, array $actor): void
    {
        $m = DB::table('sm_meetings')->where('id', $id)->whereNull('deleted_at')->first();
        if (! $m) {
            throw $this->bad('id', 'Không tìm thấy cuộc họp.');
        }
        if (in_array($m->status, ['completed', 'cancelled'], true) && isset($d['starts_at'])) {
            throw $this->bad('starts_at', 'Cuộc họp đã kết thúc hoặc đã hủy – không đổi được thời gian.');
        }

        $d['starts_at'] = $d['starts_at'] ?? $m->starts_at;
        $d['ends_at'] = $d['ends_at'] ?? $m->ends_at;
        $d['room_id'] = array_key_exists('room_id', $d) ? $d['room_id'] : $m->room_id;
        [$s, $e] = $this->normalize($d);

        if (isset($d['attendees'])) {
            $attForCheck = $d['attendees'];
        } else {
            $attForCheck = DB::table('sm_meeting_attendees')->where('meeting_id', $id)->get(['staff_id'])->map(fn ($a) => (array) $a)->all();
        }
        $timeOrRoomChanged = $s->ne(Carbon::parse($m->starts_at)) || $e->ne(Carbon::parse($m->ends_at)) || (int) $d['room_id'] !== (int) $m->room_id || isset($d['attendees']);
        if (empty($d['force']) && $timeOrRoomChanged && in_array($m->status, ['scheduled', 'ongoing'], true)) {
            $c = $this->conflicts(['starts_at' => $s, 'ends_at' => $e, 'room_id' => $d['room_id'], 'attendees' => $attForCheck], $id);
            if ($c['has']) {
                throw $this->bad('starts_at', $this->conflictMessage($c));
            }
        }

        $upd = ['starts_at' => $s, 'ends_at' => $e, 'updated_at' => now()];
        foreach (self::FIELDS as $f) {
            if (array_key_exists($f, $d)) {
                $upd[$f] = $d[$f] === '' ? null : $d[$f];
            }
        }
        $upd['room_id'] = $d['room_id'] ?: null;
        $upd['room_name'] = $this->roomName($upd['room_id'] ? (int) $upd['room_id'] : null);

        DB::transaction(function () use ($id, $upd, $d, $actor) {
            DB::table('sm_meetings')->where('id', $id)->update($upd);
            if (isset($d['attendees'])) {
                $this->putAttendees($id, $d['attendees'], true);
            }
            if (isset($d['agenda'])) {
                $this->putAgenda($id, $d['agenda'], true);
            }
            $this->log($id, 'update', 'Cập nhật thông tin cuộc họp', $actor);
        });
    }

    public function destroy(int $id, array $actor): void
    {
        $m = DB::table('sm_meetings')->where('id', $id)->whereNull('deleted_at')->first();
        if (! $m) {
            throw $this->bad('id', 'Không tìm thấy cuộc họp.');
        }
        DB::table('sm_meetings')->where('id', $id)->update(['deleted_at' => now()]);
        $this->log($id, 'delete', 'Xóa cuộc họp ' . $m->code, $actor);
    }

    public function duplicate(int $id, string $startsAt, array $actor): int
    {
        $src = $this->show($id);
        $s = Carbon::parse($startsAt);
        $len = Carbon::parse($src['starts_at'])->diffInMinutes(Carbon::parse($src['ends_at']));
        $new = $this->store([
            'title' => $src['title'], 'type' => $src['type'], 'priority' => $src['priority'], 'mode' => $src['mode'], 'location' => $src['location'],
            'room_id' => $src['room_id'], 'online_url' => $src['online_url'], 'department' => $src['department'], 'plan_id' => $src['plan_id'],
            'chair_name' => $src['chair_name'], 'secretary_name' => $src['secretary_name'], 'description' => $src['description'], 'remind_minutes' => $src['remind_minutes'],
            'starts_at' => $s, 'ends_at' => $s->copy()->addMinutes($len), 'force' => true,
            'attendees' => array_map(fn ($a) => ['staff_id' => $a['staff_id'], 'name' => $a['name'], 'position' => $a['position'], 'role' => $a['role']], $src['attendees']),
            'agenda' => array_map(fn ($a) => ['title' => $a['title'], 'presenter' => $a['presenter'], 'duration_min' => $a['duration_min'], 'note' => $a['note']], $src['agenda']),
        ], $actor);
        $this->log($new['id'], 'create', 'Nhân bản từ ' . $src['code'], $actor);

        return $new['id'];
    }

    /* ===================== trạng thái ===================== */

    public function transition(int $id, string $to, ?string $note, array $actor): void
    {
        $m = DB::table('sm_meetings')->where('id', $id)->whereNull('deleted_at')->first();
        if (! $m) {
            throw $this->bad('id', 'Không tìm thấy cuộc họp.');
        }
        if (! in_array($to, $this->cfg('transitions')[$m->status] ?? [], true)) {
            throw $this->bad('to', 'Không thể chuyển từ "' . $this->cfg('statuses')[$m->status] . '" sang "' . ($this->cfg('statuses')[$to] ?? $to) . '".');
        }
        if (in_array($to, ['postponed', 'cancelled'], true) && trim((string) $note) === '') {
            throw $this->bad('note', 'Vui lòng nhập lý do ' . ($to === 'cancelled' ? 'hủy' : 'hoãn') . ' họp.');
        }

        $upd = ['status' => $to, 'updated_at' => now()];
        if ($to === 'completed') {
            $upd['completed_at'] = now();
        }
        if (in_array($to, ['postponed', 'cancelled'], true)) {
            $upd['cancel_reason'] = mb_substr((string) $note, 0, 500);
        }
        if ($to === 'scheduled') {
            $upd['cancel_reason'] = null;
        }
        DB::table('sm_meetings')->where('id', $id)->update($upd);
        $this->log($id, 'status', 'Chuyển trạng thái: ' . $this->cfg('statuses')[$m->status] . ' → ' . $this->cfg('statuses')[$to] . ($note ? " ({$note})" : ''), $actor);

        if (in_array($to, ['postponed', 'cancelled'], true)) {
            $this->notify($id, ($to === 'cancelled' ? 'HỦY HỌP' : 'HOÃN HỌP') . ': ' . $m->title . '. Lý do: ' . $note, $actor);
        }
    }

    public function reschedule(int $id, string $startsAt, string $endsAt, ?string $reason, bool $force, array $actor): void
    {
        $m = DB::table('sm_meetings')->where('id', $id)->whereNull('deleted_at')->first();
        if (! $m || $m->status === 'completed') {
            throw $this->bad('id', 'Không đổi lịch được cuộc họp này.');
        }
        [$s, $e] = $this->normalize(['starts_at' => $startsAt, 'ends_at' => $endsAt]);
        if (! $force) {
            $att = DB::table('sm_meeting_attendees')->where('meeting_id', $id)->get(['staff_id'])->map(fn ($a) => (array) $a)->all();
            $c = $this->conflicts(['starts_at' => $s, 'ends_at' => $e, 'room_id' => $m->room_id, 'attendees' => $att], $id);
            if ($c['has']) {
                throw $this->bad('starts_at', $this->conflictMessage($c));
            }
        }
        DB::table('sm_meetings')->where('id', $id)->update(['starts_at' => $s, 'ends_at' => $e, 'status' => 'scheduled', 'cancel_reason' => null, 'updated_at' => now()]);
        DB::table('sm_meeting_attendees')->where('meeting_id', $id)->update(['rsvp' => 'pending']);
        $this->log($id, 'reschedule', 'Dời lịch sang ' . $s->format('H:i d/m/Y') . ($reason ? " – {$reason}" : ''), $actor);
        $this->notify($id, 'ĐỔI LỊCH HỌP: "' . $m->title . '" chuyển sang ' . $s->format('H:i') . ' ngày ' . $s->format('d/m/Y') . ($reason ? ". Lý do: {$reason}" : ''), $actor);
    }

    /* ===================== người dự ===================== */

    private function putAttendees(int $mid, array $list, bool $replace = false): void
    {
        $old = $replace ? DB::table('sm_meeting_attendees')->where('meeting_id', $mid)->get() : collect();
        if ($replace) {
            DB::table('sm_meeting_attendees')->where('meeting_id', $mid)->delete();
        }
        $seen = [];
        foreach ($list as $a) {
            $name = trim((string) ($a['name'] ?? ''));
            if ($name === '') {
                continue;
            }
            $sid = ! empty($a['staff_id']) ? (int) $a['staff_id'] : null;
            $key = $sid ?: mb_strtolower($name);
            if (isset($seen[$key])) {
                continue;
            }
            $seen[$key] = 1;
            $prev = $old->first(fn ($o) => $sid ? (int) $o->staff_id === $sid : mb_strtolower($o->name) === mb_strtolower($name));
            DB::table('sm_meeting_attendees')->insert([
                'meeting_id' => $mid, 'staff_id' => $sid, 'name' => mb_substr($name, 0, 120), 'position' => $a['position'] ?? null,
                'role' => array_key_exists($a['role'] ?? 'member', $this->cfg('attendee_roles')) ? ($a['role'] ?? 'member') : 'member',
                'rsvp' => $prev->rsvp ?? 'pending', 'attendance' => $prev->attendance ?? 'unknown', 'checked_in_at' => $prev->checked_in_at ?? null,
                'note' => $prev->note ?? null, 'created_at' => now(), 'updated_at' => now(),
            ]);
        }
    }

    public function addAttendee(int $mid, array $d, array $actor): int
    {
        $this->mustExist($mid);
        $name = trim((string) ($d['name'] ?? ''));
        if ($name === '') {
            throw $this->bad('name', 'Vui lòng nhập tên người dự.');
        }
        if (! empty($d['staff_id']) && DB::table('sm_meeting_attendees')->where('meeting_id', $mid)->where('staff_id', $d['staff_id'])->exists()) {
            throw $this->bad('staff_id', 'Người này đã có trong danh sách.');
        }
        $id = DB::table('sm_meeting_attendees')->insertGetId([
            'meeting_id' => $mid, 'staff_id' => $d['staff_id'] ?? null, 'name' => mb_substr($name, 0, 120), 'position' => $d['position'] ?? null,
            'role' => $d['role'] ?? 'member', 'created_at' => now(), 'updated_at' => now(),
        ]);
        $this->log($mid, 'attendee', 'Thêm người dự: ' . $name, $actor);

        return $id;
    }

    public function updateAttendee(int $aid, array $d, array $actor): void
    {
        $a = DB::table('sm_meeting_attendees')->where('id', $aid)->first();
        if (! $a) {
            throw $this->bad('id', 'Không tìm thấy người dự.');
        }
        $upd = array_intersect_key($d, array_flip(['role', 'rsvp', 'attendance', 'note', 'position']));
        if (isset($upd['attendance']) && in_array($upd['attendance'], ['present', 'late'], true) && ! $a->checked_in_at) {
            $upd['checked_in_at'] = now();
        }
        if ($upd) {
            $upd['updated_at'] = now();
            DB::table('sm_meeting_attendees')->where('id', $aid)->update($upd);
        }
    }

    public function deleteAttendee(int $aid, array $actor): void
    {
        $a = DB::table('sm_meeting_attendees')->where('id', $aid)->first();
        if ($a) {
            DB::table('sm_meeting_attendees')->where('id', $aid)->delete();
            $this->log((int) $a->meeting_id, 'attendee', 'Bỏ người dự: ' . $a->name, $actor);
        }
    }

    /** Điểm danh nhanh: items = [{id, attendance}] hoặc all = present */
    public function bulkAttendance(int $mid, array $d, array $actor): int
    {
        $this->mustExist($mid);
        $valid = array_keys($this->cfg('attendance'));
        $n = 0;
        if (! empty($d['all']) && in_array($d['all'], $valid, true)) {
            $n = DB::table('sm_meeting_attendees')->where('meeting_id', $mid)->update(['attendance' => $d['all'], 'checked_in_at' => in_array($d['all'], ['present', 'late']) ? now() : null, 'updated_at' => now()]);
        }
        foreach ($d['items'] ?? [] as $it) {
            if (in_array($it['attendance'] ?? '', $valid, true)) {
                $this->updateAttendee((int) $it['id'], ['attendance' => $it['attendance']], $actor);
                $n++;
            }
        }
        $this->log($mid, 'attendance', "Điểm danh {$n} người", $actor);

        return $n;
    }

    /* ===================== chương trình họp ===================== */

    private function putAgenda(int $mid, array $items, bool $replace = false): void
    {
        if ($replace) {
            DB::table('sm_meeting_agenda_items')->where('meeting_id', $mid)->delete();
        }
        $pos = 0;
        foreach ($items as $it) {
            $title = trim((string) ($it['title'] ?? ''));
            if ($title === '') {
                continue;
            }
            DB::table('sm_meeting_agenda_items')->insert([
                'meeting_id' => $mid, 'position' => $pos++, 'title' => mb_substr($title, 0, 255), 'presenter' => $it['presenter'] ?? null,
                'duration_min' => max(1, min(600, (int) ($it['duration_min'] ?? 15))), 'note' => $it['note'] ?? null,
                'status' => ($it['status'] ?? 'todo') === 'done' ? 'done' : 'todo', 'created_at' => now(), 'updated_at' => now(),
            ]);
        }
    }

    public function addAgenda(int $mid, array $d, array $actor): int
    {
        $this->mustExist($mid);
        $pos = (int) DB::table('sm_meeting_agenda_items')->where('meeting_id', $mid)->max('position') + 1;
        $id = DB::table('sm_meeting_agenda_items')->insertGetId([
            'meeting_id' => $mid, 'position' => $pos, 'title' => $d['title'], 'presenter' => $d['presenter'] ?? null,
            'duration_min' => (int) ($d['duration_min'] ?? 15), 'note' => $d['note'] ?? null, 'created_at' => now(), 'updated_at' => now(),
        ]);
        $this->log($mid, 'agenda', 'Thêm nội dung: ' . $d['title'], $actor);

        return $id;
    }

    public function updateAgenda(int $aid, array $d): void
    {
        $upd = array_intersect_key($d, array_flip(['title', 'presenter', 'duration_min', 'note', 'status', 'position']));
        if ($upd) {
            DB::table('sm_meeting_agenda_items')->where('id', $aid)->update($upd + ['updated_at' => now()]);
        }
    }

    public function deleteAgenda(int $aid): void
    {
        DB::table('sm_meeting_agenda_items')->where('id', $aid)->delete();
    }

    /* ===================== biên bản ===================== */

    public function saveMinutes(int $mid, array $d, array $actor): void
    {
        $m = $this->mustExist($mid);
        $status = $d['minutes_status'] ?? ($m->minutes_status === 'none' ? 'draft' : $m->minutes_status);
        DB::table('sm_meetings')->where('id', $mid)->update([
            'minutes' => $d['minutes'] ?? $m->minutes, 'conclusion' => $d['conclusion'] ?? $m->conclusion, 'minutes_status' => $status, 'updated_at' => now(),
        ]);
        $this->log($mid, 'minutes', $status === 'final' ? 'Chốt biên bản họp' : 'Lưu biên bản (nháp)', $actor);
    }

    /* ===================== nhiệm vụ sau họp ===================== */

    public function listActions(array $f): array
    {
        $q = DB::table('sm_meeting_actions as x')->join('sm_meetings as m', 'm.id', '=', 'x.meeting_id')->whereNull('m.deleted_at');
        if (! empty($f['status'])) {
            $q->where('x.status', $f['status']);
        } else {
            $q->where('x.status', '<>', 'done');
        }
        if (! empty($f['overdue'])) {
            $q->whereNotNull('x.due_date')->where('x.due_date', '<', Carbon::today());
        }
        if (! empty($f['assignee_id'])) {
            $q->where('x.assignee_id', (int) $f['assignee_id']);
        }

        return $q->orderByRaw('x.due_date IS NULL')->orderBy('x.due_date')->limit(300)
            ->get(['x.*', 'm.title as meeting_title', 'm.code as meeting_code', 'm.starts_at as meeting_at'])->map(fn ($r) => (array) $r)->all();
    }

    public function addAction(int $mid, array $d, array $actor): int
    {
        $this->mustExist($mid);
        $id = DB::table('sm_meeting_actions')->insertGetId([
            'meeting_id' => $mid, 'title' => $d['title'], 'assignee_id' => $d['assignee_id'] ?? null, 'assignee_name' => $d['assignee_name'] ?? null,
            'due_date' => $d['due_date'] ?? null, 'priority' => $d['priority'] ?? 'normal', 'note' => $d['note'] ?? null, 'created_at' => now(), 'updated_at' => now(),
        ]);
        $this->log($mid, 'action', 'Giao nhiệm vụ: ' . $d['title'] . (! empty($d['assignee_name']) ? ' → ' . $d['assignee_name'] : ''), $actor);

        return $id;
    }

    public function updateAction(int $aid, array $d, array $actor): void
    {
        $a = DB::table('sm_meeting_actions')->where('id', $aid)->first();
        if (! $a) {
            throw $this->bad('id', 'Không tìm thấy nhiệm vụ.');
        }
        $upd = array_intersect_key($d, array_flip(['title', 'assignee_id', 'assignee_name', 'due_date', 'priority', 'status', 'note']));
        if (isset($upd['status'])) {
            $upd['completed_at'] = $upd['status'] === 'done' ? now() : null;
        }
        if ($upd) {
            DB::table('sm_meeting_actions')->where('id', $aid)->update($upd + ['updated_at' => now()]);
            if (isset($upd['status']) && $upd['status'] !== $a->status) {
                $this->log((int) $a->meeting_id, 'action', 'Nhiệm vụ "' . $a->title . '" → ' . $this->cfg('action_statuses')[$upd['status']], $actor);
            }
        }
    }

    public function deleteAction(int $aid): void
    {
        DB::table('sm_meeting_actions')->where('id', $aid)->delete();
    }

    /* ===================== thông báo / ghi chú ===================== */

    /** Gửi thông báo họp vào Trung tâm thông báo (sm_notifications, đối tượng: nhân sự). */
    public function notify(int $mid, ?string $message, array $actor, bool $silentIfMissing = false): void
    {
        $m = DB::table('sm_meetings')->where('id', $mid)->first();
        if (! $m || ! Schema::hasTable('sm_notifications')) {
            if ($silentIfMissing) {
                return;
            }
            throw $this->bad('id', 'Không gửi được thông báo.');
        }
        $s = Carbon::parse($m->starts_at);
        $body = $message ?: 'Mời họp: ' . $m->title . "\nThời gian: " . $s->format('H:i') . '–' . Carbon::parse($m->ends_at)->format('H:i') . ' ngày ' . $s->format('d/m/Y')
            . "\nĐịa điểm: " . ($m->room_name ?: ($m->location ?: ($m->online_url ? 'Trực tuyến' : 'Sẽ thông báo sau'))) . ($m->chair_name ? "\nChủ trì: {$m->chair_name}" : '');
        DB::table('sm_notifications')->insert([
            'title' => mb_substr(($message ? '' : 'Mời họp: ') . $m->title, 0, 255), 'body' => $body, 'type' => 'meeting',
            'priority' => in_array($m->priority, ['high', 'urgent'], true) ? 'high' : 'normal', 'audience' => 'staff',
            'sender_id' => $actor['id'] ?? null, 'sender_name' => $actor['name'] ?? 'Ban Giám hiệu', 'created_at' => now(),
        ]);
        $this->log($mid, 'notify', 'Đã gửi thông báo cho người dự', $actor);
    }

    public function note(int $mid, string $body, array $actor): void
    {
        $this->mustExist($mid);
        $this->log($mid, 'note', $body, $actor);
    }

    private function mustExist(int $id): object
    {
        $m = DB::table('sm_meetings')->where('id', $id)->whereNull('deleted_at')->first();
        if (! $m) {
            throw $this->bad('id', 'Không tìm thấy cuộc họp.');
        }

        return $m;
    }
}
