---
name: polyglot-project-bootstrap
description: Choose a tech stack and scaffold a new project in any language (Node/TypeScript, Python, Java, .NET, Go, Rust, PHP, Flutter). Use whenever the user says "tạo dự án mới", "new project", "scaffold", "khởi tạo", or asks which language/framework to use for an app, API, CLI, or mobile app.
---

# Polyglot Project Bootstrap

## 1. Pick the stack (decide quickly, explain in 3 lines)
| Need | Default choice |
|---|---|
| Web fullstack, fast MVP | TypeScript + Next.js + PostgreSQL |
| REST API, team of juniors | Node (NestJS/Express) or Python (FastAPI) |
| Enterprise / school / bank style | Java Spring Boot or .NET (ASP.NET Core) |
| High-concurrency services, CLIs | Go |
| Systems, performance, safety | Rust |
| Content sites, quick CRUD | PHP Laravel |
| Mobile cross-platform | Flutter or React Native |
Respect any stack the user already named.

## 2. Scaffold checklist
- Folder layout: `src/`, `tests/`, `docs/`, `scripts/`
- `README.md` (what, how to run, how to test)
- `.gitignore`, `.editorconfig`, `.env.example`
- Formatter + linter configured for the language
- One passing smoke test
- `Dockerfile` + `docker-compose.yml` if a DB or multiple services exist
- CI file (`.github/workflows/ci.yml`) running lint + test + build
- `AGENTS.md` / `CLAUDE.md` describing commands and conventions

## 3. Verify
Run install, build, and test commands. Report the exact commands that worked.
