<?php

/**
 * Chính sách bảo mật đăng nhập (áp dụng cho TẤT CẢ actor).
 * Có thể đổi bằng .env mà không cần sửa code.
 */
return [

    'account' => [
        // Giai đoạn 1: sai liên tiếp N lần -> khóa tạm thời
        'max_attempts' => (int) env('AUTH_MAX_ATTEMPTS', 5),

        // Số phút khóa tạm thời
        'lock_minutes' => (int) env('AUTH_LOCK_MINUTES', 5),

        // Sau khi HẾT khóa tạm mà vẫn sai thêm N lần -> KHÓA HẲN, chờ admin mở.
        // Muốn "sai 1 lần là khóa hẳn" thì đặt = 1.
        'attempts_after_unlock' => (int) env('AUTH_ATTEMPTS_AFTER_UNLOCK', 3),

        // Số lần khóa tạm trước khi chuyển sang khóa hẳn
        'max_temp_locks' => 1,

        // Các vai trò KHÔNG bị khóa hẳn (tránh kẻ tấn công khóa mất admin).
        // Thay vào đó bị khóa tạm lâu hơn (exempt_lock_minutes).
        'never_permanent_roles' => ['super_admin'],
        'exempt_lock_minutes' => 60,
    ],

    // Chặn theo địa chỉ IP (cả khi tấn công bằng tài khoản giả).
    // Lưu ý: cả trường thường dùng chung 1 IP công cộng nên chỉ khóa TẠM, không khóa hẳn.
    'ip' => [
        'max_failures' => (int) env('AUTH_IP_MAX_FAILURES', 20),
        'window_minutes' => (int) env('AUTH_IP_WINDOW_MINUTES', 15),
    ],

    // true  = tài khoản CHƯA gán vai trò vẫn được đoán vai trò theo tên (hs..., gv..., giaovu) như hệ thống cũ.
    // false = bắt buộc phải có vai trò thật trong DB (an toàn hơn). Đặt false sau khi đã gán vai trò đầy đủ.
    'legacy_role_fallback' => (bool) env('AUTH_LEGACY_ROLE_FALLBACK', true),

    // Thời hạn token đăng nhập (phút). 720 = 12 giờ, đủ cho một ngày làm việc ở trường
    'token_ttl_minutes' => (int) env('AUTH_TOKEN_TTL', 720),
];
