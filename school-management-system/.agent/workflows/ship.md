---
description: Kiểm tra cuối và soạn commit trước khi đẩy code
---
1. Chạy skill `definition-of-done` và báo từng mục.
2. Chạy build, lint, test.
3. Kiểm tra `git status`/`git diff --staged`: không có bí mật, `bin/`, `obj/`, `node_modules`, `.env`.
4. Dùng skill `git-commit` để soạn commit message. KHÔNG tự push; chờ người dùng đồng ý.
