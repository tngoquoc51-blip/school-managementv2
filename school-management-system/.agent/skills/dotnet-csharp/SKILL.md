---
name: dotnet-csharp
description: Viết và sửa code C# / .NET theo thông lệ tốt. Dùng skill này khi làm việc với file .cs, .csproj, ASP.NET Core, Entity Framework, WinForms/WPF, async/await, LINQ, dependency injection.
---
# C# / .NET

- **Đặt tên**: PascalCase cho lớp/phương thức/thuộc tính; camelCase cho biến cục bộ/tham số; `_camelCase` cho field private; interface bắt đầu bằng `I`; hàm async kết thúc bằng `Async`.
- **Async**: `async/await` xuyên suốt, không `.Result`/`.Wait()`; truyền `CancellationToken` ở tầng API/IO.
- **Null**: bật nullable reference types; xử lý null rõ ràng thay vì `!`.
- **DI**: đăng ký service trong `Program.cs`; constructor injection; tránh `new` service trực tiếp.
- **EF Core**: `AsNoTracking()` cho truy vấn chỉ đọc; `Include` để tránh N+1; không để `DbContext` sống lâu; mọi thay đổi schema qua migration.
- **LINQ**: dễ đọc hơn "thông minh"; không gọi `ToList()` sớm rồi lọc trên bộ nhớ.
- **Tài nguyên**: dùng `using`/`await using` cho thứ cần giải phóng.
- **Cấu hình & bí mật**: `appsettings.json` cho cấu hình không nhạy cảm; bí mật dùng User Secrets/biến môi trường.
- **Ghi log**: `ILogger` với mức phù hợp; không log mật khẩu/dữ liệu cá nhân.
- Sau khi sửa: `dotnet build` rồi `dotnet test`.
