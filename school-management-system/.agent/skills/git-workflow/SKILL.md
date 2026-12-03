---
name: git-workflow
description: "Quy trình Git chuyên nghiệp: nhánh, commit, pull request, xử lý xung đột"
---

# Git workflow
1. Nhánh: main luôn chạy được; làm việc trên feature/ten, fix/ten.
2. Commit nhỏ, đúng một việc, theo Conventional Commits: feat:, fix:, refactor:, docs:, test:, chore:.
3. Trước khi mở PR: pull/rebase main, chạy test, xem lại diff của chính mình.
4. PR có: mô tả việc đã làm, cách kiểm tra, ảnh chụp nếu có giao diện.
5. Xung đột: đọc cả hai phía, giữ ý định của cả hai, chạy lại test sau khi gộp.
6. Không commit: .env, file build, node_modules, vendor, dữ liệu thật.
