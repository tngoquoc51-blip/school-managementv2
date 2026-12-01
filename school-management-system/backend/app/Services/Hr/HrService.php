<?php

namespace App\Services\Hr;

use Carbon\Carbon;
use Illuminate\Support\Collection;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;
use Illuminate\Validation\ValidationException;

/**
 * Nghiệp vụ Nhân sự (BGH): hồ sơ, danh bạ, tổ chuyên môn, hợp đồng, nghỉ phép (+ gợi ý dạy thay), chứng chỉ,
 * đánh giá – xếp loại, khen thưởng – kỷ luật, giờ dạy theo phân công, thống kê & cảnh báo.
 * Dữ liệu gốc được ĐỒNG BỘ từ sm_teachers / teacher_profiles / sm_staff_accounts / sm_subject_groups (idempotent).
 * $actor = ['id' => ?int, 'name' => string].
 */
class HrService
{
    private static bool $ready = false;

    private const TABLES = ['hr_employees', 'hr_contracts', 'hr_leaves', 'hr_certificates', 'hr_evaluations', 'hr_records', 'hr_activities'];

    public function __construct()
    {
        self::ensureSchema();
    }

    /** Tự tạo bảng nếu chưa có; lần đầu (chưa có nhân sự) tự đồng bộ từ dữ liệu giáo viên / tài khoản có sẵn. */
    public static function ensureSchema(): void
    {
        if (self::$ready) {
            return;
        }
        foreach (self::TABLES as $t) {
            if (! Schema::hasTable($t)) {
                (require database_path('migrations/2026_11_23_000001_create_hr_tables.php'))->up();
                break;
            }
        }
        self::$ready = true;
        if (! DB::table('hr_employees')->exists()) {
            try {
                (new self())->sync(['id' => null, 'name' => 'Hệ thống'], true);
            } catch (\Throwable $e) {
                report($e);
            }
        }
    }

    private function bad(string $field, string $message): ValidationException
    {
        return ValidationException::withMessages([$field => [$message]]);
    }

    private function cfg(string $k)
    {
        return config("school_hr.$k");
    }

    private function d($v): ?string
    {
        return $v ? Carbon::parse($v)->format('Y-m-d') : null;
    }

    public function log(?int $empId, string $type, string $message, array $actor): void
    {
        DB::table('hr_activities')->insert([
            'employee_id' => $empId, 'type' => $type, 'message' => mb_substr($message, 0, 500),
            'user_id' => $actor['id'] ?? null, 'user_name' => $actor['name'] ?? 'Hệ thống', 'created_at' => now(),
        ]);
    }

    private function emp(int $id): object
    {
        $e = DB::table('hr_employees')->where('id', $id)->whereNull('deleted_at')->first();
        if (! $e) {
            throw $this->bad('id', 'Không tìm thấy nhân sự.');
        }

        return $e;
    }

    /* ===================== đồng bộ từ hệ thống ===================== */

    public function sync(array $actor, bool $silent = false): array
    {
        $created = 0;
        $linked = 0;
        $has = fn (string $t) => Schema::hasTable($t);

        if ($has('sm_teachers')) {
            $groups = $has('sm_subject_groups') ? DB::table('sm_subject_groups')->get()->keyBy('id') : collect();
            $subjects = $has('sm_subjects') ? DB::table('sm_subjects')->get(['id', 'name', 'group_id'])->keyBy('id') : collect();
            $heads = $groups->pluck('head_teacher_id')->filter()->map(fn ($x) => (int) $x)->all();
            $homeroom = $has('sm_classes') ? DB::table('sm_classes')->whereNotNull('homeroom_teacher_id')->pluck('homeroom_teacher_id')->map(fn ($x) => (int) $x)->unique()->all() : [];
            $accounts = $has('sm_staff_accounts') ? DB::table('sm_staff_accounts')->whereNotNull('teacher_id')->orderBy('id')->get(['id', 'teacher_id'])->groupBy('teacher_id')->map(fn ($g) => (int) $g->first()->id) : collect();
            $profiles = $has('teacher_profiles') ? DB::table('teacher_profiles')->get()->keyBy('teacher_id') : collect();
            $existing = DB::table('hr_employees')->whereNotNull('teacher_id')->pluck('id', 'teacher_id');

            foreach (DB::table('sm_teachers')->orderBy('id')->get() as $t) {
                $tid = (int) $t->id;
                if (isset($existing[$tid])) {
                    if (isset($accounts[$tid])) {
                        $linked += DB::table('hr_employees')->where('id', $existing[$tid])->whereNull('staff_id')->update(['staff_id' => $accounts[$tid]]);
                    }
                    continue;
                }
                $p = $profiles[$tid] ?? null;
                $sub = $subjects[$t->main_subject_id] ?? null;
                $grp = $sub && $sub->group_id ? ($groups[$sub->group_id] ?? null) : null;
                $position = $p->job_title ?? null ?: (in_array($tid, $heads, true) ? 'Tổ trưởng chuyên môn' : (in_array($tid, $homeroom, true) ? 'Giáo viên chủ nhiệm' : 'Giáo viên bộ môn'));
                $id = DB::table('hr_employees')->insertGetId([
                    'code' => $t->code, 'full_name' => $t->full_name, 'gender' => $this->gender($p->gender ?? null ?: $t->gender),
                    'birth_date' => $p->birth_date ?? null, 'id_number' => $p->id_number ?? null, 'phone' => $p->phone ?? null, 'email' => $p->email ?? null,
                    'address' => $p->address ?? null, 'hometown' => $p->hometown ?? null, 'ethnicity' => $p->ethnicity ?? null, 'religion' => $p->religion ?? null,
                    'teacher_id' => $tid, 'staff_id' => $accounts[$tid] ?? null, 'category' => 'teacher', 'position' => $position,
                    'department' => ($p->department ?? null) ?: ($grp->name ?? null), 'subject_name' => $sub->name ?? null,
                    'employment_type' => 'permanent', 'status' => 'working', 'joined_at' => ($p->joined_at ?? null) ?: Carbon::parse($t->created_at)->toDateString(),
                    'career_start_year' => $p->career_start_year ?? null, 'degree_level' => $p->degree_level ?? null, 'major' => $p->major ?? null,
                    'emergency_contact_name' => $p->emergency_contact_name ?? null, 'emergency_contact_phone' => $p->emergency_contact_phone ?? null,
                    'emergency_contact_relation' => $p->emergency_contact_relation ?? null, 'created_at' => now(), 'updated_at' => now(),
                ]);
                $created++;
                $this->log($id, 'create', 'Đồng bộ hồ sơ từ danh sách giáo viên', $actor);
            }
        }

        if ($has('sm_staff_accounts')) {
            $seen = DB::table('hr_employees')->whereNotNull('staff_id')->pluck('staff_id')->map(fn ($x) => (int) $x)->all();
            $uniq = [];
            foreach (DB::table('sm_staff_accounts')->whereNull('teacher_id')->orderBy('id')->get() as $a) {
                $key = $a->role . '|' . mb_strtolower($a->full_name);
                $uniq[$key] ??= $a;
            }
            foreach ($uniq as $a) {
                if (in_array((int) $a->id, $seen, true)) {
                    continue;
                }
                $role = $a->role;
                $isPrincipal = $role === 'principal';
                $deputy = $isPrincipal && (bool) preg_match('/pho|phó/i', $a->username);
                $category = $isPrincipal ? 'bgh' : ($role === 'super_admin' ? 'support' : 'office');
                DB::table('hr_employees')->insert([
                    'code' => 'NV' . sprintf('%04d', $a->id), 'full_name' => $a->full_name, 'staff_id' => $a->id, 'category' => $category,
                    'position' => $isPrincipal ? ($deputy ? 'Phó hiệu trưởng' : 'Hiệu trưởng') : (config('school_hr.role_position')[$role] ?? 'Nhân viên'),
                    'department' => $category === 'bgh' ? 'Ban Giám hiệu' : ($category === 'office' ? 'Văn phòng' : 'Quản trị hệ thống'),
                    'employment_type' => 'permanent', 'status' => 'working', 'joined_at' => Carbon::parse($a->created_at)->toDateString(), 'created_at' => now(), 'updated_at' => now(),
                ]);
                $created++;
            }
        }

        if (! $silent) {
            $this->log(null, 'sync', "Đồng bộ nhân sự: thêm {$created}, liên kết tài khoản {$linked}", $actor);
        }

        return ['created' => $created, 'linked' => $linked, 'total' => DB::table('hr_employees')->whereNull('deleted_at')->count()];
    }

    private function gender($v): ?string
    {
        $x = mb_strtolower(trim((string) $v));

        return in_array($x, ['nam', 'male', 'm'], true) ? 'Nam' : (in_array($x, ['nữ', 'nu', 'female', 'f'], true) ? 'Nữ' : null);
    }

    /* ===================== tùy chọn ===================== */

    public function options(): array
    {
        $depts = collect(Schema::hasTable('sm_subject_groups') ? DB::table('sm_subject_groups')->orderBy('id')->pluck('name') : [])
            ->merge(['Ban Giám hiệu', 'Văn phòng', 'Quản trị hệ thống', 'Thư viện – Thiết bị', 'Bảo vệ – Phục vụ'])
            ->merge(DB::table('hr_employees')->whereNotNull('department')->distinct()->pluck('department'))->filter()->unique()->values()->all();

        $years = Schema::hasTable('sm_school_years') ? DB::table('sm_school_years')->orderByDesc('id')->get(['label', 'is_current']) : collect();
        $norm = fn ($l) => preg_replace('/\s*[–-]\s*/u', '-', $l);
        $current = $years->firstWhere('is_current', 1);
        $now = Carbon::now();
        $y = $now->month >= 8 ? $now->year : $now->year - 1;

        return [
            'categories' => $this->cfg('categories'), 'employment_types' => $this->cfg('employment_types'), 'statuses' => $this->cfg('statuses'),
            'degree_levels' => $this->cfg('degree_levels'), 'positions' => $this->cfg('positions'), 'contract_types' => $this->cfg('contract_types'),
            'contract_statuses' => $this->cfg('contract_statuses'), 'leave_types' => $this->cfg('leave_types'), 'leave_statuses' => $this->cfg('leave_statuses'),
            'cert_types' => $this->cfg('cert_types'), 'terms' => $this->cfg('terms'), 'ratings' => $this->cfg('ratings'), 'rating_thresholds' => $this->cfg('rating_thresholds'),
            'record_kinds' => $this->cfg('record_kinds'), 'record_levels' => $this->cfg('record_levels'), 'periods' => $this->cfg('periods'),
            'annual_leave_days' => $this->cfg('annual_leave_days'), 'departments' => $depts,
            'subjects' => Schema::hasTable('sm_subjects') ? DB::table('sm_subjects')->orderBy('sort_order')->pluck('name')->all() : [],
            'school_years' => $years->map(fn ($r) => $norm($r->label))->values()->all(),
            'school_year' => $current ? $norm($current->label) : ($y . '-' . ($y + 1)),
        ];
    }

    /* ===================== danh sách ===================== */

    private function expireContracts(): void
    {
        DB::table('hr_contracts')->where('status', 'active')->whereNotNull('end_date')->where('end_date', '<', Carbon::today())->update(['status' => 'expired', 'updated_at' => now()]);
    }

    private function onLeaveIds(?Carbon $day = null): array
    {
        $d = ($day ?? Carbon::today())->toDateString();

        return DB::table('hr_leaves')->where('status', 'approved')->where('from_date', '<=', $d)->where('to_date', '>=', $d)->pluck('employee_id')->map(fn ($x) => (int) $x)->unique()->all();
    }

    public function list(array $f): array
    {
        $this->expireContracts();
        $q = DB::table('hr_employees as e')->whereNull('e.deleted_at');

        if (! empty($f['q'])) {
            $k = '%' . trim($f['q']) . '%';
            $q->where(fn ($w) => $w->where('e.full_name', 'like', $k)->orWhere('e.code', 'like', $k)->orWhere('e.phone', 'like', $k)->orWhere('e.email', 'like', $k)->orWhere('e.position', 'like', $k)->orWhere('e.subject_name', 'like', $k));
        }
        foreach (['category', 'department', 'employment_type', 'gender', 'degree_level', 'status'] as $c) {
            if (! empty($f[$c])) {
                $q->where("e.$c", $f[$c]);
            }
        }
        if (empty($f['status']) && empty($f['include_left'])) {
            $q->whereIn('e.status', ['working', 'leave_long']);
        }

        $today = Carbon::today()->toDateString();
        switch ($f['flag'] ?? '') {
            case 'on_leave': $q->whereIn('e.id', fn ($s) => $s->select('employee_id')->from('hr_leaves')->where('status', 'approved')->where('from_date', '<=', $today)->where('to_date', '>=', $today)); break;
            case 'contract_expiring': $q->whereIn('e.id', fn ($s) => $s->select('employee_id')->from('hr_contracts')->where('status', 'active')->whereNotNull('end_date')->whereBetween('end_date', [$today, Carbon::today()->addDays((int) $this->cfg('alerts')['contract_days'])->toDateString()])); break;
            case 'no_contract': $q->whereNotIn('e.id', fn ($s) => $s->select('employee_id')->from('hr_contracts')->where('status', 'active')); break;
            case 'incomplete':
                $q->where(function ($w) {
                    foreach ($this->cfg('profile_fields') as $col) {
                        $w->orWhereRaw("COALESCE(e.`$col`, '') = ''");
                    }
                });
                break;
            case 'has_pending_leave': $q->whereIn('e.id', fn ($s) => $s->select('employee_id')->from('hr_leaves')->where('status', 'pending')); break;
        }

        $summary = [
            'total' => (clone $q)->count(),
            'by_category' => (clone $q)->selectRaw('e.category, COUNT(*) c')->groupBy('e.category')->pluck('c', 'category'),
        ];

        switch ($f['sort'] ?? 'name') {
            case 'code': $q->orderBy('e.code'); break;
            case 'joined': $q->orderBy('e.joined_at'); break;
            case 'joined_desc': $q->orderByDesc('e.joined_at'); break;
            default: $q->orderByRaw("SUBSTRING_INDEX(e.full_name, ' ', -1)")->orderBy('e.full_name');
        }

        if (! empty($f['all'])) {
            $rows = $q->limit(1000)->get();
            $page = 1; $last = 1;
        } else {
            $per = max(1, min(100, (int) ($f['per_page'] ?? 24)));
            $page = max(1, (int) ($f['page'] ?? 1));
            $last = max(1, (int) ceil($summary['total'] / $per));
            $rows = $q->forPage($page, $per)->get();
        }

        return ['rows' => $this->enrich($rows), 'meta' => ['current_page' => $page, 'last_page' => $last, 'total' => $summary['total'], 'by_category' => $summary['by_category']]];
    }

    private function completeness(object $e): int
    {
        $fields = $this->cfg('profile_fields');
        $n = 0;
        foreach ($fields as $k) {
            if (trim((string) ($e->$k ?? '')) !== '') {
                $n++;
            }
        }

        return (int) round(100 * $n / max(1, count($fields)));
    }

    private function retireDate(?string $birth, ?string $gender): ?string
    {
        if (! $birth || ! $gender) {
            return null;
        }
        $b = Carbon::parse($birth);
        for ($y = $b->year + 55; $y <= $b->year + 70; $y++) {
            $months = $gender === 'Nam' ? min(744, 720 + 3 * max(0, $y - 2020)) : min(720, 660 + 4 * max(0, $y - 2020));
            $date = $b->copy()->addMonths($months);
            if ($date->year <= $y) {
                return $date->toDateString();
            }
        }

        return null;
    }

    private function enrich(Collection $rows): array
    {
        if ($rows->isEmpty()) {
            return [];
        }
        $ids = $rows->pluck('id')->all();
        $contracts = DB::table('hr_contracts')->whereIn('employee_id', $ids)->where('status', 'active')->orderByDesc('start_date')->get()->groupBy('employee_id')->map(fn ($g) => $g->first());
        $leaveNow = array_flip($this->onLeaveIds());
        $pending = DB::table('hr_leaves')->whereIn('employee_id', $ids)->where('status', 'pending')->selectRaw('employee_id, COUNT(*) c')->groupBy('employee_id')->pluck('c', 'employee_id');
        $now = Carbon::now();

        return $rows->map(function ($e) use ($contracts, $leaveNow, $pending, $now) {
            $c = $contracts[$e->id] ?? null;
            $birth = $e->birth_date ? Carbon::parse($e->birth_date) : null;
            $joined = $e->joined_at ? Carbon::parse($e->joined_at) : null;

            return [
                'id' => (int) $e->id, 'code' => $e->code, 'full_name' => $e->full_name, 'gender' => $e->gender, 'birth_date' => $e->birth_date, 'age' => $birth ? $birth->diffInYears($now) : null,
                'phone' => $e->phone, 'email' => $e->email, 'category' => $e->category, 'position' => $e->position, 'department' => $e->department, 'subject_name' => $e->subject_name,
                'employment_type' => $e->employment_type, 'status' => $e->status, 'joined_at' => $e->joined_at, 'service_years' => $joined ? round($joined->diffInDays($now) / 365.25, 1) : null,
                'degree_level' => $e->degree_level, 'teacher_id' => $e->teacher_id ? (int) $e->teacher_id : null, 'staff_id' => $e->staff_id ? (int) $e->staff_id : null,
                'completeness' => $this->completeness($e), 'on_leave' => isset($leaveNow[$e->id]), 'pending_leaves' => (int) ($pending[$e->id] ?? 0),
                'contract' => $c ? ['id' => (int) $c->id, 'type' => $c->type, 'end_date' => $c->end_date, 'days_left' => $c->end_date ? (int) Carbon::today()->diffInDays(Carbon::parse($c->end_date), false) : null] : null,
            ];
        })->all();
    }

    /* ===================== chi tiết ===================== */

    public function show(int $id): array
    {
        $this->expireContracts();
        $e = $this->emp($id);
        $row = $this->enrich(collect([$e]))[0];
        foreach (['id_number', 'address', 'hometown', 'ethnicity', 'religion', 'career_start_year', 'major', 'salary_coef', 'salary_grade', 'emergency_contact_name', 'emergency_contact_phone', 'emergency_contact_relation', 'status_date', 'status_note', 'note'] as $k) {
            $row[$k] = $e->$k;
        }
        $row['retire_date'] = $this->retireDate($e->birth_date, $e->gender);

        $row['contracts'] = DB::table('hr_contracts')->where('employee_id', $id)->orderByDesc('start_date')->orderByDesc('id')->get()->map(fn ($c) => $this->contractRow($c))->all();
        $row['leaves'] = DB::table('hr_leaves')->where('employee_id', $id)->orderByDesc('from_date')->limit(60)->get()->map(fn ($x) => (array) $x)->all();
        $row['certificates'] = DB::table('hr_certificates')->where('employee_id', $id)->orderByDesc('issued_year')->orderByDesc('id')->get()->map(fn ($x) => (array) $x)->all();
        $row['evaluations'] = DB::table('hr_evaluations')->where('employee_id', $id)->orderByDesc('school_year')->orderByDesc('id')->get()->map(fn ($x) => (array) $x)->all();
        $row['records'] = DB::table('hr_records')->where('employee_id', $id)->orderByDesc('issued_date')->orderByDesc('id')->get()->map(fn ($x) => (array) $x)->all();
        $row['activities'] = DB::table('hr_activities')->where('employee_id', $id)->orderByDesc('id')->limit(60)->get()->map(fn ($x) => (array) $x)->all();

        $year = date('Y');
        $row['leave_balance'] = [
            'quota' => (int) $this->cfg('annual_leave_days'),
            'used' => (float) DB::table('hr_leaves')->where('employee_id', $id)->where('type', 'annual')->where('status', 'approved')->whereYear('from_date', $year)->sum('days'),
        ];

        $row['account'] = $e->staff_id && Schema::hasTable('sm_staff_accounts')
            ? DB::table('sm_staff_accounts')->where('id', $e->staff_id)->first(['username', 'role', 'status', 'last_login_at']) : null;
        $row['teaching'] = $e->teacher_id ? $this->teachingOf((int) $e->teacher_id, $e) : null;
        $row['meetings'] = $e->staff_id && Schema::hasTable('sm_meeting_attendees')
            ? DB::table('sm_meeting_attendees as a')->join('sm_meetings as m', 'm.id', '=', 'a.meeting_id')->whereNull('m.deleted_at')->where('a.staff_id', $e->staff_id)
                ->whereIn('m.status', ['scheduled', 'ongoing'])->where('m.ends_at', '>=', now())->orderBy('m.starts_at')->limit(5)
                ->get(['m.id', 'm.code', 'm.title', 'm.starts_at', 'm.room_name', 'm.location', 'a.rsvp'])->map(fn ($x) => (array) $x)->all() : [];
        $row['plans'] = Schema::hasTable('school_plans') ? DB::table('school_plans')->whereNull('deleted_at')->where('owner_name', $e->full_name)->whereIn('status', ['approved', 'running', 'paused'])
            ->limit(5)->get(['id', 'code', 'title', 'status', 'progress'])->map(fn ($x) => (array) $x)->all() : [];

        return $row;
    }

    private function contractRow(object $c): array
    {
        $a = (array) $c;
        $a['days_left'] = $c->status === 'active' && $c->end_date ? (int) Carbon::today()->diffInDays(Carbon::parse($c->end_date), false) : null;

        return $a;
    }

    private function currentYearId(): ?int
    {
        return Schema::hasTable('sm_school_years') ? (DB::table('sm_school_years')->where('is_current', 1)->value('id') ?: DB::table('sm_school_years')->max('id')) : null;
    }

    /** Phân công giảng dạy + giờ dạy / tuần so với định mức. */
    private function teachingOf(int $tid, object $e): array
    {
        $yid = $this->currentYearId();
        $rows = [];
        if (Schema::hasTable('sm_class_subjects')) {
            $q = DB::table('sm_class_subjects as cs')->join('sm_subjects as s', 's.id', '=', 'cs.subject_id')->join('sm_classes as c', 'c.id', '=', 'cs.class_id')->where('cs.teacher_id', $tid);
            if ($yid) {
                $q->where('c.school_year_id', $yid);
            }
            $rows = $q->orderBy('c.grade')->orderBy('c.name')->get(['c.id as class_id', 'c.name as class_name', 'c.grade', 's.name as subject', 's.periods_per_week as periods'])->map(fn ($r) => (array) $r)->all();
        }
        $homeroom = Schema::hasTable('sm_classes') ? DB::table('sm_classes')->where('homeroom_teacher_id', $tid)->when($yid, fn ($x) => $x->where('school_year_id', $yid))->pluck('name')->all() : [];
        $periods = array_sum(array_column($rows, 'periods'));
        $isHead = Schema::hasTable('sm_subject_groups') && DB::table('sm_subject_groups')->where('head_teacher_id', $tid)->exists();
        $cfg = $this->cfg('periods');
        $quota = $cfg['standard'] - ($homeroom ? $cfg['homeroom_reduce'] : 0) - ($isHead ? $cfg['head_reduce'] : 0);

        return ['assignments' => $rows, 'homeroom' => $homeroom, 'is_head' => $isHead, 'periods' => $periods, 'quota' => $quota, 'diff' => $periods - $quota, 'classes' => count(array_unique(array_column($rows, 'class_id')))];
    }

    /* ===================== tạo / sửa / xóa / trạng thái ===================== */

    private const FIELDS = ['full_name', 'gender', 'birth_date', 'id_number', 'phone', 'email', 'address', 'hometown', 'ethnicity', 'religion', 'category', 'position', 'department', 'subject_name', 'employment_type',
        'joined_at', 'career_start_year', 'degree_level', 'major', 'salary_coef', 'salary_grade', 'emergency_contact_name', 'emergency_contact_phone', 'emergency_contact_relation', 'note'];

    public function store(array $d, array $actor): int
    {
        $row = ['code' => 'TMP' . uniqid(), 'status' => 'working', 'created_at' => now(), 'updated_at' => now()];
        foreach (self::FIELDS as $f) {
            $row[$f] = ($d[$f] ?? null) === '' ? null : ($d[$f] ?? null);
        }
        $row['category'] = $row['category'] ?: 'teacher';
        $row['employment_type'] = $row['employment_type'] ?: 'permanent';
        $row['joined_at'] = $row['joined_at'] ?: Carbon::today()->toDateString();
        $custom = trim((string) ($d['code'] ?? ''));
        if ($custom !== '' && DB::table('hr_employees')->where('code', $custom)->exists()) {
            throw $this->bad('code', 'Mã nhân sự đã tồn tại.');
        }
        $id = DB::table('hr_employees')->insertGetId($row);
        DB::table('hr_employees')->where('id', $id)->update(['code' => $custom !== '' ? $custom : 'NV' . sprintf('%04d', $id)]);
        $this->log($id, 'create', 'Thêm hồ sơ nhân sự', $actor);

        return $id;
    }

    public function update(int $id, array $d, array $actor): void
    {
        $this->emp($id);
        $upd = ['updated_at' => now()];
        foreach (self::FIELDS as $f) {
            if (array_key_exists($f, $d)) {
                $upd[$f] = $d[$f] === '' ? null : $d[$f];
            }
        }
        if (isset($d['code']) && trim($d['code']) !== '') {
            if (DB::table('hr_employees')->where('code', $d['code'])->where('id', '<>', $id)->exists()) {
                throw $this->bad('code', 'Mã nhân sự đã tồn tại.');
            }
            $upd['code'] = $d['code'];
        }
        DB::table('hr_employees')->where('id', $id)->update($upd);
        $this->log($id, 'update', 'Cập nhật hồ sơ', $actor);
    }

    public function destroy(int $id, array $actor): void
    {
        $e = $this->emp($id);
        DB::table('hr_employees')->where('id', $id)->update(['deleted_at' => now()]);
        $this->log($id, 'delete', 'Xóa hồ sơ ' . $e->code, $actor);
    }

    public function setStatus(int $id, string $to, ?string $date, ?string $note, array $actor): void
    {
        $e = $this->emp($id);
        if (! array_key_exists($to, $this->cfg('statuses'))) {
            throw $this->bad('status', 'Trạng thái không hợp lệ.');
        }
        if (in_array($to, ['resigned', 'retired', 'leave_long'], true) && trim((string) $note) === '') {
            throw $this->bad('note', 'Vui lòng nhập lý do / quyết định.');
        }
        DB::table('hr_employees')->where('id', $id)->update(['status' => $to, 'status_date' => $date ?: Carbon::today()->toDateString(), 'status_note' => $note, 'updated_at' => now()]);
        if (in_array($to, ['resigned', 'retired'], true)) {
            DB::table('hr_contracts')->where('employee_id', $id)->where('status', 'active')->update(['status' => 'terminated', 'updated_at' => now()]);
        }
        $this->log($id, 'status', 'Chuyển trạng thái: ' . $this->cfg('statuses')[$e->status] . ' → ' . $this->cfg('statuses')[$to] . ($note ? " ({$note})" : ''), $actor);
    }

    public function note(int $id, string $body, array $actor): void
    {
        $this->emp($id);
        $this->log($id, 'note', $body, $actor);
    }

    /* ===================== tổ chuyên môn / giờ dạy ===================== */

    public function workload(): array
    {
        $yid = $this->currentYearId();
        $emps = DB::table('hr_employees')->whereNull('deleted_at')->where('category', 'teacher')->whereIn('status', ['working', 'leave_long'])->whereNotNull('teacher_id')->get();
        $agg = [];
        if (Schema::hasTable('sm_class_subjects')) {
            $q = DB::table('sm_class_subjects as cs')->join('sm_subjects as s', 's.id', '=', 'cs.subject_id')->join('sm_classes as c', 'c.id', '=', 'cs.class_id');
            if ($yid) {
                $q->where('c.school_year_id', $yid);
            }
            $agg = $q->selectRaw('cs.teacher_id, COUNT(DISTINCT cs.class_id) classes, SUM(s.periods_per_week) periods, GROUP_CONCAT(DISTINCT s.name ORDER BY s.name SEPARATOR ", ") subjects')->groupBy('cs.teacher_id')->get()->keyBy('teacher_id');
        }
        $home = Schema::hasTable('sm_classes') ? DB::table('sm_classes')->whereNotNull('homeroom_teacher_id')->when($yid, fn ($x) => $x->where('school_year_id', $yid))->selectRaw('homeroom_teacher_id, GROUP_CONCAT(name SEPARATOR ", ") names')->groupBy('homeroom_teacher_id')->pluck('names', 'homeroom_teacher_id') : collect();
        $heads = Schema::hasTable('sm_subject_groups') ? DB::table('sm_subject_groups')->pluck('head_teacher_id')->filter()->map(fn ($x) => (int) $x)->all() : [];
        $cfg = $this->cfg('periods');
        $leave = array_flip($this->onLeaveIds());

        $rows = $emps->map(function ($e) use ($agg, $home, $heads, $cfg, $leave) {
            $a = $agg[$e->teacher_id] ?? null;
            $periods = (int) ($a->periods ?? 0);
            $hr = $home[$e->teacher_id] ?? null;
            $isHead = in_array((int) $e->teacher_id, $heads, true);
            $quota = $cfg['standard'] - ($hr ? $cfg['homeroom_reduce'] : 0) - ($isHead ? $cfg['head_reduce'] : 0);
            $diff = $periods - $quota;

            return ['id' => (int) $e->id, 'code' => $e->code, 'full_name' => $e->full_name, 'department' => $e->department, 'subjects' => $a->subjects ?? $e->subject_name, 'classes' => (int) ($a->classes ?? 0),
                'periods' => $periods, 'homeroom' => $hr, 'is_head' => $isHead, 'quota' => $quota, 'diff' => $diff, 'level' => $diff > 2 ? 'over' : ($diff < -2 ? 'under' : 'ok'), 'on_leave' => isset($leave[$e->id])];
        })->sortByDesc('diff')->values();

        return ['rows' => $rows->all(), 'summary' => [
            'teachers' => $rows->count(), 'avg_periods' => round($rows->avg('periods') ?? 0, 1), 'over' => $rows->where('level', 'over')->count(), 'under' => $rows->where('level', 'under')->count(),
            'total_periods' => $rows->sum('periods'), 'standard' => $cfg['standard'],
        ]];
    }

    public function departments(): array
    {
        $emps = DB::table('hr_employees')->whereNull('deleted_at')->whereIn('status', ['working', 'leave_long'])->get();
        $groups = Schema::hasTable('sm_subject_groups') ? DB::table('sm_subject_groups')->orderBy('id')->get()->keyBy('name') : collect();
        $load = collect($this->workload()['rows'])->groupBy('department')->map(fn ($g) => round($g->avg('periods'), 1));
        $leave = array_flip($this->onLeaveIds());
        $heads = $emps->filter(fn ($e) => $e->position && preg_match('/trưởng/iu', $e->position) && ! preg_match('/hiệu/iu', $e->position))->groupBy('department');

        $out = [];
        foreach ($emps->groupBy(fn ($e) => $e->department ?: 'Chưa phân tổ / bộ phận') as $name => $list) {
            $g = $groups[$name] ?? null;
            $headEmp = $g && $g->head_teacher_id ? $list->firstWhere('teacher_id', $g->head_teacher_id) : ($heads[$name][0] ?? null);
            $out[] = [
                'name' => $name, 'color' => $g->color ?? null, 'description' => $g->description ?? null, 'total' => $list->count(), 'teachers' => $list->where('category', 'teacher')->count(),
                'on_leave' => $list->filter(fn ($e) => isset($leave[$e->id]))->count(), 'avg_periods' => $load[$name] ?? null,
                'head' => $headEmp ? ['id' => (int) $headEmp->id, 'full_name' => $headEmp->full_name] : null,
                'members' => $list->sortBy(fn ($e) => $e->position && preg_match('/trưởng/iu', $e->position) ? 0 : 1)->take(14)->map(fn ($e) => ['id' => (int) $e->id, 'full_name' => $e->full_name, 'position' => $e->position, 'on_leave' => isset($leave[$e->id])])->values()->all(),
                'is_group' => (bool) $g,
            ];
        }
        usort($out, fn ($a, $b) => [$b['is_group'], $b['total']] <=> [$a['is_group'], $a['total']]);

        return $out;
    }

    /* ===================== thống kê & cảnh báo ===================== */

    public function stats(): array
    {
        $this->expireContracts();
        $emps = DB::table('hr_employees')->whereNull('deleted_at')->whereIn('status', ['working', 'leave_long'])->get();
        $now = Carbon::now();
        $today = Carbon::today();
        $leaveIds = $this->onLeaveIds();
        $cfgA = $this->cfg('alerts');

        $age = ['<30' => 0, '30-39' => 0, '40-49' => 0, '50+' => 0];
        $gender = ['Nam' => 0, 'Nữ' => 0, 'Khác' => 0];
        $degree = [];
        $tenure = [];
        $incomplete = 0;
        $compSum = 0;
        $retiring = [];
        foreach ($emps as $e) {
            $gender[$e->gender ?: 'Khác'] = ($gender[$e->gender ?: 'Khác'] ?? 0) + 1;
            $degree[$e->degree_level ?: 'Chưa cập nhật'] = ($degree[$e->degree_level ?: 'Chưa cập nhật'] ?? 0) + 1;
            if ($e->birth_date) {
                $a = Carbon::parse($e->birth_date)->diffInYears($now);
                $age[$a < 30 ? '<30' : ($a < 40 ? '30-39' : ($a < 50 ? '40-49' : '50+'))]++;
                $rd = $this->retireDate($e->birth_date, $e->gender);
                if ($rd && Carbon::parse($rd)->between($today, $today->copy()->addMonths((int) $cfgA['retire_months']))) {
                    $retiring[] = ['id' => (int) $e->id, 'full_name' => $e->full_name, 'position' => $e->position, 'retire_date' => $rd];
                }
            }
            if ($e->joined_at) {
                $tenure[] = Carbon::parse($e->joined_at)->diffInDays($now) / 365.25;
            }
            $c = $this->completeness($e);
            $compSum += $c;
            if ($c < 100) {
                $incomplete++;
            }
        }
        usort($retiring, fn ($a, $b) => strcmp($a['retire_date'], $b['retire_date']));

        $contractsExp = DB::table('hr_contracts as c')->join('hr_employees as e', 'e.id', '=', 'c.employee_id')->whereNull('e.deleted_at')->where('c.status', 'active')->whereNotNull('c.end_date')
            ->whereBetween('c.end_date', [$today->toDateString(), $today->copy()->addDays((int) $cfgA['contract_days'])->toDateString()])->orderBy('c.end_date')->limit(10)
            ->get(['c.id', 'c.employee_id', 'e.full_name', 'e.position', 'c.type', 'c.end_date'])->map(fn ($r) => (array) $r + ['days_left' => (int) $today->diffInDays(Carbon::parse($r->end_date), false)])->all();
        $certsExp = DB::table('hr_certificates as c')->join('hr_employees as e', 'e.id', '=', 'c.employee_id')->whereNull('e.deleted_at')->whereNotNull('c.expires_at')
            ->whereBetween('c.expires_at', [$today->toDateString(), $today->copy()->addDays((int) $cfgA['cert_days'])->toDateString()])->orderBy('c.expires_at')->limit(8)
            ->get(['c.id', 'c.employee_id', 'e.full_name', 'c.title', 'c.expires_at'])->map(fn ($r) => (array) $r)->all();

        $absent = $emps->filter(fn ($e) => in_array((int) $e->id, $leaveIds, true))->map(function ($e) use ($today) {
            $l = DB::table('hr_leaves')->where('employee_id', $e->id)->where('status', 'approved')->where('from_date', '<=', $today->toDateString())->where('to_date', '>=', $today->toDateString())->first();

            return ['id' => (int) $e->id, 'full_name' => $e->full_name, 'department' => $e->department, 'type' => $l->type ?? null, 'to_date' => $l->to_date ?? null];
        })->values()->all();

        $year = $this->options()['school_year'];
        $ratings = DB::table('hr_evaluations')->where('school_year', $year)->where('term', 'CN')->selectRaw('rating, COUNT(*) c')->groupBy('rating')->pluck('c', 'rating');

        return [
            'total' => $emps->count(), 'teachers' => $emps->where('category', 'teacher')->count(), 'bgh' => $emps->where('category', 'bgh')->count(),
            'staff' => $emps->whereIn('category', ['office', 'support'])->count(), 'on_leave_today' => count($absent), 'pending_leaves' => DB::table('hr_leaves')->where('status', 'pending')->count(),
            'contracts_expiring' => DB::table('hr_contracts')->where('status', 'active')->whereNotNull('end_date')->whereBetween('end_date', [$today->toDateString(), $today->copy()->addDays((int) $cfgA['contract_days'])->toDateString()])->count(),
            'no_contract' => $emps->filter(fn ($e) => ! DB::table('hr_contracts')->where('employee_id', $e->id)->where('status', 'active')->exists())->count(),
            'new_this_year' => $emps->filter(fn ($e) => $e->joined_at && Carbon::parse($e->joined_at)->year === (int) date('Y'))->count(),
            'avg_tenure' => $tenure ? round(array_sum($tenure) / count($tenure), 1) : 0, 'completeness' => $emps->count() ? (int) round($compSum / $emps->count()) : 0, 'incomplete' => $incomplete,
            'by_category' => $emps->groupBy('category')->map->count(), 'by_employment' => $emps->groupBy('employment_type')->map->count(),
            'by_department' => $emps->groupBy(fn ($e) => $e->department ?: 'Chưa phân tổ')->map->count()->sortDesc()->take(10),
            'by_gender' => array_filter($gender), 'by_degree' => $degree, 'by_age' => $age, 'ratings' => $ratings, 'school_year' => $year,
            'absent' => $absent, 'contracts' => $contractsExp, 'certs' => $certsExp, 'retiring' => array_slice($retiring, 0, 8),
            'recent' => DB::table('hr_activities as a')->leftJoin('hr_employees as e', 'e.id', '=', 'a.employee_id')->orderByDesc('a.id')->limit(8)->get(['a.id', 'a.employee_id', 'a.type', 'a.message', 'a.user_name', 'a.created_at', 'e.full_name'])->map(fn ($r) => (array) $r)->all(),
        ];
    }

    /* ===================== hợp đồng ===================== */

    public function listContracts(array $f): array
    {
        $this->expireContracts();
        $q = DB::table('hr_contracts as c')->join('hr_employees as e', 'e.id', '=', 'c.employee_id')->whereNull('e.deleted_at');
        $today = Carbon::today();
        if (! empty($f['status'])) {
            $q->where('c.status', $f['status']);
        }
        if (! empty($f['type'])) {
            $q->where('c.type', $f['type']);
        }
        if (! empty($f['employee_id'])) {
            $q->where('c.employee_id', (int) $f['employee_id']);
        }
        if (! empty($f['expiring'])) {
            $q->where('c.status', 'active')->whereNotNull('c.end_date')->whereBetween('c.end_date', [$today->toDateString(), $today->copy()->addDays((int) $this->cfg('alerts')['contract_days'])->toDateString()]);
        }
        if (! empty($f['q'])) {
            $k = '%' . trim($f['q']) . '%';
            $q->where(fn ($w) => $w->where('e.full_name', 'like', $k)->orWhere('c.code', 'like', $k)->orWhere('e.code', 'like', $k));
        }
        $sum = (clone $q)->selectRaw('c.status, COUNT(*) n')->groupBy('c.status')->pluck('n', 'status');
        $rows = $q->orderByRaw("c.status='active' DESC")->orderByRaw('c.end_date IS NULL')->orderBy('c.end_date')->limit(500)->get(['c.*', 'e.full_name', 'e.code as emp_code', 'e.position as emp_position', 'e.department'])
            ->map(fn ($r) => $this->contractRow($r))->all();

        return ['rows' => $rows, 'summary' => $sum];
    }

    public function addContract(int $eid, array $d, array $actor): int
    {
        $e = $this->emp($eid);
        $start = Carbon::parse($d['start_date']);
        $end = ! empty($d['end_date']) ? Carbon::parse($d['end_date']) : null;
        $type = $d['type'] ?? 'fixed_term';
        if ($type === 'indefinite') {
            $end = null;
        } elseif (! $end) {
            throw $this->bad('end_date', 'Hợp đồng có thời hạn phải có ngày kết thúc.');
        }
        if ($end && $end->lessThanOrEqualTo($start)) {
            throw $this->bad('end_date', 'Ngày kết thúc phải sau ngày bắt đầu.');
        }

        return DB::transaction(function () use ($e, $eid, $d, $start, $end, $type, $actor) {
            DB::table('hr_contracts')->where('employee_id', $eid)->where('status', 'active')->update(['status' => 'expired', 'updated_at' => now()]);
            $id = DB::table('hr_contracts')->insertGetId([
                'employee_id' => $eid, 'code' => $d['code'] ?? null, 'type' => $type, 'start_date' => $start->toDateString(), 'end_date' => $end?->toDateString(), 'position' => $d['position'] ?? $e->position,
                'salary_coef' => $d['salary_coef'] ?? null, 'status' => $end && $end->lt(Carbon::today()) ? 'expired' : 'active', 'note' => $d['note'] ?? null, 'created_by' => $actor['id'] ?? null, 'created_at' => now(), 'updated_at' => now(),
            ]);
            if (! empty($d['salary_coef'])) {
                DB::table('hr_employees')->where('id', $eid)->update(['salary_coef' => $d['salary_coef'], 'employment_type' => $type === 'probation' ? 'probation' : ($type === 'seasonal' ? 'visiting' : ($type === 'indefinite' ? $e->employment_type : 'contract')), 'updated_at' => now()]);
            }
            $this->log($eid, 'contract', 'Ký hợp đồng ' . $this->cfg('contract_types')[$type] . ' từ ' . $start->format('d/m/Y') . ($end ? ' đến ' . $end->format('d/m/Y') : ''), $actor);

            return $id;
        });
    }

    public function renewContract(int $cid, string $newEnd, ?string $note, array $actor): void
    {
        $c = DB::table('hr_contracts')->where('id', $cid)->first();
        if (! $c) {
            throw $this->bad('id', 'Không tìm thấy hợp đồng.');
        }
        if ($c->status === 'terminated') {
            throw $this->bad('id', 'Hợp đồng đã chấm dứt – hãy tạo hợp đồng mới.');
        }
        if ($c->end_date && Carbon::parse($newEnd)->lessThanOrEqualTo(Carbon::parse($c->end_date))) {
            throw $this->bad('end_date', 'Ngày gia hạn phải sau ngày hết hạn hiện tại.');
        }
        DB::table('hr_contracts')->where('id', $cid)->update(['end_date' => $this->d($newEnd), 'status' => 'active', 'note' => $note ?: $c->note, 'updated_at' => now()]);
        $this->log((int) $c->employee_id, 'contract', 'Gia hạn hợp đồng đến ' . Carbon::parse($newEnd)->format('d/m/Y'), $actor);
    }

    public function terminateContract(int $cid, ?string $note, array $actor): void
    {
        $c = DB::table('hr_contracts')->where('id', $cid)->first();
        if (! $c) {
            throw $this->bad('id', 'Không tìm thấy hợp đồng.');
        }
        if (trim((string) $note) === '') {
            throw $this->bad('note', 'Vui lòng nhập lý do chấm dứt.');
        }
        DB::table('hr_contracts')->where('id', $cid)->update(['status' => 'terminated', 'note' => $note, 'updated_at' => now()]);
        $this->log((int) $c->employee_id, 'contract', 'Chấm dứt hợp đồng: ' . $note, $actor);
    }

    /* ===================== nghỉ phép ===================== */

    public function listLeaves(array $f): array
    {
        $q = DB::table('hr_leaves as l')->join('hr_employees as e', 'e.id', '=', 'l.employee_id')->whereNull('e.deleted_at');
        foreach (['status', 'type'] as $c) {
            if (! empty($f[$c])) {
                $q->where("l.$c", $f[$c]);
            }
        }
        if (! empty($f['employee_id'])) {
            $q->where('l.employee_id', (int) $f['employee_id']);
        }
        if (! empty($f['from'])) {
            $q->where('l.to_date', '>=', $this->d($f['from']));
        }
        if (! empty($f['to'])) {
            $q->where('l.from_date', '<=', $this->d($f['to']));
        }
        if (! empty($f['q'])) {
            $q->where('e.full_name', 'like', '%' . trim($f['q']) . '%');
        }
        $sum = (clone $q)->selectRaw('l.status, COUNT(*) n')->groupBy('l.status')->pluck('n', 'status');
        $rows = $q->orderByRaw("l.status='pending' DESC")->orderByDesc('l.from_date')->limit(400)
            ->get(['l.*', 'e.full_name', 'e.code as emp_code', 'e.department', 'e.position as emp_position'])->map(fn ($r) => (array) $r)->all();
        $subs = collect($rows)->pluck('substitute_id')->filter()->unique()->all();
        $names = $subs ? DB::table('hr_employees')->whereIn('id', $subs)->pluck('full_name', 'id') : collect();
        foreach ($rows as &$r) {
            $r['substitute_name'] = $r['substitute_id'] ? ($names[$r['substitute_id']] ?? null) : null;
        }

        return ['rows' => $rows, 'summary' => $sum];
    }

    private function workDays(Carbon $a, Carbon $b): float
    {
        $n = 0;
        for ($d = $a->copy(); $d->lte($b); $d->addDay()) {
            if ($d->dayOfWeek !== Carbon::SUNDAY) {
                $n++;
            }
        }

        return (float) $n;
    }

    public function addLeave(int $eid, array $d, array $actor): int
    {
        $e = $this->emp($eid);
        $from = Carbon::parse($d['from_date']);
        $to = Carbon::parse($d['to_date']);
        if ($to->lt($from)) {
            throw $this->bad('to_date', 'Ngày kết thúc phải sau hoặc bằng ngày bắt đầu.');
        }
        $overlap = DB::table('hr_leaves')->where('employee_id', $eid)->whereIn('status', ['pending', 'approved'])->where('from_date', '<=', $to->toDateString())->where('to_date', '>=', $from->toDateString())->exists();
        if ($overlap) {
            throw $this->bad('from_date', 'Nhân sự đã có đơn nghỉ trùng khoảng thời gian này.');
        }
        $days = isset($d['days']) && $d['days'] > 0 ? (float) $d['days'] : $this->workDays($from, $to);
        $auto = ! empty($d['auto_approve']);
        $id = DB::table('hr_leaves')->insertGetId([
            'employee_id' => $eid, 'type' => $d['type'] ?? 'annual', 'from_date' => $from->toDateString(), 'to_date' => $to->toDateString(), 'days' => $days, 'reason' => $d['reason'] ?? null,
            'status' => $auto ? 'approved' : 'pending', 'reviewer_id' => $auto ? ($actor['id'] ?? null) : null, 'reviewer_name' => $auto ? ($actor['name'] ?? null) : null, 'reviewed_at' => $auto ? now() : null,
            'created_at' => now(), 'updated_at' => now(),
        ]);
        $this->log($eid, 'leave', ($auto ? 'Ghi nhận nghỉ: ' : 'Đơn nghỉ: ') . $this->cfg('leave_types')[$d['type'] ?? 'annual'] . ' ' . $from->format('d/m') . '–' . $to->format('d/m') . " ({$days} ngày)", $actor);

        return $id;
    }

    public function reviewLeave(int $lid, string $action, ?string $note, ?int $substituteId, array $actor): void
    {
        $l = DB::table('hr_leaves')->where('id', $lid)->first();
        if (! $l) {
            throw $this->bad('id', 'Không tìm thấy đơn nghỉ.');
        }
        if ($l->status !== 'pending') {
            throw $this->bad('id', 'Đơn này đã được xử lý.');
        }
        if (! in_array($action, ['approve', 'reject'], true)) {
            throw $this->bad('action', 'Hành động không hợp lệ.');
        }
        if ($action === 'reject' && trim((string) $note) === '') {
            throw $this->bad('note', 'Vui lòng nhập lý do từ chối.');
        }
        if ($substituteId) {
            if ($substituteId === (int) $l->employee_id) {
                throw $this->bad('substitute_id', 'Người dạy thay phải là người khác.');
            }
            $this->emp($substituteId);
        }
        DB::table('hr_leaves')->where('id', $lid)->update([
            'status' => $action === 'approve' ? 'approved' : 'rejected', 'review_note' => $note, 'substitute_id' => $action === 'approve' ? $substituteId : null,
            'reviewer_id' => $actor['id'] ?? null, 'reviewer_name' => $actor['name'] ?? null, 'reviewed_at' => now(), 'updated_at' => now(),
        ]);
        $this->log((int) $l->employee_id, 'leave', ($action === 'approve' ? 'Duyệt' : 'Từ chối') . ' đơn nghỉ ' . Carbon::parse($l->from_date)->format('d/m') . '–' . Carbon::parse($l->to_date)->format('d/m') . ($note ? " – {$note}" : ''), $actor);
    }

    public function cancelLeave(int $lid, array $actor): void
    {
        $l = DB::table('hr_leaves')->where('id', $lid)->first();
        if (! $l || ! in_array($l->status, ['pending', 'approved'], true)) {
            throw $this->bad('id', 'Không hủy được đơn này.');
        }
        DB::table('hr_leaves')->where('id', $lid)->update(['status' => 'cancelled', 'updated_at' => now()]);
        $this->log((int) $l->employee_id, 'leave', 'Hủy đơn nghỉ ' . Carbon::parse($l->from_date)->format('d/m') . '–' . Carbon::parse($l->to_date)->format('d/m'), $actor);
    }

    /** Gợi ý người dạy thay: cùng tổ, không nghỉ trong khoảng, ít tiết nhất. */
    public function substitutes(int $lid): array
    {
        $l = DB::table('hr_leaves')->where('id', $lid)->first();
        if (! $l) {
            throw $this->bad('id', 'Không tìm thấy đơn nghỉ.');
        }
        $e = $this->emp((int) $l->employee_id);
        $busy = DB::table('hr_leaves')->where('status', 'approved')->where('from_date', '<=', $l->to_date)->where('to_date', '>=', $l->from_date)->pluck('employee_id')->all();
        $load = collect($this->workload()['rows'])->keyBy('id');

        return DB::table('hr_employees')->whereNull('deleted_at')->where('status', 'working')->where('id', '<>', $e->id)->whereNotIn('id', $busy)
            ->where('category', $e->category === 'teacher' ? 'teacher' : $e->category)->when($e->department, fn ($q) => $q->where('department', $e->department))
            ->get(['id', 'full_name', 'position', 'subject_name'])->map(fn ($x) => ['id' => (int) $x->id, 'full_name' => $x->full_name, 'position' => $x->position, 'subject_name' => $x->subject_name,
                'periods' => $load[$x->id]['periods'] ?? null, 'same_subject' => $x->subject_name && $x->subject_name === $e->subject_name])
            ->sortBy([['same_subject', 'desc'], ['periods', 'asc']])->values()->take(8)->all();
    }

    /* ===================== chứng chỉ ===================== */

    public function addCert(int $eid, array $d, array $actor): int
    {
        $this->emp($eid);
        $id = DB::table('hr_certificates')->insertGetId([
            'employee_id' => $eid, 'type' => $d['type'] ?? 'certificate', 'title' => $d['title'], 'organization' => $d['organization'] ?? null, 'issued_year' => $d['issued_year'] ?? null,
            'expires_at' => $this->d($d['expires_at'] ?? null), 'note' => $d['note'] ?? null, 'created_at' => now(), 'updated_at' => now(),
        ]);
        if (($d['type'] ?? '') === 'degree' && ! empty($d['level'])) {
            DB::table('hr_employees')->where('id', $eid)->update(['degree_level' => $d['level'], 'updated_at' => now()]);
        }
        $this->log($eid, 'cert', 'Thêm ' . ($this->cfg('cert_types')[$d['type'] ?? 'certificate'] ?? 'chứng chỉ') . ': ' . $d['title'], $actor);

        return $id;
    }

    public function updateCert(int $cid, array $d): void
    {
        $upd = array_intersect_key($d, array_flip(['type', 'title', 'organization', 'issued_year', 'note']));
        if (array_key_exists('expires_at', $d)) {
            $upd['expires_at'] = $this->d($d['expires_at']);
        }
        if ($upd) {
            DB::table('hr_certificates')->where('id', $cid)->update($upd + ['updated_at' => now()]);
        }
    }

    public function deleteCert(int $cid, array $actor): void
    {
        $c = DB::table('hr_certificates')->where('id', $cid)->first();
        if ($c) {
            DB::table('hr_certificates')->where('id', $cid)->delete();
            $this->log((int) $c->employee_id, 'cert', 'Xóa chứng chỉ: ' . $c->title, $actor);
        }
    }

    /* ===================== đánh giá ===================== */

    public function ratingOf(?float $score): ?string
    {
        if ($score === null) {
            return null;
        }
        foreach ($this->cfg('rating_thresholds') as $k => $min) {
            if ($score >= $min) {
                return $k;
            }
        }

        return 'poor';
    }

    public function listEvaluations(array $f): array
    {
        $opt = $this->options();
        $year = $f['school_year'] ?? $opt['school_year'];
        $term = $f['term'] ?? 'CN';
        $q = DB::table('hr_evaluations as v')->join('hr_employees as e', 'e.id', '=', 'v.employee_id')->whereNull('e.deleted_at')->where('v.school_year', $year)->where('v.term', $term);
        if (! empty($f['rating'])) {
            $q->where('v.rating', $f['rating']);
        }
        if (! empty($f['department'])) {
            $q->where('e.department', $f['department']);
        }
        if (! empty($f['q'])) {
            $q->where('e.full_name', 'like', '%' . trim($f['q']) . '%');
        }
        $rows = $q->orderByDesc('v.score')->limit(500)->get(['v.*', 'e.full_name', 'e.code as emp_code', 'e.department', 'e.position as emp_position'])->map(fn ($r) => (array) $r)->all();
        $dist = DB::table('hr_evaluations')->where('school_year', $year)->where('term', $term)->selectRaw('rating, COUNT(*) n')->groupBy('rating')->pluck('n', 'rating');
        $done = DB::table('hr_evaluations')->where('school_year', $year)->where('term', $term)->pluck('employee_id')->all();
        $pending = DB::table('hr_employees')->whereNull('deleted_at')->where('status', 'working')->whereNotIn('id', $done)->orderBy('full_name')->limit(300)->get(['id', 'code', 'full_name', 'position', 'department'])->map(fn ($r) => (array) $r)->all();

        return ['rows' => $rows, 'distribution' => $dist, 'pending' => $pending, 'school_year' => $year, 'term' => $term,
            'avg' => round((float) DB::table('hr_evaluations')->where('school_year', $year)->where('term', $term)->avg('score'), 2)];
    }

    public function saveEvaluation(int $eid, array $d, array $actor): int
    {
        $this->emp($eid);
        $score = isset($d['score']) && $d['score'] !== '' ? round((float) $d['score'], 1) : null;
        $rating = $d['rating'] ?? $this->ratingOf($score);
        if ($score === null && ! $rating) {
            throw $this->bad('score', 'Nhập điểm hoặc chọn xếp loại.');
        }
        $term = $d['term'] ?? 'CN';
        $row = ['score' => $score, 'rating' => $rating, 'strengths' => $d['strengths'] ?? null, 'improvements' => $d['improvements'] ?? null, 'evaluator_name' => $actor['name'] ?? null, 'updated_at' => now()];
        $ex = DB::table('hr_evaluations')->where('employee_id', $eid)->where('school_year', $d['school_year'])->where('term', $term)->first();
        if ($ex) {
            DB::table('hr_evaluations')->where('id', $ex->id)->update($row);
            $id = (int) $ex->id;
        } else {
            $id = DB::table('hr_evaluations')->insertGetId($row + ['employee_id' => $eid, 'school_year' => $d['school_year'], 'term' => $term, 'created_by' => $actor['id'] ?? null, 'created_at' => now()]);
        }
        $this->log($eid, 'eval', 'Đánh giá ' . $d['school_year'] . ' (' . ($this->cfg('terms')[$term] ?? $term) . '): ' . ($this->cfg('ratings')[$rating] ?? '') . ($score !== null ? " – {$score}đ" : ''), $actor);

        return $id;
    }

    public function deleteEvaluation(int $vid, array $actor): void
    {
        $v = DB::table('hr_evaluations')->where('id', $vid)->first();
        if ($v) {
            DB::table('hr_evaluations')->where('id', $vid)->delete();
            $this->log((int) $v->employee_id, 'eval', 'Xóa đánh giá ' . $v->school_year, $actor);
        }
    }

    /* ===================== khen thưởng / kỷ luật ===================== */

    public function addRecord(int $eid, array $d, array $actor): int
    {
        $this->emp($eid);
        $kind = $d['kind'] ?? 'reward';
        $id = DB::table('hr_records')->insertGetId([
            'employee_id' => $eid, 'kind' => $kind, 'level' => $d['level'] ?? null, 'title' => $d['title'], 'issued_date' => $this->d($d['issued_date'] ?? null) ?: Carbon::today()->toDateString(),
            'decided_by' => $d['decided_by'] ?? ($actor['name'] ?? null), 'note' => $d['note'] ?? null, 'created_at' => now(), 'updated_at' => now(),
        ]);
        $this->log($eid, 'record', $this->cfg('record_kinds')[$kind] . ': ' . $d['title'], $actor);

        return $id;
    }

    public function deleteRecord(int $rid, array $actor): void
    {
        $r = DB::table('hr_records')->where('id', $rid)->first();
        if ($r) {
            DB::table('hr_records')->where('id', $rid)->delete();
            $this->log((int) $r->employee_id, 'record', 'Xóa ' . mb_strtolower($this->cfg('record_kinds')[$r->kind]) . ': ' . $r->title, $actor);
        }
    }
}
