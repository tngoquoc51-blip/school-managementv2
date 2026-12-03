---
trigger: glob
globs: backend/**
description: Quy tắc khi viết backend
---
- Tách tầng controller (mỏng) → service → repository. Kiểm tra dữ liệu ở biên; truy vấn tham số hóa; phân quyền ở server.
- Không nuốt exception; mã HTTP đúng; không log dữ liệu nhạy cảm; thay đổi DB qua migration.
- Dùng skill backend khớp ngôn ngữ và `match-codebase-style`; chạy test sau khi sửa.
