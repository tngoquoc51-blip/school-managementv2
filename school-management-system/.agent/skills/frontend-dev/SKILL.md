---
name: frontend-dev
description: Viết giao diện web (React, Vue, HTML/CSS/JS). Dùng skill này khi làm việc với component, trang, form, bảng dữ liệu, gọi API từ trình duyệt, quản lý trạng thái, CSS, hoặc khi người dùng nhắc "giao diện", "frontend", "màn hình", "form", "bảng".
---
# Frontend

- **Component nhỏ, một việc**; tách phần hiển thị và phần gọi dữ liệu (hook/service).
- **Gọi API** qua một lớp riêng (một nơi đặt base URL, token, xử lý lỗi chung); không rải `fetch` khắp nơi.
- **Mọi màn hình dữ liệu có đủ 4 trạng thái**: đang tải, lỗi (kèm thử lại), rỗng, có dữ liệu.
- **Form**: kiểm tra phía client để thân thiện, nhưng server vẫn là nơi quyết định; hiện lỗi đúng ô; khóa nút khi đang gửi.
- **Bảng dữ liệu lớn**: phân trang/tìm kiếm/sắp xếp ở server; không tải hết.
- **Bảo mật**: không `dangerouslySetInnerHTML`/`innerHTML` với dữ liệu người dùng; không lưu bí mật trong mã frontend; token ưu tiên cookie `HttpOnly`.
- **Phân quyền giao diện chỉ để tiện dùng**, quyền thật nằm ở backend.
- **Giữ phong cách có sẵn** của dự án (thư viện UI, cách đặt tên, cấu trúc thư mục); không đổi framework/thư viện khi chưa hỏi.
- Kiểm chứng: chạy `npm run build`/lint, mô tả cách thử trên trình duyệt.
