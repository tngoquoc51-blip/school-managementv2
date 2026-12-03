---
name: python-backend
description: Viết và sửa backend Python (Django, FastAPI, Flask). Dùng skill này khi làm việc với file .py, requirements.txt, pyproject.toml, models/serializers/routers, SQLAlchemy, Django ORM, pytest, virtualenv.
---
# Backend Python

- **Môi trường**: dùng virtualenv (`python -m venv venv`), ghim phiên bản trong `requirements.txt`/`pyproject.toml`.
- **Phong cách**: PEP 8, type hints cho hàm công khai, docstring ngắn; đặt tên `snake_case` (hàm/biến), `PascalCase` (lớp).
- **Cấu trúc**: tách `routers/views` (nhận-trả) – `services` (nghiệp vụ) – `repositories/models` (dữ liệu) – `schemas/serializers` (vào/ra).
- **Kiểm tra dữ liệu**: Pydantic (FastAPI) hoặc Serializer/Form (Django); không tin dữ liệu thô từ request.
- **DB**: ORM tham số hóa; tránh N+1 (`select_related`/`prefetch_related`, `joinedload`); migration (`alembic`/`makemigrations`).
- **Cấu hình & bí mật**: đọc từ biến môi trường (`.env` không commit), không hard-code.
- **Lỗi**: ném exception có ý nghĩa, trả mã HTTP đúng; không `except:` trần.
- **Async**: không gọi code chặn trong hàm `async`.
- **Test**: `pytest`, fixture cho DB test; chạy `pytest -q` sau khi sửa.
