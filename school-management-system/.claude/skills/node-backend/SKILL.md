---
name: node-backend
description: Viết và sửa backend Node.js/TypeScript (Express, NestJS, Fastify). Dùng skill này khi làm việc với package.json, file .js/.ts của server, routes/controllers, Prisma, Sequelize, TypeORM, Mongoose, jest.
---
# Backend Node.js

- **Phong cách**: ưu tiên TypeScript; `camelCase` biến/hàm, `PascalCase` lớp/kiểu; ESLint + Prettier theo cấu hình có sẵn.
- **Cấu trúc**: route → controller (mỏng) → service (nghiệp vụ) → repository/ORM.
- **Async**: `async/await` + bắt lỗi tập trung (middleware xử lý lỗi); không để Promise bị bỏ rơi.
- **Kiểm tra dữ liệu**: zod/joi/class-validator ở biên.
- **DB**: ORM tham số hóa, migration (`prisma migrate`, `sequelize-cli`...); tránh N+1.
- **Bảo mật**: `helmet`, CORS chặt, rate limit đăng nhập, băm mật khẩu (bcrypt/argon2), JWT có hạn dùng.
- **Cấu hình**: biến môi trường (`dotenv`), không commit `.env`.
- **Thư viện**: kiểm tra `npm audit`; không thêm package khi chưa hỏi.
- **Test**: jest/vitest + supertest; chạy `npm test` sau khi sửa.
