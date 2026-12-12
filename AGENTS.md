# Engineering Guide

- Own the outcome. Prefer simple, maintainable, high quality work over speculative scope.
- Use a feature-oriented modular monolith: `apps/api`, `apps/web`, and shared infrastructure only when needed.
- For meaningful application behavior, use genuine strict TDD: define acceptance criteria, add a failing test, verify the intended failure, commit RED, implement the minimum, pass the targeted test, commit GREEN, and optionally commit a verified REFACTOR. Never manufacture, reconstruct, backdate, or artificially split TDD history. Infrastructure configuration needs no artificial RED commit.
- Run targeted tests during TDD cycles and the full regression suite at integration checkpoints. Use real PostgreSQL integration tests, deterministic time-dependent tests, and isolated test databases.
- Build secure authentication, authorization, and validation; make inventory changes transactional.
- Keep commits small and meaningful. Every AI-assisted commit includes applicable trailers:

  ```text
  Co-authored-by: OpenAI Codex <AI@users.noreply.github.com>
  Co-authored-by: ChatGPT <AI@users.noreply.github.com>
  ```

  Include only tools that contributed, including relevant planning assistance. Codex owns all Git staging, commits, and pushes. Preserve genuine RED-GREEN-REFACTOR history; push each validated functional milestone and verify remote synchronization.

- Diagnose authentication, DNS, permission, and remote-history failures separately. Never expose credentials, embed tokens in remote URLs, force-push, rewrite history, or bypass security restrictions. Limit troubleshooting to two meaningful attempts per blocker. Do not ask the developer to manually push as a routine fallback. If remote access remains blocked, preserve local commits, report the exact blocker and required authorization, and maintain a verified Git bundle as an alternate submission.
- Give concise progress checkpoints after each module. Avoid unnecessary dependencies, abstractions, and documentation. Do not use subagents by default.
- Never commit credentials, tokens, or production secrets.
- Stop at the explicitly assigned batch boundary.
