---
name: git-commit
description: Soạn commit message, chia commit hợp lý, mô tả pull request. Dùng skill này khi người dùng nhắc "commit", "git", "đẩy code", "pull request", "viết message".
---
# Git commit

- Mẫu: `type(scope): mô tả ngắn, mệnh lệnh, ≤ 72 ký tự`
  - `feat(student): add search by class`
  - `fix(score): round average to 2 decimals`
- Type: feat, fix, refactor, test, docs, chore, perf, build.
- Thân commit (tuỳ chọn): nói **vì sao** đổi, không lặp lại diff.
- **Chia commit** theo mục đích: không trộn refactor với tính năng; không trộn nhiều lỗi.
- Trước khi commit: build + test pass; không có `bin/`, `obj/`, `.env`, bí mật trong diff (`git diff --staged`).
- Mô tả PR gồm: Mục tiêu, Thay đổi chính, Cách kiểm thử, Ảnh hưởng/rủi ro.
- Không `push --force`, không đổi lịch sử nhánh chung khi chưa được đồng ý.
