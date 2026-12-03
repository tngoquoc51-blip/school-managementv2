<?php

namespace Modules\AdmissionsDesk\Services;

use Illuminate\Support\Facades\DB;

/** Hàm dùng chung cho module Hồ sơ tuyển sinh. */
class AdmissionsService
{
    public const STATUS = ['new' => 'Mới đăng ký', 'contacted' => 'Đã liên hệ', 'invited' => 'Mời nộp hồ sơ', 'enrolled' => 'Đã nhập học', 'rejected' => 'Chưa phù hợp'];
    public const PRIORITY = ['normal' => 'Bình thường', 'high' => 'Ưu tiên', 'urgent' => 'Khẩn'];
    public const SOURCE = ['website' => 'Website', 'walkin' => 'Đến trực tiếp', 'phone' => 'Điện thoại', 'event' => 'Ngày hội tuyển sinh', 'referral' => 'Người quen giới thiệu', 'system' => 'Từ hồ sơ học sinh'];
    public const DOCS = [
        'hocba' => 'Học bạ THCS', 'khaisinh' => 'Giấy khai sinh', 'cccd_ph' => 'CCCD phụ huynh', 'anh' => 'Ảnh 3x4',
        'bang_thcs' => 'Bằng / giấy chứng nhận tốt nghiệp THCS', 'xacnhan' => 'Giấy xác nhận ưu tiên', 'cutru' => 'Xác nhận cư trú',
    ];
    public const EVENT_KIND = [
        'call' => 'Gọi điện', 'sms' => 'Nhắn SMS', 'zalo' => 'Nhắn Zalo', 'email' => 'Email', 'visit' => 'Đến trường', 'note' => 'Ghi chú',
        'status' => 'Đổi trạng thái', 'doc' => 'Hồ sơ giấy', 'exam' => 'Xét tuyển', 'task' => 'Nhắc việc', 'enroll' => 'Nhập học', 'system' => 'Hệ thống',
    ];
    public const MANUAL_KINDS = ['call', 'sms', 'zalo', 'email', 'visit', 'note'];

    public static function now(): string
    {
        return now()->format('Y-m-d H:i:s');
    }

    public static function log(int $admissionId, string $kind, string $body, string $actor): void
    {
        DB::table('sm_adm_events')->insert(['admission_id' => $admissionId, 'kind' => $kind, 'body' => mb_substr($body, 0, 1000), 'actor' => mb_substr($actor, 0, 80), 'created_at' => self::now()]);
    }

    public static function ensureMeta(int $id): void
    {
        DB::table('sm_adm_meta')->insertOrIgnore(['admission_id' => $id, 'updated_at' => self::now()]);
    }

    /** Mã hồ sơ mới: TS2026-00001 (tối đa 14 ký tự). */
    public static function nextCode(): string
    {
        $prefix = 'TS' . now()->format('Y') . '-';
        $max = (int) DB::table('sm_admissions')->where('code', 'like', $prefix . '%')->selectRaw('MAX(CAST(SUBSTRING(code, ?) AS UNSIGNED)) AS m', [strlen($prefix) + 1])->value('m');
        return $prefix . str_pad((string) ($max + 1), 5, '0', STR_PAD_LEFT);
    }

    /** Truy vấn danh sách: hồ sơ + thông tin bổ sung + các số đếm. */
    public static function listQuery()
    {
        $now = self::now();
        return DB::table('sm_admissions as a')
            ->leftJoin('sm_adm_meta as m', 'm.admission_id', '=', 'a.id')
            ->leftJoin('sm_students as st', 'st.id', '=', 'm.student_id')
            ->leftJoin('sm_classes as c', 'c.id', '=', 'm.class_id')
            ->selectRaw("a.*, m.priority, m.is_starred, m.assigned_to, m.source, m.score_math, m.score_lit, m.score_eng, m.bonus,
                m.interview_at, m.interview_result, m.interview_note, m.student_id, m.class_id, m.enrolled_at, m.enrolled_by,
                st.code AS student_code, c.name AS class_name,
                (SELECT COUNT(*) FROM sm_adm_docs d WHERE d.admission_id = a.id) AS docs_count,
                (SELECT COUNT(*) FROM sm_adm_tasks t WHERE t.admission_id = a.id AND t.done = 0) AS tasks_open,
                (SELECT COUNT(*) FROM sm_adm_tasks t WHERE t.admission_id = a.id AND t.done = 0 AND t.due_at < '$now') AS tasks_overdue,
                (SELECT MAX(e.created_at) FROM sm_adm_events e WHERE e.admission_id = a.id AND e.kind NOT IN ('system','status')) AS last_contact_at");
    }

    public static function total($r): ?float
    {
        if ($r->score_math === null && $r->score_lit === null && $r->score_eng === null) {
            return null;
        }
        return round((float) $r->score_math + (float) $r->score_lit + (float) $r->score_eng + (float) $r->bonus, 2);
    }

    public static function cast($r): array
    {
        return [
            'id' => (int) $r->id, 'code' => $r->code, 'full_name' => $r->full_name, 'dob' => $r->dob, 'gender' => $r->gender,
            'middle_school' => $r->middle_school, 'parent_name' => $r->parent_name, 'phone' => $r->phone, 'email' => $r->email,
            'track' => $r->track, 'note' => $r->note, 'status' => $r->status, 'status_label' => self::STATUS[$r->status] ?? $r->status,
            'status_note' => $r->status_note, 'created_at' => $r->created_at, 'updated_at' => $r->updated_at,
            'priority' => $r->priority ?? 'normal', 'is_starred' => (bool) ($r->is_starred ?? 0), 'assigned_to' => $r->assigned_to ?? null,
            'source' => $r->source ?? 'website', 'source_label' => self::SOURCE[$r->source ?? 'website'] ?? 'Website',
            'score_math' => $r->score_math === null ? null : (float) $r->score_math, 'score_lit' => $r->score_lit === null ? null : (float) $r->score_lit,
            'score_eng' => $r->score_eng === null ? null : (float) $r->score_eng, 'bonus' => (float) ($r->bonus ?? 0), 'score_total' => self::total($r),
            'interview_at' => $r->interview_at ?? null, 'interview_result' => $r->interview_result ?? null, 'interview_note' => $r->interview_note ?? null,
            'student_id' => ($r->student_id ?? null) ? (int) $r->student_id : null, 'student_code' => $r->student_code ?? null,
            'class_id' => ($r->class_id ?? null) ? (int) $r->class_id : null, 'class_name' => $r->class_name ?? null,
            'enrolled_at' => $r->enrolled_at ?? null, 'enrolled_by' => $r->enrolled_by ?? null,
            'docs_count' => (int) ($r->docs_count ?? 0), 'docs_total' => count(self::DOCS), 'tasks_open' => (int) ($r->tasks_open ?? 0),
            'tasks_overdue' => (int) ($r->tasks_overdue ?? 0), 'last_contact_at' => $r->last_contact_at ?? null,
        ];
    }

    /** Hồ sơ có thể trùng: cùng số điện thoại hoặc cùng họ tên + ngày sinh. */
    public static function duplicates(object $a): array
    {
        return DB::table('sm_admissions')->where('id', '<>', $a->id)
            ->where(function ($w) use ($a) {
                if ($a->phone !== '') { $w->where('phone', $a->phone); }
                $w->orWhere(function ($x) use ($a) { $x->where('full_name', $a->full_name)->where('dob', $a->dob); });
            })->orderByDesc('id')->limit(10)->get(['id', 'code', 'full_name', 'dob', 'phone', 'status', 'created_at'])
            ->map(fn ($d) => ['id' => (int) $d->id, 'code' => $d->code, 'full_name' => $d->full_name, 'dob' => $d->dob, 'phone' => $d->phone,
                'status' => $d->status, 'status_label' => self::STATUS[$d->status] ?? $d->status, 'created_at' => $d->created_at,
                'same' => ($a->phone !== '' && $d->phone === $a->phone) ? 'phone' : 'name'])->all();
    }

    public static function vnPhone(?string $p): string
    {
        return preg_replace('/\D+/', '', (string) $p) ?? '';
    }
}
