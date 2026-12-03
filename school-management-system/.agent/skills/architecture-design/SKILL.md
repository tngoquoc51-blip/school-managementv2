---
name: architecture-design
description: "Thiết kế kiến trúc hệ thống cho dự án lớn: chia module, lớp, luồng dữ liệu, ghi ADR"
---

# Thiết kế kiến trúc
Dùng khi: bắt đầu dự án mới, thêm tính năng lớn, hoặc code bắt đầu rối.
1. Hỏi/chốt: người dùng là ai, quy mô, ràng buộc (ngân sách, hạn, công nghệ bắt buộc).
2. Chọn kiểu kiến trúc đơn giản nhất đủ dùng (monolith phân lớp trước, chỉ tách service khi có lý do rõ).
3. Chia lớp: Giao diện -> Controller/API -> Service (nghiệp vụ) -> Repository (dữ liệu). Không gọi CSDL trực tiếp từ giao diện.
4. Vẽ sơ đồ bằng Mermaid: thành phần, luồng dữ liệu chính, ranh giới module.
5. Ghi quyết định quan trọng vào docs/adr/NNNN-ten.md gồm: Bối cảnh, Quyết định, Lý do, Đánh đổi.
6. Liệt kê rủi ro và cách giảm thiểu. KHÔNG viết code ở bước này.
