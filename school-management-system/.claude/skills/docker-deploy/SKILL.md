---
name: docker-deploy
description: Docker, docker-compose và triển khai. Dùng skill này khi làm việc với Dockerfile, docker-compose.yml, biến môi trường, container không chạy, cổng bị trùng, "chạy trên máy khác", "deploy", "đóng gói".
---
# Docker & triển khai

- **Dockerfile**: image nền gọn có phiên bản cố định (không `latest`); multi-stage để giảm dung lượng; chép file phụ thuộc trước để tận dụng cache; chạy bằng user không phải root; có `.dockerignore`.
- **docker-compose**: mỗi dịch vụ một container; `depends_on` + `healthcheck` cho DB; volume cho dữ liệu DB; mạng nội bộ, chỉ mở cổng cần thiết.
- **Biến môi trường**: dùng file `.env` (không commit) + `.env.example` mô tả các biến; không đưa mật khẩu vào image.
- **Gỡ lỗi container**: `docker compose ps`, `docker compose logs -f <dịch vụ>`, `docker compose exec <dịch vụ> sh`; kiểm tra cổng, tên host giữa container (dùng tên dịch vụ, không dùng `localhost`).
- **Dữ liệu**: nhắc sao lưu trước lệnh nguy hiểm (`down -v` xóa volume!). Luôn hỏi trước khi chạy các lệnh xóa dữ liệu.
- **Chạy lại sạch**: `docker compose up -d --build`.
- Đầu ra: file đã sửa + lệnh để chạy + cách kiểm tra dịch vụ hoạt động.
