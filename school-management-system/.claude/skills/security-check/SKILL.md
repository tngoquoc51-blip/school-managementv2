---
name: security-check
description: Rà soát bảo mật ứng dụng. Dùng skill này khi làm đăng nhập, phân quyền, nhập liệu, upload file, truy vấn DB, chuỗi kết nối, hoặc khi người dùng hỏi "có an toàn không", "bảo mật".
---
# Kiểm tra bảo mật

Rà từng mục, báo cáo mục nào đạt / không đạt / không áp dụng:

1. **Xác thực**: mật khẩu băm đúng cách, giới hạn đăng nhập sai, token có hạn dùng.
2. **Phân quyền**: kiểm tra ở server cho từng endpoint/hành động (học sinh không xem điểm người khác; giáo viên chỉ sửa lớp mình).
3. **Injection**: truy vấn tham số hóa / ORM; không nối chuỗi SQL; mã hóa đầu ra HTML chống XSS.
4. **Nhập liệu**: kiểm tra kiểu, độ dài, định dạng; giới hạn kích thước và loại file upload.
5. **Bí mật**: không có khóa/mật khẩu/chuỗi kết nối trong code hay git; dùng biến môi trường hoặc user-secrets.
6. **Dữ liệu cá nhân**: chỉ lấy trường cần; không ghi vào log; cân nhắc mã hóa trường nhạy cảm.
7. **Cấu hình**: bật HTTPS, CORS chặt, ẩn thông tin lỗi chi tiết ở môi trường thật, thư viện không có lỗ hổng đã biết.

Kết quả: bảng phát hiện theo mức Cao/Trung bình/Thấp, kèm cách sửa cụ thể.
