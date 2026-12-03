---
name: implement-from-spec
description: Biến yêu cầu của kỹ sư thành code đúng từng điểm. Dùng skill này mỗi khi người dùng giao việc viết code, "làm chức năng", "thêm", "sửa theo yêu cầu", "code theo mô tả", hoặc đưa danh sách yêu cầu/đề bài, kể cả khi yêu cầu ngắn gọn.
---
# Viết code đúng yêu cầu

**Nguyên tắc: làm ĐÚNG và ĐỦ những gì được yêu cầu, không thêm, không bớt.**

1. **Chốt yêu cầu** – viết lại bằng lời của bạn thành danh sách *tiêu chí chấp nhận* kiểm tra được (Cho/Khi/Thì). Nêu rõ giả định. Chỉ hỏi khi thiếu thông tin thật sự chặn việc (tối đa 3 câu); còn lại nêu giả định và đi tiếp.
2. **Bám dự án**: tìm đoạn code tương tự đã có, dùng lại cùng cấu trúc, tên gọi, thư viện, cách xử lý lỗi.
3. **Chia nhỏ**: tách thành các bước nhỏ, mỗi bước chạy/kiểm tra được (dữ liệu → nghiệp vụ → API → giao diện).
4. **Cài đặt từng bước**: diff nhỏ nhất đủ làm việc; viết test cùng lúc cho logic quan trọng; không sửa file không liên quan; không đổi giao diện công khai ngoài yêu cầu.
5. **Chống phình phạm vi**: thấy việc hay nhưng không được yêu cầu → ghi vào mục "Đề xuất thêm", không tự làm.
6. **Kiểm chứng thật**: chạy build, lint, test; nếu không chạy được thì nói rõ "chưa kiểm chứng" và nêu cách tự kiểm.
7. **Báo cáo**: bảng *tiêu chí → đã đáp ứng bằng cách nào/ở file nào → bằng chứng*; liệt kê file đổi, rủi ro, đề xuất thêm.
