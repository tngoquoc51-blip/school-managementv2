---
name: go-backend
description: Write idiomatic Go backend code (HTTP APIs, services, CLIs, concurrency). Use whenever the user mentions Go, Golang, go.mod, gin, chi, fiber, goroutines, channels, or wants a fast compiled backend.
---

# Go Backend

## Project layout
`cmd/<app>/main.go`, `internal/{handler,service,repo,model}`, `pkg/` only for truly reusable code. Run `go mod tidy`.

## Idioms
- Return errors, never panic for expected failures. Wrap: `fmt.Errorf("load user %d: %w", id, err)`; check with `errors.Is/As`.
- Accept interfaces, return structs. Define interfaces where they are used.
- Pass `context.Context` as the first argument; honor cancellation and timeouts.
- Avoid global state; inject dependencies via constructors.
- Concurrency: start goroutines only with a clear owner and exit path; use `errgroup`, `sync.WaitGroup`; protect shared data with channels or `sync.Mutex`. Run tests with `-race`.
- HTTP: set server timeouts; decode with size limits; validate input; return consistent JSON errors.
- DB: `database/sql` or `pgx`; use parameterized queries; close rows; use transactions for multi-step writes.
- Config from environment; structured logging with `log/slog`.

## Tests
Table-driven tests, `httptest` for handlers, fakes over heavy mocks. Commands: `gofmt -l .`, `go vet ./...`, `go test -race ./...`.
