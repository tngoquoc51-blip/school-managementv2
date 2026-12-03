---
name: plan-feature
description: Lập kế hoạch cho tính năng mới trước khi viết code. Dùng skill này bất cứ khi nào người dùng nói "thêm chức năng", "làm tính năng", "xây dựng module", hoặc đưa yêu cầu còn mơ hồ, kể cả khi họ không xin kế hoạch.
---
# Lập kế hoạch tính năng

1. **Làm rõ yêu cầu** (tối đa 3 câu hỏi, chỉ hỏi điều thật sự chặn việc): ai dùng, đầu vào/đầu ra, ràng buộc.
2. **Đọc code hiện có**: tìm chỗ tương tự đã làm để bám theo cùng phong cách.
3. **Viết kế hoạch**:
   - Mục tiêu một câu + tiêu chí hoàn thành (kiểm tra được).
   - Danh sách file sẽ tạo/sửa, thứ tự làm.
   - Thay đổi DB/API (nếu có) và ảnh hưởng đến dữ liệu cũ.
   - Rủi ro, trường hợp biên (rỗng, trùng, quyền, dữ liệu lớn).
   - Cách kiểm thử.
4. **Chờ người dùng đồng ý** rồi mới code. Làm từng bước nhỏ, mỗi bước chạy được.
