---
name: dependency-audit
description: "Kiểm tra thư viện: lỗ hổng, bản cũ, giấy phép, thư viện thừa"
---

# Kiểm tra thư viện
1. Liệt kê thư viện từ composer.json / package.json / requirements.txt.
2. Tìm lỗ hổng (npm audit, composer audit, pip-audit) và bản quá cũ.
3. Tìm thư viện không còn dùng và thư viện trùng chức năng.
4. Kiểm tra giấy phép có phù hợp với mục đích dự án.
5. Đề xuất nâng cấp theo mức rủi ro; việc nâng cấp thật dùng skill upgrade-migration.
