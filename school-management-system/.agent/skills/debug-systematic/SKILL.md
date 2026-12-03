---
name: debug-systematic
description: "Tìm và sửa lỗi có hệ thống: tái hiện, khoanh vùng, tìm nguyên nhân gốc"
---

# Debug có hệ thống
1. Tái hiện lỗi ổn định; ghi lại các bước và thông báo lỗi nguyên văn.
2. Đọc stack trace/log từ dưới lên, xác định file:dòng đầu tiên thuộc code của dự án.
3. Đặt giả thuyết, kiểm chứng từng cái bằng log hoặc debugger; không đoán rồi sửa bừa.
4. Khoanh vùng bằng cách chia đôi (tắt bớt thành phần) hoặc git bisect.
5. Sửa NGUYÊN NHÂN GỐC, không vá triệu chứng. Chỉ sửa tối thiểu.
6. Viết test tái hiện lỗi để không tái phát, rồi chạy lại toàn bộ test.
7. Báo cáo: nguyên nhân, cách sửa, bằng chứng đã hết lỗi.
