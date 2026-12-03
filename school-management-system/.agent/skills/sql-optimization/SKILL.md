---
name: sql-optimization
description: Diagnose and speed up slow SQL queries and design indexes for PostgreSQL, MySQL, SQL Server. Use whenever the user mentions slow query, EXPLAIN, index, N+1, deadlock, pagination performance, or database performance tuning.
---

# SQL Optimization

## Method
1. Get the real query and table sizes. Never guess.
2. Run the plan: PostgreSQL `EXPLAIN (ANALYZE, BUFFERS)`, MySQL `EXPLAIN ANALYZE`, SQL Server actual execution plan.
3. Find the cost: sequential scan on a big table, bad row estimates, sort spills, nested loops over large sets.
4. Fix in this order: rewrite query -> add/adjust index -> fix schema -> cache.
5. Re-measure and report before/after.

## Rules of thumb
- Select only needed columns; avoid `SELECT *`.
- Index columns used in WHERE, JOIN, ORDER BY. Composite index order: equality columns first, then range, then sort.
- Do not wrap indexed columns in functions (`WHERE LOWER(email)=...`) unless a functional index exists.
- Prefer keyset pagination (`WHERE id > :last ORDER BY id LIMIT n`) over large `OFFSET`.
- `EXISTS` often beats `IN` with big subqueries; avoid `OR` across different columns.
- Fix N+1 with joins or batched `IN` queries.
- Too many indexes slow writes; drop unused ones.
- Keep transactions short; lock rows in a consistent order to avoid deadlocks.
- Always warn before running `DROP INDEX` or schema changes on production data.
