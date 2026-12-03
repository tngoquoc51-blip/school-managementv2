---
name: typescript-strict
description: Write strictly typed TypeScript for Node and frontend projects. Use whenever the user mentions TypeScript, tsconfig, type errors, generics, zod, "any", or converts JavaScript to TypeScript.
---

# TypeScript Strict

## Config baseline
`"strict": true`, `"noUncheckedIndexedAccess": true`, `"noImplicitOverride": true`, `"exactOptionalPropertyTypes": true` (when feasible).

## Rules
- No `any`. Use `unknown` and narrow it. Never silence errors with `@ts-ignore`; if unavoidable use `@ts-expect-error` with a reason.
- Validate runtime data at boundaries (HTTP, env, JSON) with `zod`, then infer types: `type T = z.infer<typeof schema>`.
- Model variants with discriminated unions and exhaustive `switch` (`const _x: never = value`).
- Prefer `type` for unions/utility types, `interface` for extendable object shapes.
- Use `readonly`, `as const`, and `satisfies` to keep types precise.
- Export explicit return types on public functions.
- Async: always handle rejections; use `Promise.all` for independent work.
- Converting JS: rename gradually, enable strict per folder, fix by adding real types rather than casts.

## Verify
`tsc --noEmit`, eslint with `@typescript-eslint`, then tests.
