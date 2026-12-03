---
name: tdd-workflow
description: Phát triển hướng kiểm thử (TDD: Đỏ–Xanh–Tái cấu trúc). Dùng skill này khi người dùng nói "TDD", "viết test trước", "làm chắc chắn", hoặc khi viết logic nghiệp vụ có quy tắc tính toán (điểm số, xếp loại, học phí), xử lý điều kiện phức tạp.
---
# TDD

1. **Đỏ**: viết MỘT test mô tả một hành vi mong muốn; chạy và xác nhận nó **thất bại đúng lý do**.
2. **Xanh**: viết code đơn giản nhất để test qua; chạy lại, toàn bộ test phải xanh.
3. **Tái cấu trúc**: dọn code và test, giữ mọi thứ xanh.
4. Lặp lại cho hành vi tiếp theo, theo thứ tự: đường đi đúng → biên → lỗi/ngoại lệ.
5. Không viết nhiều code hơn test đang đòi hỏi. Không sửa test cho khớp code sai.
6. Cuối cùng báo: danh sách test, kết quả chạy thật, hành vi nào chưa được phủ.
