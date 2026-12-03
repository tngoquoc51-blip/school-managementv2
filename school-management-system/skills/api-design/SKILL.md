---
name: api-design
description: Thiết kế và viết REST API. Dùng skill này khi người dùng nhắc "API", "endpoint", "controller", "DTO", "trả về JSON", "mã lỗi", "Swagger".
---
# Thiết kế API

- **URL** danh từ số nhiều, chữ thường: `GET /api/students`, `GET /api/students/{id}`, `POST`, `PUT/PATCH`, `DELETE`.
- **Mã trạng thái**: 200/201 thành công, 204 không nội dung, 400 dữ liệu sai, 401 chưa đăng nhập, 403 không đủ quyền, 404 không thấy, 409 xung đột (trùng mã), 500 lỗi server.
- **DTO** riêng cho vào/ra; không trả thẳng entity DB (tránh lộ trường nhạy cảm như mật khẩu băm).
- **Kiểm tra dữ liệu** ở biên (DataAnnotations/FluentValidation); trả lỗi theo một định dạng thống nhất (ProblemDetails).
- **Danh sách**: có phân trang (`page`, `pageSize`), sắp xếp, lọc; giới hạn `pageSize` tối đa.
- **Phiên bản** (`/api/v1/...`) khi có thay đổi phá vỡ tương thích.
- Controller mỏng: nghiệp vụ nằm ở service; có tài liệu Swagger/OpenAPI.
- Đầu ra: danh sách endpoint (method, đường dẫn, quyền, request, response, lỗi) rồi mới tới code.
