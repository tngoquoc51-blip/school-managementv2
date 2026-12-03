---
name: performance-tuning
description: Tối ưu hiệu năng. Dùng skill này khi ứng dụng chậm, truy vấn chậm, trang tải lâu, tốn RAM/CPU, API trả lời trễ, hoặc người dùng nhắc "tối ưu", "lag", "nhanh hơn".
---
# Tối ưu hiệu năng

1. **Đo trước, sửa sau**: xác định chậm ở đâu (DB, mạng, CPU, giao diện) bằng log thời gian/profiler/DevTools. Không tối ưu theo cảm giác.
2. **Nghi phạm hàng đầu**: truy vấn N+1; thiếu index; tải dữ liệu thừa (cột/hàng); không phân trang; gọi API tuần tự thay vì song song; render lại không cần thiết ở frontend.
3. **Cách xử lý theo thứ tự**: sửa truy vấn/index → phân trang/lọc ở server → cache dữ liệu ít thay đổi (có hạn dùng, có cách vô hiệu hóa) → xử lý nền cho tác vụ nặng.
4. **Đo lại sau khi sửa** và báo số liệu trước/sau.
5. Không đánh đổi sự đúng đắn lấy tốc độ; không cache dữ liệu theo từng người dùng vào chỗ dùng chung.
