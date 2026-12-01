<?php

/** Cấu hình module Nhân sự (Ban Giám hiệu): nhãn tiếng Việt, định mức giờ dạy, ngưỡng cảnh báo, xếp loại. */
return [
    'categories' => ['bgh' => 'Ban Giám hiệu', 'teacher' => 'Giáo viên', 'office' => 'Giáo vụ – Kế toán – Văn phòng', 'support' => 'Hỗ trợ – Bảo vệ – Y tế – Thư viện'],

    'employment_types' => ['permanent' => 'Biên chế', 'contract' => 'Hợp đồng', 'probation' => 'Thử việc', 'visiting' => 'Thỉnh giảng'],

    'statuses' => ['working' => 'Đang công tác', 'leave_long' => 'Nghỉ dài hạn', 'resigned' => 'Đã nghỉ việc', 'retired' => 'Đã nghỉ hưu'],

    'degree_levels' => ['Trung cấp', 'Cao đẳng', 'Đại học', 'Thạc sĩ', 'Tiến sĩ'],

    'positions' => ['Hiệu trưởng', 'Phó hiệu trưởng', 'Tổ trưởng chuyên môn', 'Tổ phó chuyên môn', 'Giáo viên chủ nhiệm', 'Giáo viên bộ môn', 'Giáo vụ', 'Kế toán', 'Thủ quỹ', 'Văn thư', 'Thư viện', 'Y tế học đường', 'Bảo vệ', 'Quản trị hệ thống', 'Nhân viên'],

    'contract_types' => ['indefinite' => 'Không xác định thời hạn', 'fixed_term' => 'Xác định thời hạn', 'probation' => 'Thử việc', 'seasonal' => 'Thời vụ / thỉnh giảng'],
    'contract_statuses' => ['active' => 'Đang hiệu lực', 'expired' => 'Đã hết hạn', 'terminated' => 'Đã chấm dứt'],

    'leave_types' => ['annual' => 'Nghỉ phép năm', 'sick' => 'Nghỉ ốm', 'maternity' => 'Thai sản', 'personal' => 'Việc riêng', 'business' => 'Đi công tác', 'study' => 'Đi học / tập huấn', 'unpaid' => 'Nghỉ không lương'],
    'leave_statuses' => ['pending' => 'Chờ duyệt', 'approved' => 'Đã duyệt', 'rejected' => 'Từ chối', 'cancelled' => 'Đã hủy'],
    'annual_leave_days' => 12,

    'cert_types' => ['degree' => 'Bằng cấp', 'certificate' => 'Chứng chỉ', 'training' => 'Bồi dưỡng', 'award' => 'Danh hiệu'],

    'terms' => ['HK1' => 'Học kỳ 1', 'HK2' => 'Học kỳ 2', 'CN' => 'Cả năm'],
    'ratings' => ['excellent' => 'Hoàn thành xuất sắc', 'good' => 'Hoàn thành tốt', 'fair' => 'Hoàn thành', 'poor' => 'Không hoàn thành'],
    // điểm >= ngưỡng thì đạt xếp loại tương ứng (xét từ trên xuống)
    'rating_thresholds' => ['excellent' => 9.0, 'good' => 8.0, 'fair' => 5.0, 'poor' => 0],

    'record_kinds' => ['reward' => 'Khen thưởng', 'discipline' => 'Kỷ luật'],
    'record_levels' => [
        'reward' => ['school' => 'Cấp trường', 'district' => 'Cấp huyện / quận', 'province' => 'Cấp tỉnh / thành', 'ministry' => 'Cấp bộ / quốc gia'],
        'discipline' => ['remind' => 'Nhắc nhở', 'warning' => 'Khiển trách', 'reprimand' => 'Cảnh cáo', 'demotion' => 'Hạ bậc / chuyển công tác'],
    ],

    // Định mức giờ dạy THPT (tiết / tuần) và mức giảm theo kiêm nhiệm
    'periods' => ['standard' => 17, 'homeroom_reduce' => 4, 'head_reduce' => 3],

    // Ngưỡng cảnh báo
    'alerts' => ['contract_days' => 60, 'cert_days' => 90, 'retire_months' => 24],
    // Hồ sơ "đầy đủ" khi có các trường sau
    'profile_fields' => ['phone', 'email', 'birth_date', 'id_number', 'address', 'degree_level', 'joined_at', 'emergency_contact_phone'],

    'role_position' => ['academic' => 'Giáo vụ', 'accountant' => 'Kế toán', 'super_admin' => 'Quản trị hệ thống'],
];
