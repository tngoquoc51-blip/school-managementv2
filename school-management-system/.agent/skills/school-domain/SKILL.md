---
name: school-domain
description: Nghiệp vụ hệ thống quản lý trường học/học sinh. Dùng skill này khi làm việc với học sinh, lớp, giáo viên, môn học, điểm số, điểm danh, học kỳ, xếp loại, thời khóa biểu, học phí, phụ huynh, hoặc bất kỳ tính năng nào của một hệ thống quản lý học sinh.
---
# Nghiệp vụ quản lý trường học

**Thực thể chính**: Student, Parent, Teacher, Class, Subject, Semester/SchoolYear, Enrollment (học sinh–lớp–năm học), Score, Attendance, Timetable, Fee, User/Role.

**Quy tắc cần hỏi/chốt với người dùng trước khi code** (đừng tự giả định):
- Thang điểm (10 hay 4), số lẻ, cách làm tròn.
- Hệ số các cột điểm (miệng, 15 phút, 1 tiết, thi) và công thức điểm trung bình môn/học kỳ/cả năm.
- Ngưỡng xếp loại (Giỏi/Khá/Trung bình/Yếu) và điều kiện lên lớp/thi lại.
- Mã học sinh: định dạng, có trùng giữa các năm không.

**Ràng buộc nên có**
- Điểm trong khoảng hợp lệ; mỗi (học sinh, môn, học kỳ, loại điểm) có quy tắc duy nhất rõ ràng.
- Một học sinh chỉ thuộc một lớp trong một năm học; chuyển lớp phải giữ lịch sử.
- Điểm danh theo ngày/tiết; không trùng bản ghi.
- Xóa mềm cho học sinh/điểm; có nhật ký ai sửa điểm, khi nào (audit log).

**Phân quyền gợi ý**: Admin (toàn bộ); Giáo viên (chỉ lớp/môn được phân công); Học sinh/Phụ huynh (chỉ xem dữ liệu của mình).

**Báo cáo thường gặp**: bảng điểm cá nhân, tổng kết lớp, thống kê xếp loại, danh sách vắng, xuất Excel/PDF.
Dữ liệu học sinh là dữ liệu cá nhân (nhất là trẻ em): lấy tối thiểu, kiểm soát truy cập, không ghi vào log.
