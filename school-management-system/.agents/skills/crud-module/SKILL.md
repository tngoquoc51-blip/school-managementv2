---
name: crud-module
description: Sinh một module quản lý hoàn chỉnh (thêm/sửa/xóa/xem/tìm kiếm) theo đúng kiến trúc dự án. Dùng skill này khi người dùng nói "làm module quản lý lớp/giáo viên/môn học/học sinh...", "CRUD", "thêm chức năng quản lý ...".
---
# Module CRUD đầy đủ

Làm theo đúng thứ tự, mỗi lớp bám mẫu module đã có trong dự án:
1. **Mô hình dữ liệu + migration**: trường, kiểu, ràng buộc (khóa, duy nhất, bắt buộc), index, xóa mềm.
2. **Tầng dữ liệu/Repository** và **Service** (nghiệp vụ, kiểm tra trùng, quy tắc).
3. **API**: danh sách (phân trang, tìm kiếm, lọc, sắp xếp), chi tiết, tạo, cập nhật, xóa (mềm); đúng mã trạng thái; DTO riêng; kiểm tra dữ liệu.
4. **Phân quyền** theo vai trò và theo dữ liệu sở hữu.
5. **Giao diện**: bảng + tìm kiếm + phân trang, form thêm/sửa với báo lỗi đúng ô, xác nhận khi xóa, đủ trạng thái tải/lỗi/rỗng.
6. **Test**: service (nghiệp vụ, trùng, biên), API (quyền, lỗi).
7. Báo cáo: danh sách file đã tạo/sửa, cách chạy migration, cách thử bằng tay.
Không tự thêm tính năng ngoài CRUD (nhập/xuất, thống kê) nếu chưa được yêu cầu.
