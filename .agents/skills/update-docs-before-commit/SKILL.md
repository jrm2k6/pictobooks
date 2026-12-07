---
name: update-docs-before-commit
description: >-
  Run this skill BEFORE every git commit. It checks what code changed, identifies
  which documentation files need updating, updates them, and stages the updates
  alongside the code so they land in the same commit. Invoke whenever you are
  about to stage files or run `git commit`, when asked to "commit this", when
  creating a PR, or when wrapping up any implementation task. Never skip it —
  a commit that changes an interface without updating its docs is an incomplete
  commit.
---

# Update Documentation Before Commit

Before staging or committing, check whether documentation needs updating and
include those updates in the same commit as the code.

## Why this matters

Docs that drift from the code they describe create confusion for every future
reader — human and AI alike. The OpenAPI spec, the screen-API map, and the
README files are the authoritative references for how the system works. Keeping
them in sync at commit time is cheaper than untangling the drift later.

## Step 1 — Identify what changed

```bash
git diff --name-only HEAD
git status --short
```

Collect all modified, added, or renamed files — both staged and unstaged.

## Step 2 — Map changed files to docs

Work through the table below. If a file on the left changed, the doc on the
right likely needs updating. Skip a row only if the change is purely internal
(refactoring, renaming a private symbol, fixing a type with no public effect).

| Changed file(s)                                   | Doc to update                                                                                 |
| ------------------------------------------------- | --------------------------------------------------------------------------------------------- |
| `apps/pipeline-cloudflare/src/api/router.ts`      | `docs/customer-api.openapi.yaml` — add/update/remove path entries                             |
| `apps/pipeline-cloudflare/src/api/pipelineApi.ts` | `docs/customer-api.openapi.yaml` — update request/response schemas                            |
| `apps/pipeline-cloudflare/src/api/auth.ts`        | `docs/customer-api.openapi.yaml` — update security scheme if the auth mechanism changed       |
| `apps/web/screens/*.jsx`                          | `docs/customer-screen-api-map.yaml` — update screen↔API operation mappings                   |
| `apps/web/app.jsx` (new or removed routes)        | `docs/customer-screen-api-map.yaml` — add or remove route entries                             |
| `package.json`, `pnpm-workspace.yaml`             | Root `README.md` — update install/run commands if scripts changed                             |
| `apps/pipeline-cloudflare/wrangler*.jsonc`        | `apps/pipeline-cloudflare/README.md` — update local/prod steps if bindings or env vars change |
| `apps/web/vite.config.js`                         | `apps/web/README.md` — update build/dev instructions if the config changed meaningfully       |

If none of the changed files maps to a doc, state that clearly and proceed
directly to the commit.

## Step 3 — Update the documentation

Read the current doc first. Find the section that covers the changed code and
update it in place. Preserve the surrounding style, indentation, and structure
— only touch what's now incorrect or missing.

**`docs/customer-api.openapi.yaml`** (OpenAPI 3.x): update `paths`,
`components/schemas`, or `components/securitySchemes`. When adding a new path,
follow the indentation and ordering already in the file. Keep `operationId`
values in camelCase.

**`docs/customer-screen-api-map.yaml`**: each screen entry maps to one or more
API operations plus the TanStack Query hooks that drive them. For a new screen
add a full entry; for a changed screen update its `operations` list.

**README files**: update only the specific command, flag, or env var that
changed. Don't rewrite surrounding prose unless it's now wrong.

## Step 4 — Stage the doc updates

Add updated doc files to the staging area alongside the code changes:

```bash
git add docs/customer-api.openapi.yaml      # if updated
git add docs/customer-screen-api-map.yaml   # if updated
git add README.md                            # if updated
git add apps/pipeline-cloudflare/README.md  # if updated
git add apps/web/README.md                  # if updated
```

Then proceed with the commit as normal.

## What counts as a public-interface change (must update docs)

- A route was added, removed, or its path/method changed
- A request or response body schema changed (new field, removed field, changed type, changed required/optional)
- A new screen was added or an existing screen's API dependencies changed
- A local dev command, env var, or wrangler binding changed

## What does NOT require a doc update

- Purely internal refactor with identical public behaviour
- Renaming a private function or variable
- Fixing a bug where the correct behaviour was already documented
- Changing test files only
