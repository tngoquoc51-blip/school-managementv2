---
name: code-review
description: Review code như một kỹ sư cấp cao. Dùng skill này khi người dùng nhắn "review", "xem giúp code", "có ổn không", "trước khi commit/merge", hoặc dán đoạn code muốn đánh giá.
---
# Review code

Đi theo thứ tự ưu tiên, nêu rõ mức độ cho từng phát hiện: **[Nghiêm trọng] / [Nên sửa] / [Gợi ý]**.

1. **Đúng đắn**: logic có đúng yêu cầu? Trường hợp biên (null, rỗng, trùng, số âm, múi giờ)?
2. **Bảo mật**: SQL injection, thiếu kiểm tra quyền, lộ bí mật, dữ liệu cá nhân bị ghi log.
3. **Lỗi & tài nguyên**: exception bị nuốt, chưa giải phóng kết nối/stream, thiếu `await`, race condition.
4. **Hiệu năng**: truy vấn N+1, tải dữ liệu thừa, vòng lặp tốn kém.
5. **Dễ đọc & bảo trì**: tên, độ dài hàm, lặp code, comment lỗi thời.
6. **Test**: thay đổi có test bảo vệ chưa?

Định dạng trả lời: tóm tắt 2 câu → danh sách phát hiện (kèm file:dòng và cách sửa cụ thể) → điểm làm tốt (1-2 ý). Không sửa code khi chưa được yêu cầu; chỉ đề xuất.
