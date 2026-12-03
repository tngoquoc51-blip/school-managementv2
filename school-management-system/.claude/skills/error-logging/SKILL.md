---
name: error-logging
description: Thiết kế xử lý lỗi và ghi log nhất quán. Dùng skill này khi thêm try/catch, middleware lỗi, thông báo lỗi cho người dùng, logging, giám sát, hoặc khi người dùng hỏi "ghi log thế nào", "bắt lỗi".
---
# Xử lý lỗi & log

- **Một nơi xử lý lỗi tập trung** (middleware/ExceptionHandler); các tầng dưới ném lỗi có ý nghĩa, không nuốt.
- **Phân loại**: lỗi người dùng (4xx, thông báo rõ, thân thiện) khác lỗi hệ thống (5xx, chi tiết chỉ ghi vào log).
- **Không lộ** stack trace, SQL, đường dẫn máy chủ ra người dùng ở môi trường thật.
- **Log có mức**: DEBUG, INFO, WARNING, ERROR; có thời gian, mã yêu cầu (request id), ngữ cảnh đủ để lần ra lỗi.
- **Không log**: mật khẩu, token, số thẻ, dữ liệu cá nhân của học sinh/phụ huynh.
- **Ghi log nghiệp vụ quan trọng** (đăng nhập, sửa điểm, xóa dữ liệu) thành nhật ký kiểm toán riêng.
- Lỗi không phục hồi được thì dừng rõ ràng, đừng trả kết quả sai trong im lặng.
