<?php

namespace Modules\NoticeCenter\Support;

/** Hằng số dùng chung của module. */
final class NoticeMeta
{
    public const CATEGORIES = [
        'general' => 'Thông báo chung', 'academic' => 'Học tập', 'exam' => 'Thi – kiểm tra', 'schedule' => 'Lịch & sự kiện nhà trường',
        'conduct' => 'Nề nếp – khen thưởng', 'fee' => 'Học phí', 'event' => 'Họp – hoạt động', 'homeroom' => 'Công tác chủ nhiệm', 'system' => 'Hệ thống',
    ];
    public const PRIORITIES = ['low' => 'Thấp', 'normal' => 'Bình thường', 'high' => 'Quan trọng', 'urgent' => 'Khẩn'];
    public const STATUSES = ['draft' => 'Bản nháp', 'scheduled' => 'Đã lên lịch', 'sent' => 'Đã gửi', 'recalled' => 'Đã thu hồi'];
    public const AUDIENCES = ['all', 'all_students', 'all_teachers', 'homeroom_teachers', 'grade', 'class', 'students', 'at_risk'];
    public const LEVELS = ['Tốt', 'Khá', 'Đạt', 'Chưa đạt'];
    public const SEMESTERS = [1 => 'Học kỳ 1', 2 => 'Học kỳ 2', 3 => 'Cả năm'];

    /** Thay các biến {hoc_ky}, {nam_hoc}, {ngay} trong tiêu đề / nội dung. */
    public static function fill(string $text, string $yearLabel, ?int $semester = null): string
    {
        $sem = $semester && isset(self::SEMESTERS[$semester]) ? self::SEMESTERS[$semester] : 'học kỳ này';

        return strtr($text, ['{hoc_ky}' => $sem, '{nam_hoc}' => $yearLabel, '{ngay}' => date('d/m/Y')]);
    }
}
