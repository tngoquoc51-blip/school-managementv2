---
name: code-review-pro
description: "Review code như kỹ sư senior: đúng, dễ đọc, an toàn, dễ bảo trì"
---

# Review code
Xem diff, không sửa. Báo cáo theo nhóm:
1. Lỗi logic/bug chắc chắn (ưu tiên cao nhất).
2. Bảo mật và dữ liệu (xem security-audit).
3. Thiếu xử lý lỗi, trường hợp biên (rỗng, null, số lớn, đồng thời).
4. Thiết kế: trùng lặp, hàm quá dài, đặt tên mơ hồ, phụ thuộc chéo.
5. Thiếu test cho phần thay đổi.
Mỗi nhận xét: file:dòng, vấn đề, vì sao quan trọng, gợi ý sửa. Cuối báo cáo: kết luận Duyệt / Cần sửa.
