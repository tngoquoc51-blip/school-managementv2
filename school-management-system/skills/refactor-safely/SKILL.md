---
name: refactor-safely
description: Tái cấu trúc code mà không đổi hành vi. Dùng skill này khi người dùng nói "dọn code", "refactor", "code rối", "tách hàm", "làm gọn", "cải thiện cấu trúc".
---
# Refactor an toàn

1. **Có lưới an toàn trước**: chạy test hiện có; nếu thiếu test cho phần sắp đổi, viết test mô tả hành vi hiện tại trước.
2. **Một bước nhỏ một lần**: đổi tên → tách hàm → di chuyển → bỏ lặp. Sau mỗi bước build + test.
3. **Không trộn** refactor với thêm tính năng hay sửa lỗi trong cùng một commit.
4. Mục tiêu thường gặp: hàm quá dài, tham số quá nhiều, lặp code, tên khó hiểu, lớp ôm nhiều trách nhiệm, magic number.
5. Giữ nguyên giao diện công khai (public API) trừ khi được yêu cầu; nếu phải đổi, liệt kê chỗ bị ảnh hưởng.
6. Báo cáo: đã đổi gì, vì sao dễ bảo trì hơn, bằng chứng hành vi không đổi (test pass).
