---
name: ci-cd-setup
description: "Thiết lập CI/CD: tự chạy test, lint, build, triển khai"
---

# CI/CD
1. Chọn nền tảng theo dự án (GitHub Actions là mặc định).
2. Pipeline tối thiểu: cài phụ thuộc -> lint -> test -> build; chạy khi push và pull request.
3. Cache phụ thuộc để chạy nhanh. Bí mật để trong Secrets, không ghi vào file workflow.
4. Triển khai: chỉ từ nhánh main, có bước kiểm tra sau triển khai (health check) và cách rollback.
5. Ghi hướng dẫn vào README: pipeline làm gì, khi nào đỏ thì xử lý ra sao.
