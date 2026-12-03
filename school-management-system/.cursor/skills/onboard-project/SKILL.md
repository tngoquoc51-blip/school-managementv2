---
name: onboard-project
description: Làm quen một dự án mới và tự điền thông tin vào AGENTS.md. Dùng skill này khi vừa mở dự án lần đầu, khi người dùng nói "đọc dự án", "tóm tắt dự án", "dự án này dùng gì", "bắt đầu", hoặc khi mục 1 của AGENTS.md còn dấu < >.
---
# Làm quen dự án

1. **Quét cấu trúc**: liệt kê thư mục gốc 2 cấp; bỏ qua `node_modules`, `bin`, `obj`, `.git`, `venv`, `__pycache__`.
2. **Nhận diện công nghệ** từ các file đặc trưng:
   - `package.json` → Node/React/Vue (xem `scripts`, `dependencies`)
   - `requirements.txt`, `pyproject.toml`, `manage.py` → Python/Django/FastAPI/Flask
   - `pom.xml`, `build.gradle` → Java/Spring
   - `*.csproj`, `*.sln` → C#/.NET
   - `Dockerfile`, `docker-compose.yml` → dịch vụ, cổng, biến môi trường, DB
3. **Tìm lệnh** cài đặt, build, chạy, test (từ README, scripts, compose).
4. **Tóm tắt kiến trúc** (≤ 15 dòng): thành phần, luồng dữ liệu chính, nơi đặt nghiệp vụ, nơi cấu hình.
5. **Điền mục 1 của `AGENTS.md`** (loại ứng dụng, ngôn ngữ, DB, lệnh build/test/chạy) và đề xuất bỏ các skill không liên quan.
6. Ghi lại những điểm chưa rõ thành danh sách câu hỏi cho người dùng (tối đa 5). Không đoán bừa.
Chỉ đọc, chưa sửa code trong bước này (trừ AGENTS.md khi được đồng ý).
