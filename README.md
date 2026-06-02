# claude-pr-review CLI

[![npm version](https://badge.fury.io/js/claude-pr-review.svg)](https://www.npmjs.com/package/claude-pr-review)
[![npm downloads](https://img.shields.io/npm/dw/claude-pr-review)](https://www.npmjs.com/package/claude-pr-review)
[![Sponsor](https://img.shields.io/badge/Sponsor-%E2%9D%A4-pink?logo=GitHub)](https://github.com/sponsors/icgriggs14)

Claude-powered code review CLI for any git repo — find bugs, security issues, and logic errors locally before you push.

Works with **any git repository** and **any CI provider** (GitHub, GitLab, Bitbucket, etc.).

## Installation

```bash
npm install -g claude-pr-review
# or run without installing:
npx claude-pr-review --branch main
```

## Quick Start

```bash
# Set your Anthropic API key
export ANTHROPIC_API_KEY=sk-ant-...

# Review changes since last commit
npx claude-pr-review

# Review changes vs another branch
npx claude-pr-review --branch main

# Review specific files
npx claude-pr-review --files "src/**/*.js,lib/**/*.ts"

# Review a diff file
npx claude-pr-review --diff changes.patch

# Pipe a diff from stdin
git diff HEAD~1 | npx claude-pr-review --diff -
```

## Options

| Flag | Description | Default |
|------|-------------|---------|
| `--branch <name>` | Compare HEAD to this branch | — |
| `--diff <path>` | Review a diff file (`-` for stdin) | — |
| `--files <globs>` | Review files matching comma-separated globs | — |
| `--severity <level>` | Filter: `critical`, `warning`, `suggestion`, `all` | `all` |
| `--format <fmt>` | Output: `text`, `json`, `markdown` | `text` |
| `--model <model>` | Claude model to use | `claude-haiku-4-5-20251001` |
| `--max-files <n>` | Max files to review | `10` |

## Pre-commit Hook (Husky)

```bash
npm install --save-dev husky
npx husky init
```

`.husky/pre-commit`:
```bash
#!/bin/sh
git diff --cached | npx claude-pr-review --diff - --severity critical
```

This blocks commits with critical issues. Change to `--severity all` for full review.

## CI Integration

**GitHub Actions** (or use the companion [claude-pr-review](https://github.com/icgriggs14/claude-pr-review) Action):
```yaml
- name: Review with Claude CLI
  run: |
    npx claude-pr-review --branch ${{ github.base_ref }} --format markdown >> $GITHUB_STEP_SUMMARY
  env:
    ANTHROPIC_API_KEY: ${{ secrets.ANTHROPIC_API_KEY }}
```

**GitLab CI:**
```yaml
code-review:
  script:
    - npx claude-pr-review --branch $CI_MERGE_REQUEST_TARGET_BRANCH_NAME
  variables:
    ANTHROPIC_API_KEY: $ANTHROPIC_API_KEY
```

## Output Formats

**text** (default) — clean terminal output:
```
## Summary
This PR adds user authentication using JWT tokens.

## Issues
- 🔴 CRITICAL: JWT secret hardcoded in source code (line 42) — move to environment variable
- 🟡 WARNING: Token expiry set to 30 days — consider 1 hour for sensitive operations
- 💡 SUGGESTION: Add refresh token support for better UX

## Verdict
NEEDS WORK 🔧 — critical security issue must be resolved before merge.
```

**json** — for programmatic processing:
```json
{
  "review": "...",
  "model": "claude-haiku-4-5-20251001",
  "severity": "all"
}
```

**markdown** — for PR comments and CI summaries.

## Requirements

- Node.js 18+
- `ANTHROPIC_API_KEY` environment variable ([get one](https://console.anthropic.com))

---

*Find this useful? [Sponsor ☕](https://github.com/sponsors/icgriggs14)*

*Also check out the [claude-pr-review GitHub Action](https://github.com/icgriggs14/claude-pr-review) — automated PR review posted as PR comments.*
