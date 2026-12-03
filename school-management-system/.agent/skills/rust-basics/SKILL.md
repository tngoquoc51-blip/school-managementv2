---
name: rust-basics
description: Write correct, idiomatic Rust (ownership, borrowing, error handling, cargo, async with tokio, web with axum). Use whenever the user mentions Rust, cargo, borrow checker, lifetimes, tokio, axum, or needs a safe high-performance program.
---

# Rust Basics

## Workflow
`cargo new`, then loop: `cargo check` -> `cargo clippy -- -D warnings` -> `cargo fmt` -> `cargo test`.

## Principles
- Prefer borrowing (`&T`, `&mut T`) over cloning; clone only when ownership is truly needed, and say why.
- Use `Result<T, E>` and the `?` operator. Libraries: `thiserror`; applications: `anyhow`. Avoid `unwrap()`/`expect()` outside tests and provably safe cases.
- Model state with enums and pattern matching; make illegal states unrepresentable.
- Prefer iterators over index loops.
- Fixing borrow-checker errors: shorten borrow scopes, restructure data, use indices or `Rc/Arc` only after simpler options fail. Do not sprinkle `clone()` blindly.
- Async: `tokio` runtime; never block inside async code (use `spawn_blocking`).
- Web: `axum` + `serde` + `sqlx`; share state via `Arc<AppState>`.
- Dependencies: check crate maintenance and features before adding.

## Teach mode
When the user is learning, explain each compiler error in plain language before showing the fix.
