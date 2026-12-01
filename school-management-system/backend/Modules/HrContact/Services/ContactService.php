<?php

namespace Modules\HrContact\Services;

use Carbon\Carbon;
use Illuminate\Support\Facades\Crypt;
use Illuminate\Support\Facades\DB;

/**
 * Lõi "Liên hệ phụ huynh" của giáo viên chủ nhiệm.
 * Danh bạ lấy từ sm_student_profiles (SĐT đã mã hóa → giải mã bằng APP_KEY), sổ liên lạc ở sm_hr_contact_logs,
 * dấu hiệu cần liên hệ lấy từ cùng nguồn với Dashboard (điểm, vắng, hạnh kiểm, kỷ luật, học phí).
 */
class ContactService
{
    public const CHANNELS = ['call' => 'Gọi điện', 'sms' => 'Tin nhắn SMS', 'zalo' => 'Zalo', 'message' => 'Cổng phụ huynh', 'meeting' => 'Gặp trực tiếp', 'home_visit' => 'Thăm gia đình', 'email' => 'Email'];
    public const OUTCOMES = ['success' => 'Trao đổi thành công', 'no_answer' => 'Không liên lạc được', 'promised' => 'Phụ huynh hứa phối hợp', 'callback' => 'Hẹn gọi lại', 'refused' => 'Phụ huynh không hợp tác', 'wrong_number' => 'Sai số điện thoại'];
    public const WITH = ['father' => 'Bố', 'mother' => 'Mẹ', 'guardian' => 'Người giám hộ', 'student' => 'Học sinh', 'other' => 'Khác'];
    public const TOPICS = ['Vắng học', 'Kết quả học tập', 'Hạnh kiểm – kỷ luật', 'Học phí', 'Sức khỏe', 'Họp phụ huynh', 'Khen ngợi – tiến bộ', 'Hoàn cảnh gia đình', 'Khác'];
    public const FLAG_WEIGHT = ['hoc_luc' => 3, 'vang_khong_phep' => 3, 'hanh_kiem' => 3, 'nhieu_mon_yeu' => 2, 'ky_luat' => 2, 'cong_no' => 1];
    public const FLAG_TEMPLATE = ['vang_khong_phep' => 'absent', 'hoc_luc' => 'grades', 'nhieu_mon_yeu' => 'grades', 'hanh_kiem' => 'discipline', 'ky_luat' => 'discipline', 'cong_no' => 'fee'];

    /* ------------------------------------------------------------------ số điện thoại */

    public function phone($v): ?string
    {
        if ($v === null || $v === '') return null;
        try { $p = Crypt::decryptString((string) $v); } catch (\Throwable) { $p = preg_match('/^\+?\d[\d\s.]{7,}$/', (string) $v) ? (string) $v : null; }
        $p = $p ? preg_replace('/[^\d+]/', '', $p) : null;
        return $p ?: null;
    }

    public static function mask(?string $p): ?string
    {
        if (! $p) return null;
        return strlen($p) <= 6 ? str_repeat('•', strlen($p)) : substr($p, 0, 3) . str_repeat('•', max(3, strlen($p) - 6)) . substr($p, -3);
    }

    /** Hồ sơ phụ huynh của một học sinh (bố, mẹ, giám hộ, khẩn cấp). $reveal=false → che số. */
    public function parentsOf(?object $p, bool $reveal = false): array
    {
        $out = [];
        $defs = [['father', 'Bố', 'father_name', 'father_job', 'father_phone', 'father_birth_year'], ['mother', 'Mẹ', 'mother_name', 'mother_job', 'mother_phone', 'mother_birth_year'],
            ['guardian', 'Người giám hộ', 'guardian_name', null, 'guardian_phone', null], ['emergency', 'Liên hệ khẩn cấp', 'emergency_name', null, 'emergency_phone', null]];
        foreach ($defs as [$k, $label, $nameCol, $jobCol, $phoneCol, $byCol]) {
            $name = $p->$nameCol ?? null; $phone = $p ? $this->phone($p->$phoneCol ?? null) : null;
            if (! $name && ! $phone) continue;
            if ($k === 'emergency' && collect($out)->contains(fn ($x) => ($phone && $x['_raw'] === $phone) || ($name && $x['name'] === $name))) continue; // trùng bố/mẹ → bỏ
            $out[] = ['kind' => $k, 'label' => $k === 'guardian' && ! empty($p->guardian_relation) ? "Giám hộ ({$p->guardian_relation})" : ($k === 'emergency' && ! empty($p->emergency_relation) ? "Khẩn cấp ({$p->emergency_relation})" : $label),
                'name' => $name, 'job' => $jobCol ? ($p->$jobCol ?? null) : null, 'birth_year' => $byCol ? ($p->$byCol ?? null) : null,
                'has_phone' => (bool) $phone, 'phone' => $phone ? ($reveal ? $phone : self::mask($phone)) : null, '_raw' => $phone];
        }
        return array_map(function ($x) { unset($x['_raw']); return $x; }, $out);
    }

    /* ------------------------------------------------------------------ dữ liệu lớp */

    public function students(int $classId): array
    {
        return DB::table('sm_enrollments as e')->join('sm_students as s', 's.id', '=', 'e.student_id')->leftJoin('sm_student_profiles as p', 'p.student_id', '=', 's.id')
            ->where('e.class_id', $classId)->where('s.status', 'active')->orderBy('s.code')
            ->get(['s.id', 's.code', 's.full_name', 's.gender', 's.birth_date', 'p.father_name', 'p.father_job', 'p.father_phone', 'p.father_birth_year', 'p.mother_name', 'p.mother_job', 'p.mother_phone', 'p.mother_birth_year',
                'p.guardian_name', 'p.guardian_relation', 'p.guardian_phone', 'p.emergency_name', 'p.emergency_relation', 'p.emergency_phone'])->all();
    }

    /** Dữ liệu học tập/chuyên cần/hạnh kiểm/học phí của từng học sinh (dùng chung lõi với Dashboard nếu có). */
    public function facts(array $ctx): array
    {
        $cls = \Modules\Dashboard\Services\DashboardService::class;
        if (! class_exists($cls)) return [];
        try {
            return app($cls)->facts(['year' => (int) $ctx['year_id'], 'year_label' => '', 'year_start' => null, 'year_end' => null, 'sem' => (int) $ctx['semester'], 'fresh' => false]);
        } catch (\Throwable) { return []; }
    }

    public function flagLabel(string $k): string
    {
        $cls = \Modules\Dashboard\Services\DashboardService::class;
        return (class_exists($cls) ? ($cls::FLAG_LABELS[$k] ?? null) : null) ?? $k;
    }

    /** Thống kê liên hệ theo học sinh: số lần 30 ngày, lần cuối, hẹn liên hệ lại quá hạn. */
    public function contactStats(int $classId): array
    {
        $now = now();
        $rows = DB::table('sm_hr_contact_logs')->where('class_id', $classId)->groupBy('student_id')
            ->selectRaw("student_id, COUNT(*) total, MAX(created_at) last_at, SUM(created_at >= ?) n30, SUM(follow_up_date IS NOT NULL AND follow_up_done = 0 AND follow_up_date <= ?) due", [$now->copy()->subDays(30), $now->toDateString()])->get()->keyBy('student_id');
        $apt = DB::table('sm_hr_appointments')->where('class_id', $classId)->where('status', 'scheduled')->where('scheduled_at', '>=', $now)->groupBy('student_id')->selectRaw('student_id, MIN(scheduled_at) next_at')->pluck('next_at', 'student_id');
        return ['logs' => $rows, 'next_appointment' => $apt];
    }

    /** Danh sách "nên liên hệ ngay" kèm lý do và mẫu tin gợi ý. */
    public function suggestions(array $ctx, ?array $students = null): array
    {
        $students ??= $this->students($ctx['class_id']); $facts = $this->facts($ctx); $st = $this->contactStats($ctx['class_id']);
        $leaves = DB::table('sm_leave_requests')->where('status', 'pending')->whereIn('student_id', array_column($students, 'id'))->pluck('student_id')->flip();
        $out = [];
        foreach ($students as $s) {
            $f = $facts[$s->id] ?? null; $c = $st['logs'][$s->id] ?? null; $score = 0; $reasons = []; $tpl = null;
            foreach (($f['flags'] ?? []) as $flag) {
                $score += self::FLAG_WEIGHT[$flag] ?? 1; $reasons[] = ['key' => $flag, 'label' => $this->flagLabel($flag), 'tone' => 'warn'];
                $tpl ??= self::FLAG_TEMPLATE[$flag] ?? null;
            }
            if ($c && (int) $c->due > 0) { $score += 4; array_unshift($reasons, ['key' => 'follow_up', 'label' => 'Đến hạn liên hệ lại', 'tone' => 'bad']); }
            if (! $c) { $score += 2; $reasons[] = ['key' => 'never', 'label' => 'Chưa từng liên hệ phụ huynh', 'tone' => 'info']; }
            elseif (Carbon::parse($c->last_at)->lt(now()->subDays(45))) { $score += 1; $reasons[] = ['key' => 'stale', 'label' => 'Hơn 45 ngày chưa liên hệ', 'tone' => 'info']; }
            if (isset($leaves[$s->id])) { $score += 1; $reasons[] = ['key' => 'leave', 'label' => 'Có đơn xin nghỉ chờ phản hồi', 'tone' => 'info']; }
            $par = $this->parentsOf($s);
            if (! collect($par)->contains(fn ($x) => $x['has_phone'])) { $score += 1; $reasons[] = ['key' => 'no_phone', 'label' => 'Thiếu số điện thoại phụ huynh', 'tone' => 'bad']; }
            if ($score > 0) $out[] = ['student_id' => (int) $s->id, 'code' => $s->code, 'name' => $s->full_name, 'score' => $score, 'reasons' => $reasons, 'template' => $tpl ?? 'general',
                'last_contact' => $c->last_at ?? null, 'avg' => $f['avg'] ?? null, 'att_rate' => $f['att_rate'] ?? null, 'unexcused' => $f['unexcused'] ?? 0];
        }
        usort($out, fn ($a, $b) => $b['score'] <=> $a['score'] ?: strcmp($a['code'], $b['code']));
        return $out;
    }

    public function render(string $text, object $student, array $ctx): string
    {
        return strtr($text, ['{ten_hoc_sinh}' => $student->full_name, '{lop}' => $ctx['class']['name'] ?? '', '{ten_gv}' => $ctx['staff']['name'] ?? 'Giáo viên chủ nhiệm', '{ngay}' => now()->format('d/m/Y')]);
    }

    /** Gửi một dòng vào cổng học sinh/phụ huynh (bảng notifications, user_id = tài khoản học sinh). Trả về [id|null]. */
    public function notify(int $studentId, string $title, string $body, string $type = 'homeroom_contact'): ?int
    {
        $acc = DB::table('sm_accounts')->where('student_id', $studentId)->where('status', 'active')->value('id');
        if (! $acc) return null;
        return (int) DB::table('notifications')->insertGetId(['user_id' => $acc, 'title' => mb_substr($title, 0, 255), 'body' => $body, 'type' => $type, 'link' => null, 'is_read' => 0, 'created_at' => now(), 'updated_at' => now()]);
    }
}
