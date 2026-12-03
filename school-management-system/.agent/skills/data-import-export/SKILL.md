---
name: data-import-export
description: Nhập và xuất dữ liệu Excel, CSV, PDF. Dùng skill này khi cần import danh sách học sinh/điểm từ Excel, xuất bảng điểm, báo cáo, in ấn, hoặc khi người dùng nhắc "xuất Excel", "nhập từ file", "CSV", "báo cáo PDF".
---
# Nhập/Xuất dữ liệu

**Nhập (import)**
1. Cung cấp **file mẫu** để người dùng điền đúng cột.
2. Kiểm tra toàn bộ file **trước khi ghi**: cột thiếu, kiểu dữ liệu, trùng mã, giá trị ngoài khoảng (ví dụ điểm 0-10).
3. Báo cáo lỗi theo **số dòng + cột + lý do**; cho chọn: bỏ qua dòng lỗi hoặc hủy toàn bộ.
4. Ghi trong **một transaction**; có xem trước và xác nhận.
5. Giới hạn dung lượng và loại file; xử lý mã hóa UTF-8 (tiếng Việt có dấu), tránh công thức độc hại (CSV/Excel injection: giá trị bắt đầu bằng `= + - @`).

**Xuất (export)**
- Chỉ xuất dữ liệu người dùng có quyền xem; không xuất cột nhạy cảm.
- Dữ liệu lớn: xuất theo lô/nền, không treo giao diện.
- Giữ đúng định dạng ngày/số; tiếng Việt hiển thị đúng (UTF-8 BOM cho CSV mở bằng Excel).
- Thư viện thường dùng: Python `openpyxl`/`pandas`; Node `exceljs`; Java Apache POI; C# ClosedXML. Hỏi trước khi thêm thư viện mới.
