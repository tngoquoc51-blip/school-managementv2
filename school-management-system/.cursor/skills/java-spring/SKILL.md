---
name: java-spring
description: Viết và sửa backend Java Spring Boot. Dùng skill này khi làm việc với file .java, pom.xml, build.gradle, Controller/Service/Repository, JPA/Hibernate, Spring Security, JUnit.
---
# Java / Spring Boot

- **Cấu trúc**: Controller (mỏng) → Service (nghiệp vụ, `@Transactional`) → Repository (Spring Data JPA); DTO riêng, không trả thẳng Entity.
- **Đặt tên**: `PascalCase` lớp, `camelCase` phương thức/biến, `UPPER_SNAKE` hằng.
- **JPA**: tránh N+1 (`@EntityGraph`/`JOIN FETCH`); `FetchType.LAZY` mặc định; migration bằng Flyway/Liquibase.
- **Kiểm tra dữ liệu**: Bean Validation (`@Valid`, `@NotBlank`...); xử lý lỗi tập trung bằng `@ControllerAdvice`.
- **Bảo mật**: Spring Security, băm mật khẩu `BCryptPasswordEncoder`, phân quyền `@PreAuthorize`.
- **Cấu hình**: `application.yml` + biến môi trường; không để bí mật trong repo.
- **Test**: JUnit 5 + Mockito; `@SpringBootTest` có chọn lọc; chạy `mvn test` / `gradle test`.
