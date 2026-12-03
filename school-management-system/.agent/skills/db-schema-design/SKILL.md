---
name: db-schema-design
description: "Thiết kế CSDL: bảng, khóa, quan hệ, chỉ mục, migration an toàn"
---

# Thiết kế CSDL
1. Liệt kê thực thể và quan hệ (1-1, 1-n, n-n) từ yêu cầu, vẽ ERD bằng Mermaid.
2. Chuẩn hóa tối thiểu 3NF; chỉ phi chuẩn hóa khi có lý do đo được.
3. Mỗi bảng: khóa chính, khóa ngoại có ràng buộc, NOT NULL/UNIQUE/CHECK đúng chỗ, created_at/updated_at.
4. Chỉ mục: cột hay WHERE/JOIN/ORDER BY; kiểm tra bằng EXPLAIN.
5. Mọi thay đổi cấu trúc đi qua file migration có thể chạy lại và có bước hoàn tác. Không sửa tay trên CSDL thật.
6. Dữ liệu mẫu (seed) tách riêng khỏi migration.
