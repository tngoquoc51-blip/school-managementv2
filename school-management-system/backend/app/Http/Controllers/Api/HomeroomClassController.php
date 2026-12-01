<?php

namespace App\Http\Controllers\Api;

use Illuminate\Http\Request;
use Illuminate\Support\Facades\Crypt;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;
use Illuminate\Support\Str;

/**
 * Module "Danh sách học sinh" của Giáo viên chủ nhiệm.
 * Mỗi giáo viên chủ nhiệm chỉ xem / sửa được học sinh thuộc lớp mình chủ nhiệm trong năm học hiện tại.
 * Bảng dùng: sm_students, sm_student_profiles, sm_enrollments, sm_att_records, sm_att_leaves,
 *            sm_grades, sm_conduct + 3 bảng mới trong 06_homeroom_students.sql.
 */
class HomeroomClassController extends LessonAttendanceStaffController
{
    private const LEVELS = ['watch', 'warning', 'urgent'];
    private const CATS = ['academic', 'conduct', 'attendance', 'family', 'praise', 'other'];
    private const CHANNELS = ['call', 'sms', 'zalo', 'meeting', 'visit', 'other'];
    private const OUTCOMES = ['reached', 'no_answer', 'promised', 'refused'];
    private const WITH = ['father', 'mother', 'guardian', 'student'];

    /* ================= Ngữ cảnh & kiểm tra quyền ================= */

    private function hcCtx(Request $r): array
    {
        $st = $this->staff($r);
        abort_unless(
            in_array($st->role, ['teacher', 'homeroom_teacher'], true) && (int) ($st->teacher_id ?? 0) > 0,
            403,
            'Tài khoản này chưa được liên kết với giáo viên.'
        );
        foreach (['sm_hr_flags', 'sm_hr_notes', 'sm_hr_contact_logs'] as $tb) {
            abort_unless(Schema::hasTable($tb), 503, 'Chưa tạo bảng ' . $tb . '. Hãy chạy file backend/database/sql/06_homeroom_students.sql trong HeidiSQL.');
        }
        $tid = (int) $st->teacher_id;
        $year = DB::table('sm_school_years')->where('is_current', 1)->first(['id', 'label']);
        abort_unless($year, 404, 'Chưa có năm học hiện tại.');
        $cls = DB::table('sm_classes')->where('homeroom_teacher_id', $tid)->where('school_year_id', $year->id)->first(['id', 'name', 'grade']);
        abort_unless($cls, 404, 'Bạn không phải giáo viên chủ nhiệm lớp nào trong năm học hiện tại.');

        return ['tid' => $tid, 'sy' => (int) $year->id, 'year' => $year->label, 'class' => $cls, 'cid' => (int) $cls->id];
    }

    private function hcIds(array $c): array
    {
        return DB::table('sm_enrollments')->where('class_id', $c['cid'])->where('school_year_id', $c['sy'])
            ->pluck('student_id')->map(fn ($v) => (int) $v)->all();
    }

    private function hcOwn(array $c, int $id): void
    {
        abort_unless(
            DB::table('sm_enrollments')->where('class_id', $c['cid'])->where('school_year_id', $c['sy'])->where('student_id', $id)->exists(),
            404,
            'Học sinh không thuộc lớp bạn chủ nhiệm.'
        );
    }

    /* ================= Hàm tiện ích ================= */

    private function hcGender($g): ?string
    {
        $v = mb_strtolower(trim((string) $g));
        if (in_array($v, ['m', 'male', 'nam', 'boy'], true)) return 'male';
        if (in_array($v, ['f', 'female', 'nu', 'nữ', 'girl'], true)) return 'female';
        return null;
    }

    private function hcRankOf(?float $a): ?string
    {
        if ($a === null) return null;
        return $a >= 8 ? 'gioi' : ($a >= 6.5 ? 'kha' : ($a >= 5 ? 'tb' : 'yeu'));
    }

    private function hcPhone($v)
    {
        if (!$v) return null;
        if (preg_match('/^[0-9+().\s-]{8,20}$/', $v)) return $v;
        try {
            return Crypt::decryptString($v);
        } catch (\Throwable $e) {
            return null;
        }
    }

    private function hcDt($v): ?string
    {
        return $v ? (string) $v : null;
    }

    /* ================= Dựng dữ liệu cho cả lớp ================= */

    /** Trả về mảng học sinh (có chỉ số chuyên cần, ĐTB, hạnh kiểm, cờ, cảnh báo...) theo thứ tự tên Việt. */
    private function hcBuild(array $c, array $ids): array
    {
        if (!$ids) return [];
        $sy = $c['sy'];
        $cid = $c['cid'];

        $students = DB::table('sm_students')->whereIn('id', $ids)
            ->orderByRaw("SUBSTRING_INDEX(full_name, ' ', -1), full_name")
            ->get(['id', 'code', 'full_name', 'gender', 'birth_date']);

        $att = [];
        foreach (DB::table('sm_att_records')->where('school_year_id', $sy)->whereIn('student_id', $ids)
            ->selectRaw("student_id, COUNT(*) AS total, SUM(status='present') AS present, SUM(status='late') AS late,
                SUM(status='excused') AS excused, SUM(status='unexcused') AS unexcused,
                MAX(CASE WHEN status <> 'present' THEN att_date END) AS last_absent")
            ->groupBy('student_id')->get() as $x) {
            $att[(int) $x->student_id] = $x;
        }

        $avg = [];
        foreach (DB::table('sm_grades')->where('school_year_id', $sy)->whereNotNull('tbm')->whereIn('student_id', $ids)
            ->selectRaw('student_id, ROUND(AVG(tbm), 2) AS avg')->groupBy('student_id')->get() as $x) {
            $avg[(int) $x->student_id] = (float) $x->avg;
        }

        $cond = [];
        foreach (DB::table('sm_conduct')->where('school_year_id', $sy)->whereIn('student_id', $ids)->get(['student_id', 'hk1', 'hk2', 'year_result']) as $x) {
            $cond[(int) $x->student_id] = ($x->year_result ?: ($x->hk2 ?: ($x->hk1 ?: null)));
        }

        $leaves = [];
        foreach (DB::table('sm_att_leaves')->whereIn('student_id', $ids)->selectRaw("student_id, SUM(status='pending') AS pending")->groupBy('student_id')->get() as $x) {
            $leaves[(int) $x->student_id] = (int) $x->pending;
        }

        $flags = [];
        foreach (DB::table('sm_hr_flags')->where('school_year_id', $sy)->where('class_id', $cid)->where('status', 'active')->get() as $x) {
            $flags[(int) $x->student_id] = ['level' => $x->level, 'reason' => $x->reason, 'created_at' => $this->hcDt($x->created_at)];
        }

        $notes = [];
        foreach (DB::table('sm_hr_notes')->where('school_year_id', $sy)->where('class_id', $cid)->selectRaw('student_id, COUNT(*) AS n')->groupBy('student_id')->get() as $x) {
            $notes[(int) $x->student_id] = (int) $x->n;
        }

        $logs = [];
        foreach (DB::table('sm_hr_contact_logs')->where('school_year_id', $sy)->where('class_id', $cid)
            ->selectRaw('student_id, COUNT(*) AS n, MAX(created_at) AS last_at')->groupBy('student_id')->get() as $x) {
            $logs[(int) $x->student_id] = ['n' => (int) $x->n, 'last' => $this->hcDt($x->last_at)];
        }

        $out = [];
        foreach ($students as $s) {
            $id = (int) $s->id;
            $a = $att[$id] ?? null;
            $total = $a ? (int) $a->total : 0;
            $present = $a ? (int) $a->present : 0;
            $late = $a ? (int) $a->late : 0;
            $excused = $a ? (int) $a->excused : 0;
            $unex = $a ? (int) $a->unexcused : 0;
            $rate = $total ? round(100 * ($present + $late) / $total, 1) : null;
            $g = $avg[$id] ?? null;

            $reasons = [];
            if ($rate !== null && $rate < 90) $reasons[] = "Chuyên cần $rate%";
            if ($unex >= 3) $reasons[] = "$unex buổi vắng không phép";
            if ($g !== null && $g < 5) $reasons[] = "ĐTB $g (yếu)";

            $flag = $flags[$id] ?? null;
            $out[$id] = [
                'id' => $id,
                'code' => $s->code,
                'full_name' => $s->full_name,
                'gender' => $this->hcGender($s->gender),
                'birth_date' => $s->birth_date ? substr((string) $s->birth_date, 0, 10) : null,
                'att' => ['total' => $total, 'present' => $present, 'late' => $late, 'excused' => $excused, 'unexcused' => $unex,
                    'rate' => $rate, 'last_absent' => $a && $a->last_absent ? substr((string) $a->last_absent, 0, 10) : null],
                'avg' => $g,
                'rank' => $this->hcRankOf($g),
                'conduct' => $cond[$id] ?? null,
                'pending_leaves' => $leaves[$id] ?? 0,
                'flag' => $flag,
                'notes' => $notes[$id] ?? 0,
                'contacts' => $logs[$id]['n'] ?? 0,
                'last_contact' => $logs[$id]['last'] ?? null,
                'reasons' => $reasons,
                'attention' => count($reasons) > 0 || $flag !== null,
            ];
        }
        return $out;
    }

    /* ================= Danh sách ================= */

    public function hcStudents(Request $r)
    {
        $c = $this->hcCtx($r);
        $all = array_values($this->hcBuild($c, $this->hcIds($c)));

        // ---- Thống kê toàn lớp (không phụ thuộc bộ lọc) ----
        $rates = array_values(array_filter(array_map(fn ($x) => $x['att']['rate'], $all), fn ($v) => $v !== null));
        $avgs = array_values(array_filter(array_map(fn ($x) => $x['avg'], $all), fn ($v) => $v !== null));
        $dist = ['gioi' => 0, 'kha' => 0, 'tb' => 0, 'yeu' => 0];
        foreach ($all as $x) if ($x['rank']) $dist[$x['rank']]++;
        $summary = [
            'total' => count($all),
            'male' => count(array_filter($all, fn ($x) => $x['gender'] === 'male')),
            'female' => count(array_filter($all, fn ($x) => $x['gender'] === 'female')),
            'attention' => count(array_filter($all, fn ($x) => $x['attention'])),
            'flagged' => count(array_filter($all, fn ($x) => $x['flag'] !== null)),
            'pending_leaves' => array_sum(array_map(fn ($x) => $x['pending_leaves'], $all)),
            'attendance' => $rates ? round(array_sum($rates) / count($rates), 1) : null,
            'avg' => $avgs ? round(array_sum($avgs) / count($avgs), 2) : null,
            'low_attendance' => count(array_filter($all, fn ($x) => $x['att']['rate'] !== null && $x['att']['rate'] < 90)),
            'weak' => count(array_filter($all, fn ($x) => $x['rank'] === 'yeu')),
            'no_grade' => count(array_filter($all, fn ($x) => $x['avg'] === null)),
            'dist' => $dist,
        ];

        // ---- Bộ lọc ----
        $q = Str::lower(Str::ascii(trim((string) $r->query('q', ''))));
        $gender = in_array($r->query('gender'), ['male', 'female'], true) ? $r->query('gender') : '';
        $filter = (string) $r->query('filter', '');
        $rank = in_array($r->query('rank'), ['gioi', 'kha', 'tb', 'yeu'], true) ? $r->query('rank') : '';

        $list = array_values(array_filter($all, function ($x) use ($q, $gender, $filter, $rank) {
            if ($q !== '' && !str_contains(Str::lower(Str::ascii($x['full_name'] . ' ' . $x['code'])), $q)) return false;
            if ($gender !== '' && $x['gender'] !== $gender) return false;
            if ($rank !== '' && $x['rank'] !== $rank) return false;
            switch ($filter) {
                case 'attention': return $x['attention'];
                case 'flagged': return $x['flag'] !== null;
                case 'leave': return $x['pending_leaves'] > 0;
                case 'low_att': return $x['att']['rate'] !== null && $x['att']['rate'] < 90;
                case 'weak': return $x['rank'] === 'yeu';
                case 'good': return $x['rank'] === 'gioi';
                case 'no_contact': return $x['contacts'] === 0 && $x['attention'];
            }
            return true;
        }));

        // ---- Sắp xếp ----
        $sort = (string) $r->query('sort', 'name');
        $cmp = [
            'code' => fn ($a, $b) => strcmp((string) $a['code'], (string) $b['code']),
            'rate_asc' => fn ($a, $b) => ($a['att']['rate'] ?? 999) <=> ($b['att']['rate'] ?? 999),
            'rate_desc' => fn ($a, $b) => ($b['att']['rate'] ?? -1) <=> ($a['att']['rate'] ?? -1),
            'avg_asc' => fn ($a, $b) => ($a['avg'] ?? 999) <=> ($b['avg'] ?? 999),
            'avg_desc' => fn ($a, $b) => ($b['avg'] ?? -1) <=> ($a['avg'] ?? -1),
            'attention' => fn ($a, $b) => (count($b['reasons']) + ($b['flag'] ? 2 : 0)) <=> (count($a['reasons']) + ($a['flag'] ? 2 : 0)),
        ];
        if (isset($cmp[$sort])) usort($list, $cmp[$sort]);   // 'name' giữ nguyên thứ tự tên Việt từ SQL

        // ---- Phân trang ----
        $per = max(5, min(100, (int) $r->query('per_page', 50)));
        $total = count($list);
        $pages = max(1, (int) ceil($total / $per));
        $page = max(1, min($pages, (int) $r->query('page', 1)));

        return response()->json([
            'data' => array_slice($list, ($page - 1) * $per, $per),
            'meta' => ['total' => $total, 'page' => $page, 'per_page' => $per, 'pages' => $pages],
            'summary' => $summary,
            'class' => $c['class'],
            'year' => $c['year'],
            'teacher' => DB::table('sm_teachers')->where('id', $c['tid'])->value('full_name'),
        ]);
    }

    /* ================= Hồ sơ chi tiết ================= */

    public function hcShow(Request $r, int $id)
    {
        $c = $this->hcCtx($r);
        $this->hcOwn($c, $id);
        $sy = $c['sy'];
        $cid = $c['cid'];

        $item = $this->hcBuild($c, [$id])[$id] ?? abort(404, 'Không tìm thấy học sinh.');

        // ---- Thông tin cơ bản ----
        $cols = Schema::getColumnListing('sm_students');
        $want = array_values(array_intersect(['id', 'code', 'full_name', 'gender', 'birth_date', 'admission_year', 'email', 'phone', 'status'], $cols));
        $s = DB::table('sm_students')->where('id', $id)->first($want);
        $stu = [
            'id' => $id, 'code' => $s->code, 'full_name' => $s->full_name, 'gender' => $this->hcGender($s->gender ?? null),
            'birth_date' => !empty($s->birth_date) ? substr((string) $s->birth_date, 0, 10) : null,
            'admission_year' => $s->admission_year ?? null,
            'email' => $s->email ?? null,
            'status' => $s->status ?? null,
        ];

        // ---- Hồ sơ cá nhân (chỉ các trường văn bản trong danh sách cho phép) ----
        $p = DB::table('sm_student_profiles')->where('student_id', $id)->first();
        $labels = [
            'ethnicity' => 'Dân tộc', 'religion' => 'Tôn giáo', 'nationality' => 'Quốc tịch', 'birth_place' => 'Nơi sinh',
            'hometown' => 'Quê quán', 'permanent_address' => 'Hộ khẩu thường trú', 'current_address' => 'Nơi ở hiện nay',
            'address' => 'Địa chỉ', 'priority_group' => 'Đối tượng ưu tiên', 'father_job' => 'Nghề nghiệp cha',
            'mother_job' => 'Nghề nghiệp mẹ', 'guardian_relation' => 'Quan hệ người giám hộ',
        ];
        $profile = [];
        if ($p) {
            foreach ($labels as $k => $label) {
                if (isset($p->$k) && trim((string) $p->$k) !== '') $profile[] = ['key' => $k, 'label' => $label, 'value' => (string) $p->$k];
            }
        }
        $contacts = [];
        if ($p) {
            $contacts = array_values(array_filter([
                ['key' => 'student', 'label' => 'Học sinh', 'name' => $s->full_name, 'phone' => $this->hcPhone($p->phone ?? ($s->phone ?? null))],
                ['key' => 'father', 'label' => 'Cha', 'name' => $p->father_name ?? null, 'phone' => $this->hcPhone($p->father_phone ?? null)],
                ['key' => 'mother', 'label' => 'Mẹ', 'name' => $p->mother_name ?? null, 'phone' => $this->hcPhone($p->mother_phone ?? null)],
                ['key' => 'guardian', 'label' => 'Người giám hộ', 'name' => $p->guardian_name ?? null, 'phone' => $this->hcPhone($p->guardian_phone ?? null)],
            ], fn ($x) => $x['phone'] || ($x['key'] !== 'student' && $x['name'])));
        }

        // ---- Chuyên cần ----
        $months = array_map(fn ($m) => [
            'month' => $m->month, 'present' => (int) $m->present, 'late' => (int) $m->late,
            'excused' => (int) $m->excused, 'unexcused' => (int) $m->unexcused,
        ], DB::select("SELECT DATE_FORMAT(att_date, '%Y-%m') AS month, SUM(status='present') AS present, SUM(status='late') AS late,
                SUM(status='excused') AS excused, SUM(status='unexcused') AS unexcused
            FROM sm_att_records WHERE student_id = ? AND school_year_id = ? GROUP BY DATE_FORMAT(att_date, '%Y-%m') ORDER BY month", [$id, $sy]));
        $recent = DB::table('sm_att_records')->where('student_id', $id)->where('school_year_id', $sy)->where('status', '<>', 'present')
            ->orderByDesc('att_date')->limit(30)->get(['att_date', 'status'])
            ->map(fn ($x) => ['att_date' => substr((string) $x->att_date, 0, 10), 'status' => $x->status])->all();

        // ---- Học lực ----
        $grades = array_map(function ($g) {
            $h1 = $g->hk1 === null ? null : (float) $g->hk1;
            $h2 = $g->hk2 === null ? null : (float) $g->hk2;
            $v = array_values(array_filter([$h1, $h2], fn ($z) => $z !== null));
            return ['name' => $g->name, 'hk1' => $h1, 'hk2' => $h2, 'avg' => $v ? round(array_sum($v) / count($v), 2) : null];
        }, DB::select("SELECT s.name, MAX(CASE WHEN g.semester = 1 THEN g.tbm END) AS hk1, MAX(CASE WHEN g.semester = 2 THEN g.tbm END) AS hk2
            FROM sm_grades g JOIN sm_subjects s ON s.id = g.subject_id WHERE g.student_id = ? AND g.school_year_id = ?
            GROUP BY s.id, s.name, s.sort_order ORDER BY s.sort_order", [$id, $sy]));

        $classAvg = DB::table('sm_grades')->where('school_year_id', $sy)->whereNotNull('tbm')->whereIn('student_id', $this->hcIds($c))
            ->selectRaw('student_id, AVG(tbm) AS a')->groupBy('student_id')->orderByDesc('a')->pluck('a', 'student_id')->all();
        $pos = null;
        $i = 0;
        foreach ($classAvg as $sid => $a) {
            $i++;
            if ((int) $sid === $id) { $pos = $i; break; }
        }

        $cd = DB::table('sm_conduct')->where('student_id', $id)->where('school_year_id', $sy)->first(['hk1', 'hk2', 'year_result']);

        // ---- Đơn xin nghỉ ----
        $leaves = DB::table('sm_att_leaves')->where('student_id', $id)->orderByDesc('id')->limit(30)->get()->map(fn ($x) => [
            'id' => (int) $x->id, 'leave_type' => $x->leave_type, 'from_date' => substr((string) $x->from_date, 0, 10),
            'to_date' => substr((string) $x->to_date, 0, 10), 'reason' => $x->reason, 'status' => $x->status,
            'reviewer_note' => $x->reviewer_note ?? null, 'reviewed_at' => $this->hcDt($x->reviewed_at ?? null),
            'created_at' => $this->hcDt($x->created_at ?? null),
        ])->all();

        // ---- Dữ liệu của GVCN ----
        $notes = DB::table('sm_hr_notes')->where('school_year_id', $sy)->where('class_id', $cid)->where('student_id', $id)
            ->orderByDesc('pinned')->orderByDesc('id')->get()->map(fn ($x) => $this->hcNoteOut($x))->all();
        $logs = DB::table('sm_hr_contact_logs')->where('school_year_id', $sy)->where('class_id', $cid)->where('student_id', $id)
            ->orderByDesc('id')->get()->map(fn ($x) => $this->hcLogOut($x))->all();

        return response()->json([
            'student' => $stu,
            'item' => $item,
            'class' => $c['class'],
            'year' => $c['year'],
            'profile' => $profile,
            'contacts' => $contacts,
            'attendance' => ['totals' => $item['att'], 'months' => $months, 'recent' => $recent],
            'grades' => ['rows' => $grades, 'avg' => $item['avg'], 'rank' => $item['rank'], 'class_pos' => $pos, 'class_total' => count($classAvg)],
            'conduct' => $cd ? ['hk1' => $cd->hk1, 'hk2' => $cd->hk2, 'year_result' => $cd->year_result] : null,
            'leaves' => $leaves,
            'flag' => $item['flag'],
            'notes' => $notes,
            'logs' => $logs,
        ]);
    }

    private function hcNoteOut($x): array
    {
        return ['id' => (int) $x->id, 'category' => $x->category, 'content' => $x->content, 'pinned' => (bool) $x->pinned,
            'created_at' => $this->hcDt($x->created_at), 'updated_at' => $this->hcDt($x->updated_at)];
    }

    private function hcLogOut($x): array
    {
        return ['id' => (int) $x->id, 'contact_with' => $x->contact_with, 'channel' => $x->channel, 'topic' => $x->topic,
            'content' => $x->content, 'outcome' => $x->outcome,
            'follow_up_date' => $x->follow_up_date ? substr((string) $x->follow_up_date, 0, 10) : null,
            'created_at' => $this->hcDt($x->created_at)];
    }

    /* ================= Gắn cờ theo dõi ================= */

    public function hcSetFlag(Request $r, int $id)
    {
        $c = $this->hcCtx($r);
        $this->hcOwn($c, $id);
        $d = $r->validate([
            'level' => 'required|in:' . implode(',', self::LEVELS),
            'reason' => 'required|string|min:3|max:255',
        ], [
            'level.required' => 'Vui lòng chọn mức độ theo dõi.',
            'reason.required' => 'Vui lòng nhập lý do theo dõi.',
            'reason.min' => 'Lý do cần ít nhất 3 ký tự.',
        ]);
        $now = now();
        $row = DB::table('sm_hr_flags')->where('school_year_id', $c['sy'])->where('student_id', $id)->first();
        if ($row) {
            DB::table('sm_hr_flags')->where('id', $row->id)->update([
                'class_id' => $c['cid'], 'teacher_id' => $c['tid'], 'level' => $d['level'], 'reason' => trim($d['reason']),
                'status' => 'active', 'resolved_note' => null, 'resolved_at' => null,
                'created_at' => $row->status === 'active' ? $row->created_at : $now, 'updated_at' => $now,
            ]);
        } else {
            DB::table('sm_hr_flags')->insert([
                'school_year_id' => $c['sy'], 'class_id' => $c['cid'], 'student_id' => $id, 'teacher_id' => $c['tid'],
                'level' => $d['level'], 'reason' => trim($d['reason']), 'status' => 'active', 'created_at' => $now, 'updated_at' => $now,
            ]);
        }
        return response()->json(['message' => 'Đã gắn cờ theo dõi học sinh.']);
    }

    public function hcClearFlag(Request $r, int $id)
    {
        $c = $this->hcCtx($r);
        $this->hcOwn($c, $id);
        $note = mb_substr(trim((string) $r->input('note', '')), 0, 255);
        $n = DB::table('sm_hr_flags')->where('school_year_id', $c['sy'])->where('student_id', $id)->where('status', 'active')->update([
            'status' => 'resolved', 'resolved_at' => now(), 'resolved_note' => $note !== '' ? $note : null, 'updated_at' => now(),
        ]);
        abort_unless($n, 404, 'Học sinh này chưa được gắn cờ.');
        return response()->json(['message' => 'Đã gỡ cờ theo dõi.']);
    }

    /* ================= Ghi chú ================= */

    public function hcAddNote(Request $r, int $id)
    {
        $c = $this->hcCtx($r);
        $this->hcOwn($c, $id);
        $d = $r->validate([
            'category' => 'required|in:' . implode(',', self::CATS),
            'content' => 'required|string|min:2|max:2000',
            'pinned' => 'nullable|boolean',
        ], ['content.required' => 'Vui lòng nhập nội dung ghi chú.', 'content.min' => 'Nội dung ghi chú quá ngắn.']);
        $now = now();
        $nid = DB::table('sm_hr_notes')->insertGetId([
            'school_year_id' => $c['sy'], 'class_id' => $c['cid'], 'student_id' => $id, 'teacher_id' => $c['tid'],
            'category' => $d['category'], 'content' => trim($d['content']), 'pinned' => !empty($d['pinned']) ? 1 : 0,
            'created_at' => $now, 'updated_at' => $now,
        ]);
        return response()->json(['message' => 'Đã lưu ghi chú.', 'note' => $this->hcNoteOut(DB::table('sm_hr_notes')->where('id', $nid)->first())], 201);
    }

    public function hcUpdateNote(Request $r, int $noteId)
    {
        $c = $this->hcCtx($r);
        $row = DB::table('sm_hr_notes')->where('id', $noteId)->where('class_id', $c['cid'])->where('school_year_id', $c['sy'])->first();
        abort_unless($row, 404, 'Không tìm thấy ghi chú trong lớp bạn chủ nhiệm.');
        $d = $r->validate([
            'category' => 'sometimes|in:' . implode(',', self::CATS),
            'content' => 'sometimes|string|min:2|max:2000',
            'pinned' => 'sometimes|boolean',
        ]);
        $upd = ['updated_at' => now()];
        if (isset($d['category'])) $upd['category'] = $d['category'];
        if (isset($d['content'])) $upd['content'] = trim($d['content']);
        if (array_key_exists('pinned', $d)) $upd['pinned'] = $d['pinned'] ? 1 : 0;
        DB::table('sm_hr_notes')->where('id', $noteId)->update($upd);
        return response()->json(['message' => 'Đã cập nhật ghi chú.', 'note' => $this->hcNoteOut(DB::table('sm_hr_notes')->where('id', $noteId)->first())]);
    }

    public function hcDeleteNote(Request $r, int $noteId)
    {
        $c = $this->hcCtx($r);
        $n = DB::table('sm_hr_notes')->where('id', $noteId)->where('class_id', $c['cid'])->where('school_year_id', $c['sy'])->delete();
        abort_unless($n, 404, 'Không tìm thấy ghi chú trong lớp bạn chủ nhiệm.');
        return response()->json(['message' => 'Đã xóa ghi chú.']);
    }

    /* ================= Nhật ký liên hệ phụ huynh ================= */

    public function hcAddLog(Request $r, int $id)
    {
        $c = $this->hcCtx($r);
        $this->hcOwn($c, $id);
        $d = $r->validate([
            'contact_with' => 'required|in:' . implode(',', self::WITH),
            'channel' => 'required|in:' . implode(',', self::CHANNELS),
            'outcome' => 'required|in:' . implode(',', self::OUTCOMES),
            'topic' => 'nullable|string|max:80',
            'content' => 'nullable|string|max:2000',
            'follow_up_date' => 'nullable|date',
        ], ['contact_with.required' => 'Vui lòng chọn người được liên hệ.', 'channel.required' => 'Vui lòng chọn hình thức liên hệ.']);
        $now = now();
        $lid = DB::table('sm_hr_contact_logs')->insertGetId([
            'school_year_id' => $c['sy'], 'class_id' => $c['cid'], 'student_id' => $id, 'teacher_id' => $c['tid'],
            'contact_with' => $d['contact_with'], 'channel' => $d['channel'], 'outcome' => $d['outcome'],
            'topic' => isset($d['topic']) ? trim($d['topic']) : null, 'content' => isset($d['content']) ? trim($d['content']) : null,
            'follow_up_date' => $d['follow_up_date'] ?? null, 'created_at' => $now, 'updated_at' => $now,
        ]);
        return response()->json(['message' => 'Đã ghi nhật ký liên hệ phụ huynh.', 'log' => $this->hcLogOut(DB::table('sm_hr_contact_logs')->where('id', $lid)->first())], 201);
    }

    public function hcDeleteLog(Request $r, int $logId)
    {
        $c = $this->hcCtx($r);
        $n = DB::table('sm_hr_contact_logs')->where('id', $logId)->where('class_id', $c['cid'])->where('school_year_id', $c['sy'])->delete();
        abort_unless($n, 404, 'Không tìm thấy bản ghi liên hệ trong lớp bạn chủ nhiệm.');
        return response()->json(['message' => 'Đã xóa bản ghi liên hệ.']);
    }
}
