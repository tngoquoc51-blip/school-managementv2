---
name: db-design
description: Thiết kế cơ sở dữ liệu, migration và tối ưu truy vấn. Dùng skill này khi người dùng nhắc "bảng", "quan hệ", "schema", "migration", "Entity Framework", "truy vấn chậm", "thiết kế DB".
---
# Thiết kế cơ sở dữ liệu

1. **Mô hình hóa**: liệt kê thực thể và quan hệ (1-1, 1-n, n-n). Ví dụ trường học: Student, Class, Teacher, Subject, Enrollment, Score, Attendance.
2. **Chuẩn hóa** đến 3NF; chỉ phi chuẩn hóa có chủ đích, có ghi lý do.
3. **Ràng buộc**: khóa chính, khóa ngoại, `UNIQUE` (mã học sinh, email), `NOT NULL`, `CHECK` (điểm 0-10).
4. **Index** cho cột dùng trong `WHERE`/`JOIN`/`ORDER BY`; không đánh index tràn lan.
5. **Cột chuẩn**: `CreatedAt`, `UpdatedAt`, `IsDeleted` (xóa mềm) cho dữ liệu quan trọng.
6. **Migration**: mỗi thay đổi một migration có tên rõ nghĩa; kiểm tra tác động lên dữ liệu có sẵn; luôn có hướng quay lui. (EF Core: `dotnet ef migrations add <Ten>`, `dotnet ef database update`.)
7. **Truy vấn**: tránh N+1 (dùng `Include`/join), chỉ chọn cột cần, phân trang; xem kế hoạch thực thi khi chậm.
8. Đầu ra: sơ đồ quan hệ dạng chữ/Mermaid + script/migration + lưu ý rủi ro.
