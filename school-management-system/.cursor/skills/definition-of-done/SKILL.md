---
name: definition-of-done
description: Danh sách kiểm tra trước khi tuyên bố "xong". Dùng skill này ngay trước khi báo hoàn thành bất kỳ thay đổi code nào, trước khi commit/merge/nộp bài, hoặc khi người dùng hỏi "xong chưa", "đã ổn chưa".
---
# Định nghĩa "Xong"

Chỉ báo "xong" khi trả lời được CÓ cho mọi mục (hoặc ghi rõ vì sao không áp dụng):
- [ ] Đáp ứng đủ từng tiêu chí chấp nhận, không làm thêm ngoài phạm vi.
- [ ] Build thành công, không có cảnh báo mới do thay đổi này.
- [ ] Test liên quan đã chạy và qua; có test cho logic mới/lỗi vừa sửa.
- [ ] Lint/format theo cấu hình dự án.
- [ ] Không có bí mật, dữ liệu thật, `console.log`/`print` gỡ lỗi, code chết, TODO mơ hồ.
- [ ] Xử lý lỗi và trường hợp biên (null, rỗng, trùng, quyền).
- [ ] Bảo mật: nhập liệu, phân quyền ở server, truy vấn tham số hóa.
- [ ] Migration/Docker/cấu hình cập nhật nếu cần; tài liệu/README đã sửa nếu hành vi đổi.
- [ ] Đã mô tả cách kiểm tra bằng tay và rủi ro còn lại.
Mục nào chưa chạy được: nói thẳng "chưa kiểm chứng", không khẳng định đã ổn.
