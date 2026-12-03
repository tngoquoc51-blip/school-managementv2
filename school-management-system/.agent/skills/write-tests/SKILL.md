---
name: write-tests
description: Viết unit test và integration test. Dùng skill này khi người dùng nhắc "viết test", "thêm test", "kiểm thử", "coverage", hoặc sau khi vừa viết/sửa logic quan trọng cần được bảo vệ.
---
# Viết test

- Dùng framework sẵn có của dự án (C#: xUnit + Moq/NSubstitute, FluentAssertions nếu đã có). Không thêm thư viện mới khi chưa hỏi.
- Đặt tên: `TenHam_TinhHuong_KetQuaMongDoi`.
- Cấu trúc **Arrange – Act – Assert**, mỗi test kiểm **một** hành vi.
- Bắt buộc phủ: đường đi đúng, đầu vào rỗng/null, giá trị biên, trường hợp lỗi/ngoại lệ, quyền truy cập.
- Test độc lập, không phụ thuộc thứ tự, không dùng DB/mạng thật cho unit test (dùng mock hoặc in-memory).
- Với nghiệp vụ trường học: điểm (0-10, làm tròn), xếp loại, điểm danh, trùng mã học sinh, học sinh chuyển lớp.
- Sau khi viết, **chạy test** và báo kết quả thật. Test phải thất bại nếu logic bị phá (kiểm tra bằng cách thử đổi nhẹ logic nếu cần).
