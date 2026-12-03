---
name: debug-systematically
description: Gỡ lỗi có hệ thống. Dùng skill này khi gặp exception, thông báo lỗi, build fail, test fail, kết quả sai, hoặc "chạy không được", kể cả khi người dùng chỉ dán lỗi mà không nói gì thêm.
---
# Gỡ lỗi có hệ thống

1. **Tái hiện**: xác định các bước/dữ liệu gây lỗi. Không sửa khi chưa tái hiện được (nếu không được, nói rõ và hỏi thêm).
2. **Đọc kỹ thông báo lỗi và stack trace**: tìm dòng đầu tiên thuộc code của dự án, không phải của thư viện.
3. **Đặt giả thuyết** (1-3 nguyên nhân khả dĩ, xếp theo khả năng) và nêu cách kiểm tra từng cái.
4. **Thu hẹp**: kiểm tra giá trị biến, đầu vào, cấu hình, phiên bản; thay đổi một thứ mỗi lần.
5. **Sửa nguyên nhân gốc**, không vá triệu chứng (không `try/catch` che lỗi, không `null!` để im cảnh báo).
6. **Kiểm chứng**: chạy lại đúng kịch bản gây lỗi + test liên quan; thêm test chống tái phát nếu hợp lý.
7. **Báo cáo**: nguyên nhân, cách sửa, vì sao tin là đã đúng, chỗ nào có thể bị ảnh hưởng.
