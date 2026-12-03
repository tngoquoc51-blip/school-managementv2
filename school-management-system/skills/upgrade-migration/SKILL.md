---
name: upgrade-migration
description: Nâng cấp thư viện/framework/phiên bản ngôn ngữ và di chuyển code. Dùng skill này khi người dùng nói "nâng cấp", "update thư viện", "đổi phiên bản", "chuyển từ ... sang ...", "cảnh báo deprecated", hoặc lỗ hổng trong thư viện.
---
# Nâng cấp & di chuyển

1. **Hỏi trước** (đây là việc rủi ro): nêu gói, phiên bản hiện tại → đích, lý do.
2. Đọc **ghi chú phát hành/hướng dẫn nâng cấp** chính thức; liệt kê thay đổi phá vỡ tương thích.
3. Đảm bảo có test/build xanh **trước** khi đổi; commit riêng.
4. Nâng **từng gói/từng bậc phiên bản** một lần; sau mỗi bước build + test.
5. Sửa các chỗ bị ảnh hưởng theo thứ tự lỗi biên dịch → test fail → cảnh báo deprecated.
6. Cập nhật file khóa phiên bản (lockfile) và tài liệu; kiểm tra Docker image nếu đổi runtime.
7. Báo cáo: đã đổi gì, hành vi nào thay đổi, cách quay lui (revert commit/giữ lockfile cũ).
