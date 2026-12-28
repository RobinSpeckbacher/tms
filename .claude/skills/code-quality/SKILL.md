---
name: code-quality
description: >
  Use this skill before delivering ANY code change — new features, bug fixes,
  refactors, one-liners. Activate when writing, editing, or reviewing code.
  Run the self-review checklist before reporting a task complete. Do not skip
  this skill because a change "looks small" — most regressions come from
  changes that looked small.
---

# Code Quality & Self-Review

## Workflow

1. **Understand** — Read the existing code before changing it. Know what invariants the surrounding code relies on.
2. **Write** — Implement the minimal change that satisfies the requirement. No speculative additions.
3. **Self-review** — Run through the checklist below before declaring done.
4. **Deliver** — Report completion only after the checklist passes. Name anything that was intentionally skipped and why.

---

## Project commands

Run from the repository root:

```
npx tsc --noEmit
npm run lint
npm test
npm run build
```

Lint must report 0 errors; existing warnings are known, but do not add new ones.

---

## Checklist

### Critical — run on every change

These catch the failures that break production or waste the most review time.

- [ ] **Does it do what was asked?**
  Re-read the original requirement. Confirm the code satisfies it exactly — not a related thing, not a superset.

- [ ] **Does it compile / parse cleanly?**
  Syntax errors and type errors must be zero before delivery. Run the type-checker or linter if one exists.

- [ ] **Are the obvious edge cases handled?**
  Null/undefined inputs, empty collections, zero values, boundary indices. Ask: *what happens if the caller passes the worst legal input?* Unhandled edges become production incidents.

- [ ] **No security regressions introduced?**
  Check for: unsanitised user input reaching a query/command/template, secrets hardcoded or logged, permissions widened, authentication bypassed. Security bugs are expensive to fix after the fact and may never be fully undone.

- [ ] **No unintended side effects?**
  Verify the change does not silently mutate shared state, write to disk, or call external services in paths where that was not expected.

- [ ] **Dead code removed?**
  Commented-out blocks, unused imports, orphaned variables. Dead code misleads future readers and inflates diffs.

---

### Standard — run on most tasks

Skip only when the change is genuinely trivial (e.g. a typo fix in a string literal).

- [ ] **Names are accurate and consistent with the codebase.**
  A name that lies about what a variable holds causes more bugs than a missing test. Match the naming conventions already in the file.

- [ ] **No magic literals.**
  Numbers and strings with non-obvious meaning belong in a named constant or enum. `7` means nothing; `MAX_RETRY_ATTEMPTS = 7` is self-documenting.

- [ ] **Error paths are complete.**
  Every operation that can fail must have its failure handled or explicitly propagated. Silently swallowing errors hides bugs until the worst moment.

- [ ] **The change is complete — no TODOs left in the delivery.**
  A TODO left in delivered code is a promise no one will keep. Either finish it or track it externally. Do not deliver half-finished work as if it were done.

- [ ] **Existing tests still pass.**
  Run the test suite if feasible. If a previously-passing test now fails, either fix the code or — only if the test was wrong — fix the test with an explanation.

- [ ] **New logic is covered by tests or the absence is justified.**
  Untested logic will regress silently. If tests are out of scope, say so explicitly rather than leaving coverage gaps unacknowledged.

- [ ] **No unnecessary coupling introduced.**
  New dependencies on modules, globals, or external services increase the blast radius of future changes. Add them only when necessary.

---

### Optional — apply to complex or high-risk tasks

Apply when: the change is large, touches critical paths, introduces new abstractions, or modifies shared infrastructure.

- [ ] **Concurrency safety.**
  If shared state is mutated from multiple goroutines/threads/async paths, confirm locking or immutability is correct. Race conditions fail intermittently and are hard to diagnose.

- [ ] **Performance is acceptable for realistic input sizes.**
  An O(n²) loop over 10 items is fine; over 100,000 items it is a production outage. Check the realistic upper bound before merging.

- [ ] **Rollback / migration path exists.**
  Schema changes, config changes, and flag changes should have a defined rollback. Ask: *if this breaks at 3 AM, how do we undo it in under 5 minutes?*

- [ ] **Observability is in place.**
  New failure modes need a way to be detected. Add logging or metrics at decision points where silent failure would be hard to diagnose.

- [ ] **The abstraction boundary is right.**
  New helpers/utilities/interfaces should be extractable for one of two reasons: they are reused, or they isolate a concern that is genuinely hard to test otherwise. Do not abstract speculatively.

- [ ] **External API contracts are respected.**
  If the change modifies a public interface, confirm all callers are updated. Partial updates leave the system in an inconsistent state that can be hard to detect.

---

## Delivery note format

When reporting a task complete, include a one-line note per skipped checklist item:

```
Skipped: [item] — [reason]
```

Example:
```
Skipped: new logic covered by tests — test harness not available in this environment; covered manually via integration run.
```

Silence on skipped items is not acceptable. Naming the skip turns an unknown risk into a known one.
