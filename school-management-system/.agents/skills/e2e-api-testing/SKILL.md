---
name: e2e-api-testing
description: Test tích hợp API và kiểm thử đầu-cuối. Dùng skill này khi người dùng nhắc "test API", "test tích hợp", "e2e", "Postman", "kiểm thử luồng đăng nhập đến xem điểm", hoặc muốn chắc chắn các tầng chạy cùng nhau.
---
# Test tích hợp & E2E

- **API**: dùng DB test riêng (hoặc container tạm); mỗi test tự dựng và dọn dữ liệu; kiểm: mã trạng thái, nội dung phản hồi, ràng buộc DB, lỗi (400/401/403/404/409).
- **Phân quyền**: mỗi endpoint thử với đúng vai trò, sai vai trò, chưa đăng nhập, và ID của người khác (IDOR).
- **Luồng nghiệp vụ chính** (ví dụ: đăng nhập → giáo viên nhập điểm → học sinh xem bảng điểm).
- **E2E giao diện** (Playwright/Cypress nếu dự án đã dùng): chỉ phủ luồng quan trọng; chọn phần tử bằng thuộc tính ổn định, tránh `sleep`.
- Có thể cung cấp bộ yêu cầu mẫu (HTTP/Postman/curl) để thử tay.
- Báo kết quả chạy thật và những luồng chưa phủ.
