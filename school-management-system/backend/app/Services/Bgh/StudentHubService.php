<?php

namespace App\Services\Bgh;

use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Hash;
use Illuminate\Support\Facades\Schema;
use Modules\Catalog\Exceptions\CatalogException;
use Modules\Roster\Services\StudentService;

/**
 * Nghiệp vụ "Học sinh" của Ban Giám hiệu.
 * Quy tắc: mỗi lớp tối đa CAP học sinh; mỗi khối có 1 lớp dự phòng (note = 'reserve') nhận phần vượt;
 * hết chỗ cả lớp chính lẫn dự phòng thì từ chối nhập học / chuyển đến.
 */
class StudentHubService
{
    public const CAP = 40;
    public const RETENTION_YEARS = 5;

    public function __construct(private StudentService $roster) {}

    public function year(?int $id = null): object
    {
        $y = $id ? DB::table('sm_school_years')->find($id)
            : DB::table('sm_school_years')->where('is_current', 1)->orderByDesc('id')->first();
        if (! $y) throw new CatalogException('Chưa có năm học hiện tại.', 404);
        return $y;
    }


    private static bool $ready = false;

    /** Tự chuẩn bị dữ liệu (chạy lại nhiều lần vẫn an toàn): cột/bảng mới, sĩ số 40, lớp dự phòng mỗi khối. */
    private function ensureReady(object $y): void
    {
        if (self::$ready) return;
        if (! Schema::hasColumn('sm_students', 'graduation_year')) Schema::table('sm_students', fn (Blueprint $t) => $t->smallInteger('graduation_year')->nullable()->index());
        if (! Schema::hasColumn('sm_students', 'left_reason')) Schema::table('sm_students', fn (Blueprint $t) => $t->string('left_reason', 255)->nullable());
        if (! Schema::hasTable('sm_student_events')) {
            Schema::create('sm_student_events', function (Blueprint $t) {
                $t->id();
                $t->unsignedInteger('student_id')->index();
                $t->unsignedInteger('school_year_id')->nullable();
                $t->string('type', 24);
                $t->unsignedInteger('from_class_id')->nullable();
                $t->unsignedInteger('to_class_id')->nullable();
                $t->string('note', 255)->nullable();
                $t->string('staff_name', 80)->nullable();
                $t->timestamp('created_at')->useCurrent();
            });
        }
        DB::table('sm_classes')->where('school_year_id', $y->id)->where('capacity', '>', self::CAP)->update(['capacity' => self::CAP]);
        foreach ([10, 11, 12] as $g) {
            $has = DB::table('sm_classes')->where('school_year_id', $y->id)->where('grade', $g)->where('note', 'reserve')->exists();
            $name = $g . 'A7';
            if (! $has && ! DB::table('sm_classes')->where('school_year_id', $y->id)->where('name', $name)->exists()) {
                DB::table('sm_classes')->insert(['school_year_id' => $y->id, 'grade' => $g, 'name' => $name, 'capacity' => self::CAP, 'status' => 'active', 'note' => 'reserve', 'created_at' => now(), 'updated_at' => now()]);
            }
        }
        self::$ready = true;
    }

    private function startYear(object $y): int { return (int) substr($y->start_date, 0, 4); }

    // ───────── Tổng quan ─────────
    public function meta(): array
    {
        $y = $this->year();
        $this->ensureReady($y);
        $classes = DB::table('sm_classes as c')
            ->leftJoin('sm_teachers as t', 't.id', '=', 'c.homeroom_teacher_id')
            ->leftJoin('sm_enrollments as e', function ($j) { $j->on('e.class_id', '=', 'c.id')->on('e.school_year_id', '=', 'c.school_year_id'); })
            ->leftJoin('sm_students as s', fn ($j) => $j->on('s.id', '=', 'e.student_id')->where('s.status', 'active'))
            ->where('c.school_year_id', $y->id)
            ->groupBy('c.id', 'c.grade', 'c.name', 'c.capacity', 'c.note', 't.full_name', 't.code')
            ->orderBy('c.grade')->orderBy('c.name')
            ->selectRaw('c.id, c.grade, c.name, c.capacity, c.note, t.full_name as teacher, t.code as teacher_code, COUNT(s.id) as students')
            ->get()->map(fn ($c) => [
                'id' => (int) $c->id, 'grade' => (int) $c->grade, 'name' => $c->name, 'capacity' => min((int) $c->capacity, self::CAP),
                'students' => (int) $c->students, 'teacher' => $c->teacher, 'teacher_code' => $c->teacher_code, 'reserve' => $c->note === 'reserve',
            ])->all();

        $main = collect($classes)->where('reserve', false);
        $alumni = DB::table('sm_students')->where('status', 'graduated')->selectRaw('graduation_year y, COUNT(*) n')->groupBy('graduation_year')->orderByDesc('y')->get();

        return [
            'year' => ['id' => (int) $y->id, 'label' => $y->label, 'start' => $this->startYear($y)],
            'classes' => $classes,
            'kpi' => [
                'students' => (int) $main->sum('students') + (int) collect($classes)->where('reserve', true)->sum('students'),
                'main_capacity' => (int) $main->sum('capacity'), 'main_students' => (int) $main->sum('students'),
                'reserve_students' => (int) collect($classes)->where('reserve', true)->sum('students'),
                'total_capacity' => (int) collect($classes)->sum('capacity'),
                'alumni' => (int) $alumni->sum('n'),
            ],
            'alumni_years' => $alumni->map(fn ($a) => ['year' => (int) $a->y, 'count' => (int) $a->n])->all(),
            'rules' => ['cap' => self::CAP, 'intake_grade10' => 240, 'retention_years' => self::RETENTION_YEARS],
            'next_code' => $this->nextCode($this->startYear($y)),
        ];
    }

    public function nextCode(int $admissionYear): string
    {
        $prefix = 'HS' . substr((string) $admissionYear, -2);
        $max = DB::table('sm_students')->where('code', 'like', $prefix . '%')
            ->selectRaw('MAX(CAST(SUBSTRING(code, ?) AS UNSIGNED)) m', [strlen($prefix) + 1])->value('m');
        return $prefix . str_pad((string) (((int) $max) + 1), 4, '0', STR_PAD_LEFT);
    }

    // ───────── Danh sách ─────────
    public function list(array $f, int $per): array
    {
        $y = $this->year();
        $q = DB::table('sm_students as s')
            ->join('sm_enrollments as e', fn ($j) => $j->on('e.student_id', '=', 's.id')->where('e.school_year_id', $y->id))
            ->join('sm_classes as c', 'c.id', '=', 'e.class_id')
            ->where('s.status', 'active')
            ->select('s.id', 's.code', 's.full_name', 's.gender', 's.birth_date', 's.admission_year', 'c.id as class_id', 'c.name as class_name', 'c.grade', 'c.note');
        if (! empty($f['q'])) {
            $like = '%' . addcslashes(trim($f['q']), '%_\\') . '%';
            $q->where(fn ($w) => $w->where('s.full_name', 'like', $like)->orWhere('s.code', 'like', $like));
        }
        foreach (['grade' => 'c.grade', 'class_id' => 'c.id', 'gender' => 's.gender'] as $k => $col) {
            if (! empty($f[$k])) $q->where($col, $f[$k]);
        }
        $p = $q->orderBy('c.name')->orderBy('s.code')->paginate($per);
        return [
            'items' => collect($p->items())->map(fn ($r) => (array) $r + ['reserve' => $r->note === 'reserve'])->all(),
            'meta' => ['total' => $p->total(), 'page' => $p->currentPage(), 'pages' => $p->lastPage(), 'per' => $p->perPage()],
        ];
    }

    public function show(int $id): array
    {
        $d = $this->roster->show($id, (int) $this->year()->id);
        $d['events'] = DB::table('sm_student_events as ev')
            ->leftJoin('sm_classes as a', 'a.id', '=', 'ev.from_class_id')->leftJoin('sm_classes as b', 'b.id', '=', 'ev.to_class_id')
            ->where('ev.student_id', $id)->orderByDesc('ev.id')->limit(30)
            ->get(['ev.type', 'ev.note', 'ev.staff_name', 'ev.created_at', 'a.name as from_class', 'b.name as to_class'])->map(fn ($r) => (array) $r)->all();
        $st = DB::table('sm_students')->where('id', $id)->first(['status', 'graduation_year', 'left_reason']);
        $d['student'] += ['status' => $st->status, 'graduation_year' => $st->graduation_year];
        return $d;
    }

    // ───────── Xếp chỗ ─────────
    /** Chọn lớp còn chỗ trong khối: lớp chính trước (lớp ít người nhất), hết mới sang lớp dự phòng. Gọi trong transaction. */
    private function pickClass(int $yearId, int $grade, ?int $excludeClass = null): object
    {
        $rows = DB::table('sm_classes as c')
            ->leftJoin('sm_enrollments as e', function ($j) { $j->on('e.class_id', '=', 'c.id')->on('e.school_year_id', '=', 'c.school_year_id'); })
            ->where('c.school_year_id', $yearId)->where('c.grade', $grade)
            ->groupBy('c.id', 'c.name', 'c.capacity', 'c.note')
            ->selectRaw('c.id, c.name, c.capacity, c.note, COUNT(e.id) n')->orderBy('c.name')->lockForUpdate()->get();

        $free = fn ($r) => $r->id != $excludeClass && $r->n < min((int) $r->capacity, self::CAP);
        $pick = $rows->where('note', '!=', 'reserve')->filter($free)->sortBy('n')->first() ?? $rows->where('note', 'reserve')->filter($free)->first();
        if (! $pick) {
            throw new CatalogException("Khối $grade đã đủ chỗ (kể cả lớp dự phòng), không thể nhận thêm học sinh.", 422);
        }
        return $pick;
    }

    private function log(int $sid, ?int $yearId, string $type, ?int $from, ?int $to, ?string $note, ?string $staff): void
    {
        DB::table('sm_student_events')->insert(['student_id' => $sid, 'school_year_id' => $yearId, 'type' => $type,
            'from_class_id' => $from, 'to_class_id' => $to, 'note' => $note, 'staff_name' => $staff, 'created_at' => now()]);
    }

    public function create(array $d, ?string $staff): array
    {
        $y = $this->year();
        $grade = (int) ($d['grade'] ?? 10);
        $type = in_array($d['type'] ?? '', ['admission', 'transfer_in', 'repeat'], true) ? $d['type'] : 'admission';
        if ($type === 'admission') $grade = 10; // nhập học mới luôn vào lớp 10

        return DB::transaction(function () use ($d, $y, $grade, $type, $staff) {
            $class = $this->pickClass((int) $y->id, $grade);
            $res = $this->roster->create([
                'full_name' => $d['full_name'], 'gender' => $d['gender'], 'birth_date' => $d['birth_date'],
                'admission_year' => $this->startYear($y), 'class_id' => $class->id, 'school_year_id' => $y->id, 'create_account' => $d['create_account'] ?? true,
            ]);
            $this->log((int) $res['id'], (int) $y->id, $type, null, (int) $class->id, $d['note'] ?? null, $staff);
            return $res + ['class_name' => $class->name, 'reserve' => $class->note === 'reserve'];
        });
    }

    public function update(int $id, array $d, ?string $staff): void
    {
        $this->roster->update($id, array_intersect_key($d, array_flip(['full_name', 'gender', 'birth_date'])));
        $this->log($id, (int) $this->year()->id, 'update', null, null, 'Cập nhật hồ sơ', $staff);
    }

    public function delete(int $id): void { $this->roster->delete($id); }

    public function move(int $id, int $classId, ?string $staff): array
    {
        $y = $this->year();
        return DB::transaction(function () use ($id, $classId, $y, $staff) {
            $to = DB::table('sm_classes')->where('id', $classId)->where('school_year_id', $y->id)->lockForUpdate()->first();
            if (! $to) throw new CatalogException('Lớp không thuộc năm học hiện tại.', 422);
            $cur = DB::table('sm_enrollments')->where('student_id', $id)->where('school_year_id', $y->id)->first();
            if (! $cur) throw new CatalogException('Học sinh chưa được xếp lớp trong năm học này.', 422);
            if ((int) $cur->class_id === $classId) return ['changed' => false];
            $n = DB::table('sm_enrollments')->where('class_id', $classId)->where('school_year_id', $y->id)->count();
            if ($n >= min((int) $to->capacity, self::CAP)) throw new CatalogException("Lớp {$to->name} đã đủ " . self::CAP . ' học sinh.', 422);
            $this->roster->enroll($id, $classId, (int) $y->id);
            $this->log($id, (int) $y->id, 'move', (int) $cur->class_id, $classId, null, $staff);
            return ['changed' => true, 'class_name' => $to->name];
        });
    }


    // ───────── Tài khoản học sinh ─────────
    public function resetPassword(int $id, ?string $staff): array
    {
        $s = DB::table('sm_students')->where('id', $id)->first(['id', 'code']);
        if (! $s) throw new CatalogException('Không tìm thấy học sinh.', 404);
        $temp = $this->roster->tempPassword();
        $user = strtolower($s->code);
        $set = ['password_hash' => Hash::make($temp), 'must_change_password' => 1, 'failed_attempts' => 0, 'locked_until' => null, 'password_changed_at' => null];
        if (DB::table('sm_accounts')->where('student_id', $id)->exists()) {
            DB::table('sm_accounts')->where('student_id', $id)->update($set);
        } else {
            DB::table('sm_accounts')->insert($set + ['student_id' => $id, 'username' => $user, 'email' => "$user@thpt.edu.vn", 'status' => 'active']);
        }
        $this->log($id, null, 'update', null, null, 'Cấp lại mật khẩu tài khoản', $staff);
        return ['username' => $user, 'temporary_password' => $temp];
    }

    public function setAccountStatus(int $id, bool $lock, ?string $staff): void
    {
        if (! DB::table('sm_accounts')->where('student_id', $id)->exists()) throw new CatalogException('Học sinh chưa có tài khoản.', 422);
        DB::table('sm_accounts')->where('student_id', $id)->update(['status' => $lock ? 'disabled' : 'active', 'failed_attempts' => 0, 'locked_until' => null]);
        $this->log($id, null, 'update', null, null, $lock ? 'Khóa tài khoản' : 'Mở khóa tài khoản', $staff);
    }

    // ───────── Ra trường ─────────
    /** Học sinh khối 12 của năm học hiện tại. $apply=false chỉ xem trước. */
    public function graduate(bool $apply, ?string $staff): array
    {
        $y = $this->year();
        $gradYear = $this->startYear($y) + 1;
        $ids = DB::table('sm_students as s')
            ->join('sm_enrollments as e', fn ($j) => $j->on('e.student_id', '=', 's.id')->where('e.school_year_id', $y->id))
            ->join('sm_classes as c', 'c.id', '=', 'e.class_id')
            ->where('c.grade', 12)->where('s.status', 'active')->pluck('c.id', 's.id');

        if ($apply && $ids->isNotEmpty()) {
            DB::transaction(function () use ($ids, $gradYear, $y, $staff) {
                DB::table('sm_students')->whereIn('id', $ids->keys())->update(['status' => 'graduated', 'graduation_year' => $gradYear, 'left_reason' => 'Tốt nghiệp THPT']);
                foreach ($ids as $sid => $cid) $this->log((int) $sid, (int) $y->id, 'graduate', (int) $cid, null, "Tốt nghiệp năm $gradYear", $staff);
            });
        }
        return ['count' => $ids->count(), 'graduation_year' => $gradYear, 'applied' => $apply];
    }

    public function alumni(array $f, int $per): array
    {
        $q = DB::table('sm_students as s')->where('s.status', 'graduated')
            ->leftJoin('sm_student_events as ev', fn ($j) => $j->on('ev.student_id', '=', 's.id')->where('ev.type', 'graduate'))
            ->leftJoin('sm_classes as c', 'c.id', '=', 'ev.from_class_id')
            ->select('s.id', 's.code', 's.full_name', 's.gender', 's.birth_date', 's.admission_year', 's.graduation_year', 'c.name as last_class');
        if (! empty($f['year'])) $q->where('s.graduation_year', (int) $f['year']);
        if (! empty($f['q'])) {
            $like = '%' . addcslashes(trim($f['q']), '%_\\') . '%';
            $q->where(fn ($w) => $w->where('s.full_name', 'like', $like)->orWhere('s.code', 'like', $like));
        }
        $p = $q->orderByDesc('s.graduation_year')->orderBy('c.name')->orderBy('s.full_name')->paginate($per);
        $now = (int) date('Y');
        return [
            'items' => collect($p->items())->map(fn ($r) => (array) $r + ['archived' => $now - (int) $r->graduation_year > self::RETENTION_YEARS])->all(),
            'meta' => ['total' => $p->total(), 'page' => $p->currentPage(), 'pages' => $p->lastPage(), 'per' => $p->perPage()],
        ];
    }
}
