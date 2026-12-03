---
name: auth-rbac
description: Đăng nhập và phân quyền theo vai trò. Dùng skill này khi làm đăng ký, đăng nhập, JWT, session, đổi/quên mật khẩu, vai trò admin/giáo viên/học sinh, hoặc kiểm tra quyền truy cập dữ liệu.
---
# Xác thực & phân quyền (RBAC)

- **Mật khẩu**: băm bằng bcrypt/Argon2/PBKDF2 có salt; yêu cầu độ dài tối thiểu; không gửi/ghi mật khẩu thô.
- **Phiên/Token**: JWT hoặc session có hạn dùng ngắn; có cơ chế làm mới và đăng xuất; ưu tiên cookie `HttpOnly` + `Secure`.
- **Chống dò mật khẩu**: giới hạn số lần đăng nhập sai (rate limit/khóa tạm).
- **Quên mật khẩu**: link dùng một lần, có hạn dùng; thông báo trung tính (không lộ tài khoản có tồn tại hay không).
- **Phân quyền hai tầng**:
  1. Theo vai trò (Admin, Giáo viên, Học sinh, Phụ huynh).
  2. Theo **dữ liệu sở hữu** (giáo viên chỉ lớp mình dạy; học sinh chỉ điểm của mình). Kiểm tra ở **server** trên từng endpoint, kể cả khi đã ẩn nút ở giao diện.
- **Mặc định từ chối**: không có quy tắc cho phép thì chặn.
- **Test bắt buộc**: thử truy cập bằng vai trò sai và bằng ID của người khác (IDOR).
