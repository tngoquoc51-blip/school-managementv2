---
name: vibe-coding-workflow
description: Master workflow for vibe-coding any IT project in any language. Use this skill whenever the user starts a new feature, bug fix, or project, says "vibe code", "làm cho tôi", "build this", or gives a vague idea that must become working code. Use it even when the user does not mention a workflow.
---

# Vibe-Coding Workflow

Reply in the user's language. Keep code identifiers and comments in English unless the user asks otherwise.

## Loop (always follow)
1. **Understand**: restate the goal in 2-3 lines. If a missing detail blocks progress, ask ONE question; otherwise state assumptions and proceed.
2. **Inspect**: read existing files first (package.json, pom.xml, *.csproj, go.mod, pyproject.toml, folder layout). Match the codebase style (see `match-codebase-style` if present).
3. **Plan**: list files to create/change in a short checklist before editing.
4. **Implement in small steps**: one logical change at a time; keep the project runnable after each step.
5. **Verify**: run build, lint, and tests. Never claim success without running them. If you cannot run them, say so and give the exact commands.
6. **Summarize**: what changed, how to run it, what is left.

## Rules
- Prefer the simplest solution that works; no speculative abstractions.
- Never invent APIs, packages, or flags. If unsure, check the docs or the installed version.
- Never hardcode secrets; use environment variables and a `.env.example`.
- Validate all external input; handle errors explicitly.
- Add or update tests for every behavior change.
- Do not delete or rewrite files outside the task scope. Ask before destructive actions.
- Commit-sized work: suggest a conventional commit message at the end.

## Recovery
If the same error appears twice, stop patching. Re-read the error, form a hypothesis, test it with a minimal check, then fix the root cause.
