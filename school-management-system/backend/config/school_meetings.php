<?php

/** Cấu hình module Lịch công tác & Họp (Ban Giám hiệu): nhãn tiếng Việt, luật chuyển trạng thái, mẫu chương trình họp. */
return [
    'types' => [
        'bgh' => 'Họp Ban Giám hiệu', 'giao_ban' => 'Giao ban', 'hdsp' => 'Hội đồng sư phạm', 'to_cm' => 'Họp tổ chuyên môn',
        'phu_huynh' => 'Họp phụ huynh', 'thi_dua' => 'Hội đồng thi đua – kỷ luật', 'chuyen_de' => 'Chuyên đề / Tập huấn',
        'cong_tac' => 'Lịch công tác / Làm việc ngoài', 'khac' => 'Khác',
    ],

    'statuses' => ['scheduled' => 'Sắp diễn ra', 'ongoing' => 'Đang diễn ra', 'completed' => 'Đã họp', 'postponed' => 'Hoãn', 'cancelled' => 'Đã hủy'],

    'priorities' => ['low' => 'Thấp', 'normal' => 'Bình thường', 'high' => 'Cao', 'urgent' => 'Khẩn'],

    'modes' => ['offline' => 'Trực tiếp', 'online' => 'Trực tuyến', 'hybrid' => 'Kết hợp'],

    'recurrences' => ['none' => 'Không lặp', 'weekly' => 'Hằng tuần', 'biweekly' => '2 tuần / lần', 'monthly' => 'Hằng tháng'],

    'attendee_roles' => ['chair' => 'Chủ trì', 'secretary' => 'Thư ký', 'member' => 'Thành phần', 'guest' => 'Khách mời'],

    'rsvp' => ['pending' => 'Chưa phản hồi', 'accepted' => 'Sẽ tham dự', 'declined' => 'Xin vắng'],

    'attendance' => ['unknown' => 'Chưa điểm danh', 'present' => 'Có mặt', 'late' => 'Đến muộn', 'excused' => 'Vắng có phép', 'absent' => 'Vắng'],

    'action_statuses' => ['todo' => 'Cần làm', 'doing' => 'Đang làm', 'done' => 'Hoàn thành'],

    // trạng thái hiện tại => các trạng thái được chuyển tới
    'transitions' => [
        'scheduled' => ['ongoing', 'completed', 'postponed', 'cancelled'],
        'ongoing'   => ['completed', 'cancelled'],
        'postponed' => ['scheduled', 'cancelled'],
        'cancelled' => ['scheduled'],
        'completed' => [],
    ],

    'role_labels' => [
        'principal' => 'Hiệu trưởng', 'vice_principal' => 'Phó hiệu trưởng', 'super_admin' => 'Quản trị hệ thống', 'academic' => 'Giáo vụ',
        'accountant' => 'Kế toán', 'teacher' => 'Giáo viên bộ môn', 'homeroom_teacher' => 'Giáo viên chủ nhiệm', 'department_head' => 'Tổ trưởng chuyên môn',
    ],

    // Mẫu chương trình họp theo loại (tiêu đề, số phút)
    'agenda_templates' => [
        'bgh' => [['Khai mạc, thông qua chương trình', 5], ['Rà soát kết quả thực hiện tuần / tháng qua', 25], ['Thảo luận các vấn đề phát sinh', 30], ['Phân công nhiệm vụ tuần / tháng tới', 20], ['Kết luận của Hiệu trưởng', 10]],
        'giao_ban' => [['Thông tin nhanh từ các bộ phận', 15], ['Vấn đề cần xử lý ngay', 20], ['Phân công và chốt hạn', 10]],
        'hdsp' => [['Tuyên bố lý do, giới thiệu đại biểu', 5], ['Báo cáo tổng kết công tác', 30], ['Thông qua kế hoạch / nghị quyết', 30], ['Thảo luận, góp ý', 40], ['Biểu quyết và bế mạc', 15]],
        'to_cm' => [['Sinh hoạt chuyên môn – dự giờ, góp ý', 30], ['Thống nhất kế hoạch dạy học, kiểm tra', 30], ['Ý kiến của tổ viên', 20]],
        'phu_huynh' => [['Đón tiếp phụ huynh', 10], ['Báo cáo tình hình học tập, rèn luyện', 30], ['Thông báo các khoản thu, kế hoạch nhà trường', 20], ['Trao đổi và giải đáp', 30]],
        'thi_dua' => [['Công bố tiêu chí xét thi đua', 10], ['Xem xét đề nghị khen thưởng', 40], ['Xem xét trường hợp kỷ luật', 30], ['Biểu quyết, kết luận', 15]],
        'chuyen_de' => [['Giới thiệu chuyên đề', 10], ['Nội dung tập huấn', 90], ['Thực hành / thảo luận nhóm', 40], ['Tổng kết, phát hành tài liệu', 10]],
        'cong_tac' => [['Nội dung làm việc', 60]],
        'khac' => [['Nội dung 1', 30]],
    ],
];
