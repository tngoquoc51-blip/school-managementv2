# AGENTS.md — Quy tắc làm việc chung cho AI Agent

> Nguồn quy tắc DUY NHẤT. CLAUDE.md, Cursor và Antigravity đều trỏ về file này.
> Sửa ở đây một lần, mọi công cụ cùng cập nhật.

## 1. Thông tin dự án (điền một lần)
- Tên dự án: school-management-system (Quản lý học sinh)
- Loại ứng dụng: <web ASP.NET Core | desktop WinForms/WPF | API>
- Ngôn ngữ / framework: <C# .NET ...>
- Cơ sở dữ liệu: <SQL Server | SQLite | MySQL ...>
- Lệnh build: `dotnet build`
- Lệnh chạy test: `dotnet test`
- Lệnh chạy ứng dụng: `dotnet run`

## 2. Cách giao tiếp
- Trả lời bằng **tiếng Việt**, ngắn gọn, đi thẳng vào việc.
- Tên biến, hàm, lớp, commit: **tiếng Anh**. Comment: tiếng Việt, chỉ khi giải thích "tại sao".
- Không chắc thì **hỏi lại một câu** hoặc nêu rõ giả định, không đoán bừa.

## 3. Quy trình bắt buộc cho mọi thay đổi
1. **Hiểu trước:** đọc file liên quan và cấu trúc thư mục trước khi sửa.
2. **Lên kế hoạch ngắn** (3-6 gạch đầu dòng) nếu thay đổi chạm từ 2 file trở lên.
3. **Sửa nhỏ, từng bước:** mỗi lần một mục đích, không tiện tay "dọn" code không liên quan.
4. **Kiểm chứng:** chạy build/test; nếu không chạy được thì nói rõ là chưa kiểm chứng.
5. **Báo cáo:** file đã đổi, lý do, cách kiểm tra, rủi ro còn lại.

## 4. Chất lượng code
- Ưu tiên code **đơn giản, dễ đọc** hơn code "thông minh".
- Hàm làm một việc; tên mô tả đúng việc; tránh lồng quá 3 cấp.
- Không lặp code từ 3 lần trở lên: tách hàm/lớp dùng chung.
- Xử lý lỗi rõ ràng: không nuốt exception, không `catch` rỗng.
- Không để lại code chết, `TODO` không rõ chủ, hoặc `console/Debug` in thừa.

## 5. Bảo mật (không thương lượng)
- **Không** ghi mật khẩu, API key, chuỗi kết nối thật vào code hay commit. Dùng biến môi trường / user-secrets.
- Mọi dữ liệu từ người dùng phải được **kiểm tra và làm sạch**. Truy vấn DB dùng **tham số hóa**, không nối chuỗi SQL.
- Mật khẩu phải **băm** (bcrypt/Argon2/PBKDF2), không lưu dạng thô.
- Phân quyền kiểm tra ở **phía server**; không tin vào ẩn/hiện nút ở giao diện.
- Dữ liệu học sinh là dữ liệu cá nhân: chỉ lấy trường cần thiết, không ghi vào log.

## 6. Cơ sở dữ liệu
- Mọi thay đổi cấu trúc DB đi qua **migration**, không sửa tay trên DB thật.
- Có khóa chính, khóa ngoại, ràng buộc duy nhất cho dữ liệu cần duy nhất; đánh index cho cột hay tìm kiếm/join.
- Không xóa dữ liệu thật khi chưa cần: ưu tiên xóa mềm (`IsDeleted`) cho dữ liệu học sinh/điểm.

## 7. Git
- Commit nhỏ, theo mẫu `type(scope): mô tả` (feat, fix, refactor, test, docs, chore).
- Không commit file `bin/`, `obj/`, `.env`, `appsettings.*.json` chứa bí mật.
- Không tự `push --force`, không tự xóa nhánh/dữ liệu khi chưa được đồng ý.

## 8. Những việc phải HỎI trước khi làm
- Xóa file/thư mục, đổi cấu trúc DB trên dữ liệu có sẵn, nâng cấp phiên bản framework lớn.
- Thêm thư viện mới (nêu lý do, giấy phép, giải pháp thay thế).
- Thay đổi ảnh hưởng đăng nhập, phân quyền, hoặc dữ liệu điểm số.

## 9. Skill có sẵn (nạp khi gặp tình huống tương ứng)
| Skill | Khi nào dùng |
|---|---|
| `plan-feature` | Bắt đầu tính năng mới, yêu cầu còn mơ hồ |
| `debug-systematically` | Có lỗi, exception, hành vi sai |
| `code-review` | Xem lại code, trước khi commit/merge |
| `write-tests` | Viết hoặc bổ sung unit/integration test |
| `security-check` | Kiểm tra bảo mật, đăng nhập, phân quyền, nhập liệu |
| `refactor-safely` | Dọn dẹp, cải thiện cấu trúc mà không đổi hành vi |
| `db-design` | Thiết kế bảng, quan hệ, migration, tối ưu truy vấn |
| `api-design` | Thiết kế endpoint REST, DTO, mã lỗi |
| `git-commit` | Soạn commit, chia commit, mô tả PR |
| `dotnet-csharp` | Viết/sửa C# và .NET theo thông lệ tốt |

## 10. Skill bổ sung (bản cập nhật 1)
| Skill | Khi nào dùng |
|---|---|
| `onboard-project` | Mới mở dự án; mục 1 còn trống; cần tóm tắt kiến trúc |
| `school-domain` | Nghiệp vụ học sinh, lớp, điểm, điểm danh, học kỳ, xếp loại |
| `python-backend` | Backend Python (Django/FastAPI/Flask) |
| `node-backend` | Backend Node.js/TypeScript |
| `java-spring` | Backend Java Spring Boot |
| `frontend-dev` | Giao diện web, form, bảng, gọi API |
| `docker-deploy` | Dockerfile, docker-compose, triển khai |
| `performance-tuning` | Chậm, tối ưu truy vấn/trang |
| `error-logging` | Xử lý lỗi và ghi log |
| `auth-rbac` | Đăng nhập, phân quyền theo vai trò |
| `docs-writer` | README, tài liệu API, báo cáo đồ án |
| `ui-ux-review` | Góp ý giao diện, trải nghiệm |
| `data-import-export` | Nhập/xuất Excel, CSV, PDF |

Chỉ dùng skill backend khớp với ngôn ngữ thật của dự án; bỏ qua các skill còn lại.


## 11. Skill & lệnh nhanh bổ sung (bản cập nhật 2)
**Skill viết code đúng yêu cầu**
| Skill | Khi nào dùng |
|---|---|
| `implement-from-spec` | MỌI việc giao viết code: chốt tiêu chí chấp nhận → làm đúng và đủ → báo cáo bằng chứng |
| `spec-writer` | Ý tưởng mơ hồ cần thành đặc tả, user story, tiêu chí chấp nhận |
| `tdd-workflow` | Logic có quy tắc tính toán (điểm, xếp loại, học phí), muốn chắc chắn |
| `crud-module` | Làm trọn một module quản lý (dữ liệu → API → giao diện → test) |
| `match-codebase-style` | Thêm/sửa code trong dự án có sẵn: khớp phong cách cũ |
| `definition-of-done` | Trước khi báo xong/commit/nộp bài |
| `upgrade-migration` | Nâng cấp thư viện/framework, đổi phiên bản |
| `explain-code` | Giải thích code, chuẩn bị bảo vệ đồ án |
| `e2e-api-testing` | Test tích hợp API và luồng đầu-cuối |

**Lệnh nhanh** (Antigravity: gõ `/tên`; Cursor: gõ `/tên` trong ô chat)
`/plan` · `/implement` · `/fix` · `/review` · `/test` · `/ship` · `/explain` · `/onboard`

**Quy tắc vàng khi viết code theo yêu cầu**: làm đúng và đủ những gì được yêu cầu; việc hay nhưng ngoài phạm vi chỉ ghi vào "Đề xuất thêm"; không báo "xong" khi chưa chạy kiểm chứng.



## 12. Skill vibe-code du an lon (ban cap nhat 3)
| Skill | Khi nao dung |
|---|---|
| `architecture-design` | Thiết kế kiến trúc hệ thống cho dự án lớn: chia module, lớp, luồng dữ liệu, ghi ADR |
| `db-schema-design` | Thiết kế CSDL: bảng, khóa, quan hệ, chỉ mục, migration an toàn |
| `api-design` | Thiết kế API: đường dẫn, mã lỗi, phân trang, xác thực, tài liệu |
| `security-audit` | Rà soát bảo mật theo OWASP Top 10: injection, XSS, CSRF, phân quyền, bí mật |
| `code-review-pro` | Review code như kỹ sư senior: đúng, dễ đọc, an toàn, dễ bảo trì |
| `refactor-safely` | Tái cấu trúc code mà không làm hỏng chức năng cũ |
| `debug-systematic` | Tìm và sửa lỗi có hệ thống: tái hiện, khoanh vùng, tìm nguyên nhân gốc |
| `git-workflow` | Quy trình Git chuyên nghiệp: nhánh, commit, pull request, xử lý xung đột |
| `ci-cd-setup` | Thiết lập CI/CD: tự chạy test, lint, build, triển khai |
| `project-planning` | Chia dự án lớn thành milestone và nhiệm vụ nhỏ, có thứ tự và tiêu chí xong |
| `prompt-for-ai` | Soạn prompt vibe-code hiệu quả để AI làm đúng ngay lần đầu |
| `testing-strategy` | Chiến lược kiểm thử: unit, integration, e2e và độ phủ hợp lý |
| `dependency-audit` | Kiểm tra thư viện: lỗ hổng, bản cũ, giấy phép, thư viện thừa |

**Lenh nhanh them**: `/architect` · `/security` · `/refactor` · `/debug` · `/bigplan`

**Quy tac**: viec lon -> /bigplan truoc; thiet ke xong moi code; sua bug phai tim nguyen nhan goc; truoc khi nop chay security-audit va definition-of-done.
