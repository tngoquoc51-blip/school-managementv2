<?php

namespace App\Http\Controllers\Api;

use Carbon\Carbon;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Crypt;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

/**
 * Module "Điểm danh lớp" của Giáo viên chủ nhiệm.
 * URL: /api/v1/teacher/homeroom/att/...   (và /api/teacher/homeroom/att/...)
 *
 * Dữ liệu thật:
 *   sm_att_records   – điểm danh theo NGÀY (duy nhất theo student_id + att_date)
 *   sm_att_lessons   – điểm danh từng TIẾT do giáo viên bộ môn nhập (chỉ đọc ở đây)
 *   sm_att_leaves    – đơn xin nghỉ (duyệt ở API có sẵn /teacher/homeroom/leaves/{id}/review)
 *   sm_hr_att_days / sm_hr_att_cases / sm_hr_att_settings / sm_hr_att_logs – 4 bảng mới (07_homeroom_attendance.sql)
 *   sm_hr_contact_logs – ghi lại lần liên hệ phụ huynh (06_homeroom_students.sql)
 * Mỗi GVCN chỉ thao tác được lớp mình chủ nhiệm trong năm học hiện tại.
 */
class HomeroomAttendanceController extends LessonAttendanceStaffController
{
    private const ST = ['present', 'late', 'excused', 'unexcused'];
    private const DOW = ['', 'Thứ hai', 'Thứ ba', 'Thứ tư', 'Thứ năm', 'Thứ sáu', 'Thứ bảy', 'Chủ nhật'];
    private const REASONS = ['absent', 'late', 'skip', 'health', 'other'];
    private const PRIOR = ['normal', 'high', 'urgent'];
    private const CSTATUS = ['open', 'monitoring', 'resolved'];

    /* ================= Ngữ cảnh & tiện ích ================= */

    private function haCtx(Request $r): array
    {
        $st = $this->staff($r);
        abort_unless(
            in_array($st->role, ['teacher', 'homeroom_teacher'], true) && (int) ($st->teacher_id ?? 0) > 0,
            403,
            'Tài khoản này chưa được liên kết với giáo viên.'
        );
        foreach (['sm_hr_att_days', 'sm_hr_att_cases', 'sm_hr_att_settings', 'sm_hr_att_logs'] as $tb) {
            abort_unless(Schema::hasTable($tb), 503, 'Chưa tạo bảng ' . $tb . '. Hãy chạy file backend/database/sql/07_homeroom_attendance.sql trong HeidiSQL.');
        }
        $tid = (int) $st->teacher_id;
        $year = DB::table('sm_school_years')->where('is_current', 1)->first(['id', 'label']);
        abort_unless($year, 404, 'Chưa có năm học hiện tại.');
        $cls = DB::table('sm_classes')->where('homeroom_teacher_id', $tid)->where('school_year_id', $year->id)->first(['id', 'name', 'grade', 'room']);
        abort_unless($cls, 404, 'Bạn không phải giáo viên chủ nhiệm lớp nào trong năm học hiện tại.');

        return ['tid' => $tid, 'uid' => (int) $st->id, 'sy' => (int) $year->id, 'year' => $year->label, 'class' => $cls, 'cid' => (int) $cls->id];
    }

    private function haToday(): string
    {
        return Carbon::now('Asia/Ho_Chi_Minh')->toDateString();
    }

    private function haOkDate($s): bool
    {
        return is_string($s) && preg_match('/^\d{4}-\d{2}-\d{2}$/', $s) && date('Y-m-d', strtotime($s)) === $s;
    }

    private function haDate($s): string
    {
        return $this->haOkDate($s) ? $s : $this->haToday();
    }

    /** Thứ trong tuần khớp sm_timetable.weekday (thứ hai = 2, chủ nhật = 8). */
    private function haWd(string $date): int
    {
        return (int) date('N', strtotime($date)) + 1;
    }

    private function haDow(string $date): string
    {
        return self::DOW[(int) date('N', strtotime($date))];
    }

    /** Các thứ có học của lớp (theo thời khóa biểu); mặc định thứ 2 → thứ 6. */
    private function haSchoolWds(int $cid): array
    {
        $w = DB::table('sm_timetable')->where('class_id', $cid)->distinct()->pluck('weekday')->map(fn ($v) => (int) $v)->all();
        return $w ?: [2, 3, 4, 5, 6];
    }

    private function haIds(array $c): array
    {
        return DB::table('sm_enrollments')->where('class_id', $c['cid'])->where('school_year_id', $c['sy'])
            ->pluck('student_id')->map(fn ($v) => (int) $v)->all();
    }

    private function haOwn(array $c, int $id): void
    {
        abort_unless(
            DB::table('sm_enrollments')->where('class_id', $c['cid'])->where('school_year_id', $c['sy'])->where('student_id', $id)->exists(),
            404,
            'Học sinh không thuộc lớp bạn chủ nhiệm.'
        );
    }

    private function haSettings(int $cid): array
    {
        $s = DB::table('sm_hr_att_settings')->where('class_id', $cid)->first();
        return [
            'consecutive_absent' => (int) ($s->consecutive_absent ?? 3),
            'month_unexcused' => (int) ($s->month_unexcused ?? 3),
            'month_late' => (int) ($s->month_late ?? 5),
            'year_rate_min' => (int) ($s->year_rate_min ?? 90),
            'auto_remind_lock' => (bool) ($s->auto_remind_lock ?? 1),
        ];
    }

    private function haDayRow(array $c, string $date)
    {
        return DB::table('sm_hr_att_days')->where('class_id', $c['cid'])->where('att_date', $date)->first();
    }

    private function haIsLocked(array $c, string $date): bool
    {
        $d = $this->haDayRow($c, $date);
        return $d && $d->status === 'locked';
    }

    private function haLog(array $c, ?int $studentId, ?string $date, string $action, ?string $old, ?string $new, ?string $msg): void
    {
        DB::table('sm_hr_att_logs')->insert([
            'school_year_id' => $c['sy'], 'class_id' => $c['cid'], 'teacher_id' => $c['tid'],
            'student_id' => $studentId, 'att_date' => $date, 'action' => $action,
            'old_status' => $old, 'new_status' => $new, 'message' => $msg ? mb_substr($msg, 0, 255) : null,
            'created_at' => now(),
        ]);
    }

    private function haPhone($v): ?string
    {
        if (!$v) return null;
        if (preg_match('/^[0-9+().\s-]{8,20}$/', $v)) return $v;
        try {
            return Crypt::decryptString($v);
        } catch (\Throwable $e) {
            return null;
        }
    }

    private function haGender($g): ?string
    {
        $v = mb_strtolower(trim((string) $g));
        if (in_array($v, ['m', 'male', 'nam', 'boy'], true)) return 'male';
        if (in_array($v, ['f', 'female', 'nu', 'nữ', 'girl'], true)) return 'female';
        return null;
    }

    private function haSum(array $rows): array
    {
        $s = ['present' => 0, 'late' => 0, 'excused' => 0, 'unexcused' => 0, 'unmarked' => 0];
        foreach ($rows as $x) {
            $k = $x['status'] ?? null;
            if ($k && isset($s[$k])) $s[$k]++; else $s['unmarked']++;
        }
        return $s;
    }

    /** Danh sách học sinh + trạng thái ngày + từng tiết + đơn nghỉ đã duyệt / chờ duyệt. */
    private function haRoster(array $c, string $date): array
    {
        $ids = $this->haIds($c);
        if (!$ids) return [];
        $students = DB::table('sm_students')->whereIn('id', $ids)
            ->orderByRaw("SUBSTRING_INDEX(full_name, ' ', -1), full_name")
            ->get(['id', 'code', 'full_name', 'gender']);

        $rec = [];
        foreach (DB::table('sm_att_records')->whereIn('student_id', $ids)->where('att_date', $date)->get(['student_id', 'status', 'note', 'updated_at']) as $x) {
            $rec[(int) $x->student_id] = $x;
        }
        $per = [];
        foreach (DB::table('sm_att_lessons')->where('class_id', $c['cid'])->where('att_date', $date)->get(['student_id', 'period', 'status']) as $x) {
            $per[(int) $x->student_id][(int) $x->period] = $x->status;
        }
        $leave = [];
        foreach (DB::table('sm_att_leaves')->whereIn('student_id', $ids)->whereIn('status', ['approved', 'pending'])
            ->where('from_date', '<=', $date)->where('to_date', '>=', $date)->orderBy('id')->get(['id', 'student_id', 'leave_type', 'reason', 'status', 'from_date', 'to_date']) as $x) {
            $leave[(int) $x->student_id] = $x;   // đơn mới nhất ghi đè
        }

        $out = [];
        foreach ($students as $s) {
            $id = (int) $s->id;
            $r = $rec[$id] ?? null;
            $lv = $leave[$id] ?? null;
            $periods = $per[$id] ?? [];
            $skipped = [];   // đi học cả ngày nhưng vắng ở một số tiết
            if ($r && in_array($r->status, ['present', 'late'], true)) {
                foreach ($periods as $p => $stt) {
                    if (in_array($stt, ['unexcused', 'excused'], true)) $skipped[] = (int) $p;
                }
            }
            $out[] = [
                'id' => $id, 'code' => $s->code, 'name' => $s->full_name, 'gender' => $this->haGender($s->gender),
                'status' => $r->status ?? null, 'note' => $r->note ?? null,
                'periods' => (object) $periods, 'skipped_periods' => $skipped,
                'leave' => $lv ? ['id' => (int) $lv->id, 'type' => $lv->leave_type, 'reason' => $lv->reason, 'status' => $lv->status, 'from' => $lv->from_date, 'to' => $lv->to_date] : null,
            ];
        }
        return $out;
    }

    /** Thống kê chuyên cần cả năm của từng học sinh + chuỗi vắng liên tiếp mới nhất. */
    private function haStudentStats(array $c, ?string $monthFrom = null, ?string $monthTo = null): array
    {
        $ids = $this->haIds($c);
        if (!$ids) return [];
        $names = DB::table('sm_students')->whereIn('id', $ids)->orderByRaw("SUBSTRING_INDEX(full_name, ' ', -1), full_name")->get(['id', 'code', 'full_name', 'gender']);
        $rows = DB::table('sm_att_records')->where('school_year_id', $c['sy'])->whereIn('student_id', $ids)
            ->orderBy('att_date')->get(['student_id', 'att_date', 'status']);

        $dates = [];     // mọi ngày lớp đã có điểm danh
        $byStu = [];
        foreach ($rows as $x) {
            $dates[$x->att_date] = true;
            $byStu[(int) $x->student_id][$x->att_date] = $x->status;
        }
        $dates = array_keys($dates);
        sort($dates);

        $out = [];
        foreach ($names as $s) {
            $id = (int) $s->id;
            $m = $byStu[$id] ?? [];
            $t = ['total' => 0, 'present' => 0, 'late' => 0, 'excused' => 0, 'unexcused' => 0];
            $mo = ['present' => 0, 'late' => 0, 'excused' => 0, 'unexcused' => 0];
            foreach ($m as $d => $stt) {
                $t['total']++;
                $t[$stt]++;
                if ($monthFrom && $d >= $monthFrom && $d <= $monthTo) $mo[$stt]++;
            }
            $streak = 0;
            for ($i = count($dates) - 1; $i >= 0; $i--) {
                $stt = $m[$dates[$i]] ?? null;
                if ($stt === 'excused' || $stt === 'unexcused') $streak++; else break;
            }
            $absent = $t['excused'] + $t['unexcused'];
            $out[] = [
                'id' => $id, 'code' => $s->code, 'name' => $s->full_name, 'gender' => $this->haGender($s->gender),
                'total' => $t['total'], 'present' => $t['present'], 'late' => $t['late'],
                'excused' => $t['excused'], 'unexcused' => $t['unexcused'], 'absent' => $absent,
                'rate' => $t['total'] ? round(($t['total'] - $absent) * 100 / $t['total'], 1) : null,
                'streak' => $streak,
                'month' => $mo,
            ];
        }
        return $out;
    }

    /* ================= Tổng quan ================= */

    public function haOverview(Request $r)
    {
        $c = $this->haCtx($r);
        $date = $this->haDate($r->query('date'));
        $roster = $this->haRoster($c, $date);
        $sum = $this->haSum($roster);
        $total = count($roster);
        $dayRow = $this->haDayRow($c, $date);
        $ids = array_column($roster, 'id');

        // xu hướng 14 ngày gần nhất có điểm danh (tính đến ngày đang xem)
        $trend = [];
        foreach (DB::table('sm_att_records')->whereIn('student_id', $ids ?: [0])->where('att_date', '<=', $date)
            ->selectRaw("att_date, COUNT(*) total, SUM(status='present') present, SUM(status='late') late, SUM(status='excused') excused, SUM(status='unexcused') unexcused")
            ->groupBy('att_date')->orderByDesc('att_date')->limit(14)->get() as $x) {
            $absent = (int) $x->excused + (int) $x->unexcused;
            $trend[] = ['date' => $x->att_date, 'dow' => $this->haDow($x->att_date), 'total' => (int) $x->total,
                'present' => (int) $x->present, 'late' => (int) $x->late, 'excused' => (int) $x->excused, 'unexcused' => (int) $x->unexcused,
                'rate' => (int) $x->total ? round(((int) $x->total - $absent) * 100 / (int) $x->total, 1) : null];
        }
        $trend = array_reverse($trend);

        $pending = DB::table('sm_att_leaves')->whereIn('student_id', $ids ?: [0])->where('status', 'pending')->count();
        $openCases = DB::table('sm_hr_att_cases')->where('class_id', $c['cid'])->where('status', '!=', 'resolved')->count();

        // các tiết trong ngày của lớp + tình hình nộp
        $lessons = DB::select("SELECT t.period, s.name subject, tc.full_name teacher, COALESCE(m.marked,0) marked, sb.status sub_status
            FROM sm_timetable t JOIN sm_class_subjects cs ON cs.id = t.class_subject_id JOIN sm_subjects s ON s.id = cs.subject_id
            LEFT JOIN sm_teachers tc ON tc.id = cs.teacher_id
            LEFT JOIN (SELECT class_subject_id, period, COUNT(*) marked FROM sm_att_lessons WHERE att_date = ? GROUP BY class_subject_id, period) m ON m.class_subject_id = cs.id AND m.period = t.period
            LEFT JOIN sm_att_submissions sb ON sb.class_subject_id = cs.id AND sb.period = t.period AND sb.att_date = ?
            WHERE t.class_id = ? AND t.weekday = ? ORDER BY t.period", [$date, $date, $c['cid'], $this->haWd($date)]);

        // tỷ lệ chuyên cần cả năm của lớp
        $y = DB::table('sm_att_records')->where('school_year_id', $c['sy'])->whereIn('student_id', $ids ?: [0])
            ->selectRaw("COUNT(*) total, SUM(status IN ('excused','unexcused')) absent")->first();
        $yearRate = ($y && (int) $y->total) ? round(((int) $y->total - (int) $y->absent) * 100 / (int) $y->total, 1) : null;

        return response()->json([
            'class' => ['id' => $c['cid'], 'name' => $c['class']->name, 'grade' => (int) $c['class']->grade, 'room' => $c['class']->room],
            'year' => $c['year'], 'date' => $date, 'dow' => $this->haDow($date), 'today' => $this->haToday(),
            'is_school_day' => in_array($this->haWd($date), $this->haSchoolWds($c['cid']), true),
            'is_future' => $date > $this->haToday(),
            'lock' => $dayRow ? ['status' => $dayRow->status, 'at' => $dayRow->locked_at, 'note' => $dayRow->note, 'reopen_reason' => $dayRow->reopen_reason] : null,
            'locked' => $dayRow && $dayRow->status === 'locked',
            'total' => $total, 'summary' => $sum,
            'rate' => $total && $sum['unmarked'] < $total ? round(($total - $sum['unmarked'] - $sum['excused'] - $sum['unexcused']) * 100 / ($total - $sum['unmarked']), 1) : null,
            'year_rate' => $yearRate, 'pending_leaves' => $pending, 'open_cases' => $openCases,
            'trend' => $trend,
            'lessons' => array_map(fn ($x) => ['period' => (int) $x->period, 'subject' => $x->subject, 'teacher' => $x->teacher, 'marked' => (int) $x->marked, 'submitted' => $x->sub_status === 'submitted'], $lessons),
        ]);
    }

    /* ================= Điểm danh ngày ================= */

    public function haDay(Request $r)
    {
        $c = $this->haCtx($r);
        $date = $this->haDate($r->query('date'));
        $rows = $this->haRoster($c, $date);
        $dayRow = $this->haDayRow($c, $date);
        return response()->json([
            'date' => $date, 'dow' => $this->haDow($date), 'locked' => $dayRow && $dayRow->status === 'locked',
            'summary' => $this->haSum($rows), 'total' => count($rows), 'data' => $rows,
        ]);
    }

    /** Lưu điểm danh (một hoặc nhiều học sinh). items: [{student_id, status, note?}] ; status=null để xóa. */
    public function haMark(Request $r)
    {
        $c = $this->haCtx($r);
        $d = $r->validate([
            'date' => 'required|date_format:Y-m-d',
            'items' => 'required|array|min:1|max:200',
            'items.*.student_id' => 'required|integer',
            'items.*.status' => 'nullable|in:present,late,excused,unexcused',
            'items.*.note' => 'nullable|string|max:255',
        ]);
        $date = $d['date'];
        abort_if($date > $this->haToday(), 422, 'Không thể điểm danh cho ngày trong tương lai.');
        abort_if($this->haIsLocked($c, $date), 423, 'Ngày này đã chốt sổ. Hãy mở khóa (kèm lý do) trước khi sửa.');
        $ids = $this->haIds($c);
        $now = now();

        DB::transaction(function () use ($d, $date, $c, $ids, $now) {
            $old = DB::table('sm_att_records')->whereIn('student_id', array_column($d['items'], 'student_id'))->where('att_date', $date)->pluck('status', 'student_id');
            $up = [];
            $n = 0;
            foreach ($d['items'] as $it) {
                $sid = (int) $it['student_id'];
                abort_unless(in_array($sid, $ids, true), 422, 'Có học sinh không thuộc lớp bạn chủ nhiệm.');
                $new = $it['status'] ?? null;
                $prev = $old[$sid] ?? null;
                if ($new === null) {
                    if ($prev !== null) {
                        DB::table('sm_att_records')->where('student_id', $sid)->where('att_date', $date)->delete();
                        $this->haLog($c, $sid, $date, 'mark', $prev, null, 'Xóa điểm danh');
                        $n++;
                    }
                    continue;
                }
                $up[] = ['student_id' => $sid, 'class_id' => $c['cid'], 'school_year_id' => $c['sy'], 'att_date' => $date,
                    'status' => $new, 'note' => ($it['note'] ?? null) ?: null, 'recorded_by' => $c['uid'], 'created_at' => $now, 'updated_at' => $now];
                if ($prev !== $new) {
                    $this->haLog($c, $sid, $date, count($d['items']) > 1 ? 'bulk' : 'mark', $prev, $new, null);
                }
                $n++;
            }
            if ($up) {
                DB::table('sm_att_records')->upsert($up, ['student_id', 'att_date'], ['class_id', 'school_year_id', 'status', 'note', 'recorded_by', 'updated_at']);
            }
        });

        $rows = $this->haRoster($c, $date);
        return response()->json(['message' => 'Đã lưu điểm danh.', 'summary' => $this->haSum($rows)]);
    }

    /** Đặt trạng thái cho cả lớp (hoặc chỉ các em chưa điểm danh). */
    public function haMarkAll(Request $r)
    {
        $c = $this->haCtx($r);
        $d = $r->validate([
            'date' => 'required|date_format:Y-m-d',
            'status' => 'required|in:present,late,excused,unexcused',
            'only_unmarked' => 'sometimes|boolean',
        ]);
        $onlyUn = (bool) ($d['only_unmarked'] ?? true);
        $rows = $this->haRoster($c, $d['date']);
        $items = [];
        foreach ($rows as $x) {
            if ($onlyUn && $x['status']) continue;
            // học sinh có đơn nghỉ đã duyệt → ghi "có phép" thay vì mặc định
            $st = $d['status'];
            if ($st === 'present' && $x['leave'] && $x['leave']['status'] === 'approved') $st = 'excused';
            $items[] = ['student_id' => $x['id'], 'status' => $st, 'note' => $st === 'excused' && $x['leave'] ? 'Nghỉ có phép (đơn #' . $x['leave']['id'] . ')' : null];
        }
        if (!$items) return response()->json(['message' => 'Không có học sinh nào cần cập nhật.', 'summary' => $this->haSum($rows)]);
        $r->merge(['date' => $d['date'], 'items' => $items]);
        return $this->haMark($r);
    }

    public function haLock(Request $r)
    {
        $c = $this->haCtx($r);
        $d = $r->validate(['date' => 'required|date_format:Y-m-d', 'note' => 'nullable|string|max:255']);
        $date = $d['date'];
        abort_if($date > $this->haToday(), 422, 'Không thể chốt sổ cho ngày trong tương lai.');
        $rows = $this->haRoster($c, $date);
        $sum = $this->haSum($rows);
        abort_if($sum['unmarked'] > 0, 422, 'Còn ' . $sum['unmarked'] . ' học sinh chưa được điểm danh. Hãy hoàn tất rồi chốt sổ.');
        $now = now();
        DB::table('sm_hr_att_days')->updateOrInsert(
            ['class_id' => $c['cid'], 'att_date' => $date],
            ['school_year_id' => $c['sy'], 'status' => 'locked', 'total' => count($rows), 'present' => $sum['present'], 'late' => $sum['late'],
                'excused' => $sum['excused'], 'unexcused' => $sum['unexcused'], 'note' => $d['note'] ?? null,
                'locked_by' => $c['tid'], 'locked_at' => $now, 'updated_at' => $now, 'created_at' => $now]
        );
        $this->haLog($c, null, $date, 'lock', null, null, 'Chốt sổ điểm danh ngày ' . $date);
        return response()->json(['message' => 'Đã chốt sổ điểm danh ngày ' . date('d/m/Y', strtotime($date)) . '.', 'summary' => $sum]);
    }

    public function haReopen(Request $r)
    {
        $c = $this->haCtx($r);
        $d = $r->validate(['date' => 'required|date_format:Y-m-d', 'reason' => 'required|string|min:5|max:255']);
        $row = $this->haDayRow($c, $d['date']);
        abort_unless($row && $row->status === 'locked', 404, 'Ngày này chưa được chốt sổ.');
        DB::table('sm_hr_att_days')->where('id', $row->id)->update(['status' => 'open', 'reopened_at' => now(), 'reopen_reason' => $d['reason'], 'updated_at' => now()]);
        $this->haLog($c, null, $d['date'], 'reopen', null, null, 'Mở khóa: ' . $d['reason']);
        return response()->json(['message' => 'Đã mở khóa điểm danh ngày ' . date('d/m/Y', strtotime($d['date'])) . '.']);
    }

    /* ================= Lịch tháng ================= */

    public function haMonth(Request $r)
    {
        $c = $this->haCtx($r);
        $month = preg_match('/^\d{4}-\d{2}$/', (string) $r->query('month')) ? $r->query('month') : substr($this->haToday(), 0, 7);
        $from = $month . '-01';
        $to = date('Y-m-t', strtotime($from));
        $ids = $this->haIds($c);
        $wds = $this->haSchoolWds($c['cid']);

        $agg = [];
        foreach (DB::table('sm_att_records')->whereIn('student_id', $ids ?: [0])->whereBetween('att_date', [$from, $to])
            ->selectRaw("att_date, COUNT(*) total, SUM(status='present') present, SUM(status='late') late, SUM(status='excused') excused, SUM(status='unexcused') unexcused")
            ->groupBy('att_date')->get() as $x) {
            $agg[$x->att_date] = $x;
        }
        $locks = DB::table('sm_hr_att_days')->where('class_id', $c['cid'])->whereBetween('att_date', [$from, $to])->pluck('status', 'att_date')->all();

        $days = [];
        $today = $this->haToday();
        for ($t = strtotime($from); $t <= strtotime($to); $t += 86400) {
            $d = date('Y-m-d', $t);
            $a = $agg[$d] ?? null;
            $school = in_array($this->haWd($d), $wds, true);
            $absent = $a ? (int) $a->excused + (int) $a->unexcused : 0;
            $days[] = [
                'date' => $d, 'day' => (int) date('j', $t), 'wd' => (int) date('N', $t), 'school' => $school, 'future' => $d > $today,
                'marked' => $a ? (int) $a->total : 0, 'present' => $a ? (int) $a->present : 0, 'late' => $a ? (int) $a->late : 0,
                'excused' => $a ? (int) $a->excused : 0, 'unexcused' => $a ? (int) $a->unexcused : 0,
                'rate' => $a && (int) $a->total ? round(((int) $a->total - $absent) * 100 / (int) $a->total, 1) : null,
                'locked' => ($locks[$d] ?? null) === 'locked',
                'missing' => $school && $d <= $today && !$a,
            ];
        }
        return response()->json(['month' => $month, 'total_students' => count($ids), 'days' => $days]);
    }

    /* ================= Thống kê theo học sinh ================= */

    public function haStudents(Request $r)
    {
        $c = $this->haCtx($r);
        $month = substr($this->haToday(), 0, 7);
        $from = $month . '-01';
        $to = date('Y-m-t', strtotime($from));
        $set = $this->haSettings($c['cid']);
        $rows = $this->haStudentStats($c, $from, $to);
        $cases = DB::table('sm_hr_att_cases')->where('class_id', $c['cid'])->where('status', '!=', 'resolved')
            ->selectRaw('student_id, COUNT(*) n')->groupBy('student_id')->pluck('n', 'student_id');
        foreach ($rows as &$x) {
            $risk = [];
            if ($x['streak'] >= $set['consecutive_absent']) $risk[] = 'streak';
            if ($x['month']['unexcused'] >= $set['month_unexcused']) $risk[] = 'unexcused';
            if ($x['month']['late'] >= $set['month_late']) $risk[] = 'late';
            if ($x['rate'] !== null && $x['total'] >= 10 && $x['rate'] < $set['year_rate_min']) $risk[] = 'rate';
            $x['risk'] = $risk;
            $x['open_cases'] = (int) ($cases[$x['id']] ?? 0);
        }
        unset($x);
        return response()->json(['month' => $month, 'settings' => $set, 'data' => $rows]);
    }

    public function haStudent(Request $r, int $id)
    {
        $c = $this->haCtx($r);
        $this->haOwn($c, $id);
        $s = DB::table('sm_students')->where('id', $id)->first(['id', 'code', 'full_name', 'gender', 'birth_date']);
        $p = DB::table('sm_student_profiles')->where('student_id', $id)->first();

        $hist = DB::table('sm_att_records')->where('student_id', $id)->where('school_year_id', $c['sy'])
            ->orderByDesc('att_date')->limit(90)->get(['att_date', 'status', 'note']);
        $periodsAbs = DB::table('sm_att_lessons as l')->leftJoin('sm_class_subjects as cs', 'cs.id', '=', 'l.class_subject_id')
            ->leftJoin('sm_subjects as sb', 'sb.id', '=', 'cs.subject_id')
            ->where('l.student_id', $id)->where('l.school_year_id', $c['sy'])->whereIn('l.status', ['late', 'excused', 'unexcused'])
            ->orderByDesc('l.att_date')->orderBy('l.period')->limit(40)
            ->get(['l.att_date', 'l.period', 'l.status', 'sb.name as subject']);
        $leaves = DB::table('sm_att_leaves')->where('student_id', $id)->orderByDesc('id')->limit(20)
            ->get(['id', 'leave_type', 'from_date', 'to_date', 'reason', 'status', 'reviewer_note']);
        $cases = DB::table('sm_hr_att_cases')->where('class_id', $c['cid'])->where('student_id', $id)->orderByDesc('id')->get();

        $stat = collect($this->haStudentStats($c, substr($this->haToday(), 0, 7) . '-01', date('Y-m-t')))->firstWhere('id', $id);

        // theo tháng (để vẽ biểu đồ)
        $byMonth = [];
        foreach ($hist as $h) {
            $m = substr($h->att_date, 0, 7);
            $byMonth[$m] = $byMonth[$m] ?? ['month' => $m, 'present' => 0, 'late' => 0, 'excused' => 0, 'unexcused' => 0];
            $byMonth[$m][$h->status]++;
        }
        ksort($byMonth);

        $contacts = [];
        if ($p) {
            foreach ([['father', 'Bố', $p->father_name, $p->father_phone], ['mother', 'Mẹ', $p->mother_name, $p->mother_phone],
                ['guardian', 'Người giám hộ', $p->guardian_name, $p->guardian_phone], ['student', 'Học sinh', $s->full_name, $p->phone]] as [$k, $lab, $nm, $ph]) {
                $phone = $this->haPhone($ph);
                if ($nm || $phone) $contacts[] = ['key' => $k, 'label' => $lab, 'name' => $nm, 'phone' => $phone];
            }
        }

        return response()->json([
            'student' => ['id' => (int) $s->id, 'code' => $s->code, 'name' => $s->full_name, 'gender' => $this->haGender($s->gender), 'birth_date' => $s->birth_date],
            'stats' => $stat, 'history' => $hist, 'lesson_issues' => array_map(fn ($x) => (array) $x, $periodsAbs->all()),
            'leaves' => $leaves, 'cases' => $cases, 'months' => array_values($byMonth), 'contacts' => $contacts,
        ]);
    }

    /* ================= Đơn xin nghỉ ================= */

    public function haLeaves(Request $r)
    {
        $c = $this->haCtx($r);
        $ids = $this->haIds($c);
        $status = $r->query('status');
        $q = DB::table('sm_att_leaves as l')->join('sm_students as s', 's.id', '=', 'l.student_id')->whereIn('l.student_id', $ids ?: [0]);
        if (in_array($status, ['pending', 'approved', 'rejected', 'cancelled'], true)) $q->where('l.status', $status);
        $rows = $q->orderByRaw("FIELD(l.status,'pending','approved','rejected','cancelled')")->orderByDesc('l.from_date')->limit(200)
            ->get(['l.id', 'l.student_id', 's.full_name', 's.code', 'l.leave_type', 'l.from_date', 'l.to_date', 'l.reason', 'l.status', 'l.reviewer_note', 'l.reviewed_at', 'l.created_at']);
        $counts = DB::table('sm_att_leaves')->whereIn('student_id', $ids ?: [0])->selectRaw('status, COUNT(*) n')->groupBy('status')->pluck('n', 'status');
        return response()->json(['counts' => $counts, 'data' => $rows]);
    }

    /** Khi duyệt đơn nghỉ: điền "có phép" cho các ngày đã qua nằm trong đơn mà em đang bị ghi "không phép". */
    public function haApplyLeave(Request $r, int $id)
    {
        $c = $this->haCtx($r);
        $lv = DB::table('sm_att_leaves')->where('id', $id)->first();
        abort_unless($lv, 404, 'Không tìm thấy đơn xin nghỉ.');
        $this->haOwn($c, (int) $lv->student_id);
        abort_unless($lv->status === 'approved', 422, 'Chỉ áp dụng cho đơn đã được duyệt.');
        $n = 0;
        $rows = DB::table('sm_att_records')->where('student_id', $lv->student_id)->where('status', 'unexcused')
            ->whereBetween('att_date', [$lv->from_date, $lv->to_date])->get(['att_date']);
        foreach ($rows as $x) {
            if ($this->haIsLocked($c, $x->att_date)) continue;
            DB::table('sm_att_records')->where('student_id', $lv->student_id)->where('att_date', $x->att_date)
                ->update(['status' => 'excused', 'note' => 'Nghỉ có phép (đơn #' . $id . ')', 'recorded_by' => $c['uid'], 'updated_at' => now()]);
            $this->haLog($c, (int) $lv->student_id, $x->att_date, 'mark', 'unexcused', 'excused', 'Áp dụng đơn nghỉ #' . $id);
            $n++;
        }
        return response()->json(['message' => $n ? "Đã chuyển $n ngày sang \"nghỉ có phép\"." : 'Không có ngày nào cần chuyển (hoặc ngày đã chốt sổ).', 'updated' => $n]);
    }

    /* ================= Cảnh báo ================= */

    public function haAlerts(Request $r)
    {
        $c = $this->haCtx($r);
        $set = $this->haSettings($c['cid']);
        $month = substr($this->haToday(), 0, 7);
        $rows = $this->haStudentStats($c, $month . '-01', date('Y-m-t'));
        $out = [];
        foreach ($rows as $x) {
            if ($x['streak'] >= $set['consecutive_absent']) {
                $out[] = ['type' => 'streak', 'level' => $x['streak'] >= $set['consecutive_absent'] + 2 ? 'urgent' : 'high', 'student_id' => $x['id'], 'name' => $x['name'], 'code' => $x['code'],
                    'title' => 'Vắng liên tiếp ' . $x['streak'] . ' buổi', 'detail' => 'Cần liên hệ phụ huynh để nắm lý do.'];
            }
            if ($x['month']['unexcused'] >= $set['month_unexcused']) {
                $out[] = ['type' => 'unexcused', 'level' => 'high', 'student_id' => $x['id'], 'name' => $x['name'], 'code' => $x['code'],
                    'title' => 'Vắng không phép ' . $x['month']['unexcused'] . ' buổi trong tháng', 'detail' => 'Vượt ngưỡng ' . $set['month_unexcused'] . ' buổi/tháng.'];
            }
            if ($x['month']['late'] >= $set['month_late']) {
                $out[] = ['type' => 'late', 'level' => 'normal', 'student_id' => $x['id'], 'name' => $x['name'], 'code' => $x['code'],
                    'title' => 'Đi muộn ' . $x['month']['late'] . ' lần trong tháng', 'detail' => 'Vượt ngưỡng ' . $set['month_late'] . ' lần/tháng.'];
            }
            if ($x['rate'] !== null && $x['total'] >= 10 && $x['rate'] < $set['year_rate_min']) {
                $out[] = ['type' => 'rate', 'level' => $x['rate'] < $set['year_rate_min'] - 10 ? 'urgent' : 'high', 'student_id' => $x['id'], 'name' => $x['name'], 'code' => $x['code'],
                    'title' => 'Chuyên cần cả năm ' . $x['rate'] . '%', 'detail' => 'Thấp hơn mức tối thiểu ' . $set['year_rate_min'] . '%.'];
            }
        }
        // ngày học chưa điểm danh trong 14 ngày gần đây
        $ids = $this->haIds($c);
        $wds = $this->haSchoolWds($c['cid']);
        $have = DB::table('sm_att_records')->whereIn('student_id', $ids ?: [0])->where('att_date', '>=', date('Y-m-d', strtotime('-14 days')))->distinct()->pluck('att_date')->all();
        $locked = DB::table('sm_hr_att_days')->where('class_id', $c['cid'])->where('status', 'locked')->pluck('att_date')->all();
        for ($i = 0; $i < 14; $i++) {
            $d = date('Y-m-d', strtotime($this->haToday() . " -$i days"));
            if (!in_array($this->haWd($d), $wds, true)) continue;
            if (!in_array($d, $have, true)) {
                $out[] = ['type' => 'missing', 'level' => $i === 0 ? 'normal' : 'high', 'student_id' => null, 'name' => null, 'code' => null, 'date' => $d,
                    'title' => 'Chưa điểm danh ' . $this->haDow($d) . ' ' . date('d/m', strtotime($d)), 'detail' => 'Ngày học này chưa có dữ liệu điểm danh.'];
            } elseif ($i > 0 && !in_array($d, $locked, true)) {
                $out[] = ['type' => 'unlocked', 'level' => 'normal', 'student_id' => null, 'name' => null, 'code' => null, 'date' => $d,
                    'title' => 'Chưa chốt sổ ' . $this->haDow($d) . ' ' . date('d/m', strtotime($d)), 'detail' => 'Đã điểm danh nhưng chưa chốt sổ.'];
            }
        }
        $rank = ['urgent' => 0, 'high' => 1, 'normal' => 2];
        usort($out, fn ($a, $b) => $rank[$a['level']] <=> $rank[$b['level']]);
        return response()->json(['count' => count($out), 'data' => $out]);
    }

    /* ================= Hồ sơ theo dõi (cases) ================= */

    public function haCases(Request $r)
    {
        $c = $this->haCtx($r);
        $q = DB::table('sm_hr_att_cases as k')->join('sm_students as s', 's.id', '=', 'k.student_id')->where('k.class_id', $c['cid']);
        if (in_array($r->query('status'), self::CSTATUS, true)) $q->where('k.status', $r->query('status'));
        $rows = $q->orderByRaw("FIELD(k.status,'open','monitoring','resolved')")->orderByRaw("FIELD(k.priority,'urgent','high','normal')")->orderByDesc('k.id')
            ->get(['k.*', 's.full_name', 's.code']);
        return response()->json(['data' => $rows]);
    }

    private function haCaseRules(): array
    {
        return [
            'student_id' => 'required|integer',
            'reason_type' => 'required|in:' . implode(',', self::REASONS),
            'title' => 'required|string|max:150',
            'detail' => 'nullable|string|max:3000',
            'action_plan' => 'nullable|string|max:500',
            'priority' => 'required|in:' . implode(',', self::PRIOR),
            'due_date' => 'nullable|date_format:Y-m-d',
        ];
    }

    public function haCaseStore(Request $r)
    {
        $c = $this->haCtx($r);
        $d = $r->validate($this->haCaseRules());
        $this->haOwn($c, (int) $d['student_id']);
        $id = DB::table('sm_hr_att_cases')->insertGetId($d + [
            'school_year_id' => $c['sy'], 'class_id' => $c['cid'], 'teacher_id' => $c['tid'], 'status' => 'open',
            'created_at' => now(), 'updated_at' => now(),
        ]);
        $this->haLog($c, (int) $d['student_id'], null, 'case', null, null, 'Mở hồ sơ theo dõi: ' . $d['title']);
        return response()->json(['message' => 'Đã mở hồ sơ theo dõi.', 'id' => $id], 201);
    }

    public function haCaseUpdate(Request $r, int $id)
    {
        $c = $this->haCtx($r);
        $row = DB::table('sm_hr_att_cases')->where('id', $id)->where('class_id', $c['cid'])->first();
        abort_unless($row, 404, 'Không tìm thấy hồ sơ.');
        $rules = collect($this->haCaseRules())->except('student_id')->map(fn ($v) => 'sometimes|' . $v)->all();
        $rules['status'] = 'sometimes|in:' . implode(',', self::CSTATUS);
        $rules['resolved_note'] = 'nullable|string|max:255';
        $d = $r->validate($rules);
        if (($d['status'] ?? null) === 'resolved') {
            $d['resolved_at'] = now();
        } elseif (isset($d['status'])) {
            $d['resolved_at'] = null;
        }
        $d['updated_at'] = now();
        DB::table('sm_hr_att_cases')->where('id', $id)->update($d);
        $this->haLog($c, (int) $row->student_id, null, 'case', $row->status, $d['status'] ?? $row->status, 'Cập nhật hồ sơ: ' . $row->title);
        return response()->json(['message' => 'Đã cập nhật hồ sơ.']);
    }

    public function haCaseDelete(Request $r, int $id)
    {
        $c = $this->haCtx($r);
        $row = DB::table('sm_hr_att_cases')->where('id', $id)->where('class_id', $c['cid'])->first();
        abort_unless($row, 404, 'Không tìm thấy hồ sơ.');
        DB::table('sm_hr_att_cases')->where('id', $id)->delete();
        $this->haLog($c, (int) $row->student_id, null, 'case', $row->status, null, 'Xóa hồ sơ: ' . $row->title);
        return response()->json(['message' => 'Đã xóa hồ sơ.']);
    }

    /* ================= Liên hệ phụ huynh ================= */

    public function haNotify(Request $r)
    {
        $c = $this->haCtx($r);
        abort_unless(Schema::hasTable('sm_hr_contact_logs'), 503, 'Chưa tạo bảng sm_hr_contact_logs. Hãy chạy file backend/database/sql/06_homeroom_students.sql.');
        $d = $r->validate([
            'student_id' => 'required|integer',
            'contact_with' => 'required|in:father,mother,guardian,student',
            'channel' => 'required|in:call,sms,zalo,meeting,visit,other',
            'outcome' => 'required|in:reached,no_answer,promised,refused',
            'content' => 'nullable|string|max:2000',
            'follow_up_date' => 'nullable|date_format:Y-m-d',
        ]);
        $this->haOwn($c, (int) $d['student_id']);
        $id = DB::table('sm_hr_contact_logs')->insertGetId($d + [
            'school_year_id' => $c['sy'], 'class_id' => $c['cid'], 'teacher_id' => $c['tid'], 'topic' => 'Điểm danh / chuyên cần',
            'created_at' => now(), 'updated_at' => now(),
        ]);
        $this->haLog($c, (int) $d['student_id'], null, 'notify', null, null, 'Liên hệ phụ huynh (' . $d['channel'] . ')');
        return response()->json(['message' => 'Đã ghi nhận lần liên hệ phụ huynh.', 'id' => $id], 201);
    }

    /* ================= Cài đặt & nhật ký ================= */

    public function haSettingsShow(Request $r)
    {
        $c = $this->haCtx($r);
        return response()->json(['settings' => $this->haSettings($c['cid'])]);
    }

    public function haSettingsSave(Request $r)
    {
        $c = $this->haCtx($r);
        $d = $r->validate([
            'consecutive_absent' => 'required|integer|min:1|max:30',
            'month_unexcused' => 'required|integer|min:1|max:30',
            'month_late' => 'required|integer|min:1|max:60',
            'year_rate_min' => 'required|integer|min:50|max:100',
            'auto_remind_lock' => 'required|boolean',
        ]);
        DB::table('sm_hr_att_settings')->updateOrInsert(['class_id' => $c['cid']], $d + ['updated_at' => now()]);
        $this->haLog($c, null, null, 'settings', null, null, 'Cập nhật ngưỡng cảnh báo');
        return response()->json(['message' => 'Đã lưu cài đặt cảnh báo.', 'settings' => $this->haSettings($c['cid'])]);
    }

    public function haLogs(Request $r)
    {
        $c = $this->haCtx($r);
        $rows = DB::table('sm_hr_att_logs as g')->leftJoin('sm_students as s', 's.id', '=', 'g.student_id')
            ->where('g.class_id', $c['cid'])->orderByDesc('g.id')->limit(150)
            ->get(['g.id', 'g.action', 'g.att_date', 'g.old_status', 'g.new_status', 'g.message', 'g.created_at', 's.full_name', 's.code']);
        return response()->json(['data' => $rows]);
    }

    /* ================= Xuất báo cáo ================= */

    /** CSV (mở bằng Excel được, có BOM UTF-8): mỗi dòng một học sinh, mỗi cột một ngày trong khoảng. */
    public function haExport(Request $r)
    {
        $c = $this->haCtx($r);
        $from = $this->haOkDate($r->query('from')) ? $r->query('from') : date('Y-m-01');
        $to = $this->haOkDate($r->query('to')) ? $r->query('to') : date('Y-m-t');
        abort_if($to < $from || strtotime($to) - strtotime($from) > 62 * 86400, 422, 'Khoảng ngày không hợp lệ (tối đa 62 ngày).');
        $ids = $this->haIds($c);
        $stu = DB::table('sm_students')->whereIn('id', $ids ?: [0])->orderByRaw("SUBSTRING_INDEX(full_name, ' ', -1), full_name")->get(['id', 'code', 'full_name']);
        $map = [];
        $dates = [];
        foreach (DB::table('sm_att_records')->whereIn('student_id', $ids ?: [0])->whereBetween('att_date', [$from, $to])->orderBy('att_date')->get(['student_id', 'att_date', 'status']) as $x) {
            $map[(int) $x->student_id][$x->att_date] = $x->status;
            $dates[$x->att_date] = true;
        }
        $dates = array_keys($dates);
        $sym = ['present' => 'x', 'late' => 'M', 'excused' => 'P', 'unexcused' => 'K'];

        $fn = 'diem-danh-' . $c['class']->name . '-' . $from . '_' . $to . '.csv';
        return response()->streamDownload(function () use ($stu, $dates, $map, $sym) {
            $o = fopen('php://output', 'w');
            fwrite($o, "\xEF\xBB\xBF");
            fputcsv($o, array_merge(['STT', 'Mã HS', 'Họ và tên'], array_map(fn ($d) => date('d/m', strtotime($d)), $dates), ['Có mặt', 'Muộn', 'Có phép', 'Không phép']));
            $i = 0;
            foreach ($stu as $s) {
                $i++;
                $cnt = ['present' => 0, 'late' => 0, 'excused' => 0, 'unexcused' => 0];
                $line = [$i, $s->code, $s->full_name];
                foreach ($dates as $d) {
                    $v = $map[(int) $s->id][$d] ?? null;
                    $line[] = $v ? $sym[$v] : '';
                    if ($v) $cnt[$v]++;
                }
                fputcsv($o, array_merge($line, array_values($cnt)));
            }
            fputcsv($o, []);
            fputcsv($o, ['Chú thích: x = có mặt, M = đi muộn, P = vắng có phép, K = vắng không phép']);
            fclose($o);
        }, $fn, ['Content-Type' => 'text/csv; charset=UTF-8']);
    }
}
