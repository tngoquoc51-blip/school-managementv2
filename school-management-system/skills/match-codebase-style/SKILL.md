---
name: match-codebase-style
description: Viết code khớp phong cách dự án hiện có. Dùng skill này khi thêm hoặc sửa code trong dự án đã có sẵn nhiều file, khi người dùng nói "theo style cũ", "giống các file khác", hoặc trước khi tạo file/lớp/hàm mới.
---
# Khớp phong cách dự án

1. Trước khi viết: mở 2-3 file tương tự (cùng loại, cùng tầng) và ghi nhận: cấu trúc thư mục, cách đặt tên, cách import, cách xử lý lỗi, cách log, cách truy cập DB, định dạng phản hồi API.
2. Đọc cấu hình tự động của dự án (`.editorconfig`, ESLint/Prettier, `pyproject.toml`, `checkstyle`...) và tuân theo.
3. Dùng lại tiện ích, hằng số, kiểu dữ liệu, component sẵn có thay vì tự viết mới.
4. Không đổi thư viện, không đưa phong cách "ưa thích" của bạn vào nếu khác dự án.
5. Nếu mẫu cũ có vẻ sai/kém: vẫn theo mẫu cho thay đổi hiện tại, đề xuất cải thiện riêng.
