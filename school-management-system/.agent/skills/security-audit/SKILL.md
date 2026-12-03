---
name: security-audit
description: "Rà soát bảo mật theo OWASP Top 10: injection, XSS, CSRF, phân quyền, bí mật"
---

# Rà soát bảo mật
Quét lần lượt và báo cáo theo mức: Nghiêm trọng / Cao / Trung bình / Thấp, kèm file:dòng và cách sửa.
1. SQL injection: mọi truy vấn phải dùng tham số hóa (prepared statement).
2. XSS: escape đầu ra, không chèn HTML thô từ người dùng.
3. CSRF: token cho form/hành động thay đổi dữ liệu.
4. Xác thực/phân quyền: kiểm tra quyền ở phía máy chủ cho MỌI hành động, chống truy cập chéo (IDOR).
5. Mật khẩu: băm bằng bcrypt/argon2, không lưu thô.
6. Bí mật: khóa/mật khẩu nằm trong .env, .env nằm trong .gitignore, không commit.
7. Upload file: giới hạn loại và dung lượng, đổi tên file.
8. Thư viện: chạy dependency-audit. Chỉ SỬA khi được yêu cầu; mặc định chỉ báo cáo.
