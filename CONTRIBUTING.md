# Contributing & Pull Request Standard

Thank you for your interest in contributing to **Ruijie RG-MA3063 OpenWrt Dashboard**!

## Pull Request & Review Workflow

Direct pushes to `main` are protected. All external contributions must go through a Pull Request:

1. **Fork** this repository and create a branch from `main` (e.g., `feat/topology-view` or `fix/mobile-layout`).
2. Enable the local commit-msg hook (see below) and follow the **Conventional Commits** standard.
3. Verify your changes locally with `npm run build` (and test on OpenWrt if modifying `openwrt/` Lua CGI or shell scripts).
4. Open a **Pull Request** targeting `main` using the PR template.
5. Wait for the automated **CI (`Typecheck & Build`)** check to pass and for maintainer review & approval (`@mohikhwan`).
6. Approved PRs are merged via **Squash Merge** with a clean Conventional Commit title.

## Commit Message Standard

This repository follows the **[Conventional Commits v1.0.0](https://www.conventionalcommits.org/)** specification.

## Commit Message Format
```text
<type>(<optional-scope>): <short imperative description>
```

### Allowed Types
| Type | Purpose |
| --- | --- |
| `feat` | New feature |
| `fix` | Bug fix |
| `docs` | Documentation changes |
| `style` | UI/CSS polish or formatting without behavior change |
| `refactor` | Code restructuring without changing external behavior |
| `perf` | Performance improvements |
| `test` | Adding or updating tests |
| `build` | Build pipeline or dependency updates |
| `ci` | CI/CD configuration |
| `chore` | Tooling, git hooks, maintenance |
| `revert` | Revert a previous commit |

### Examples
- `feat(auth): add OpenWrt session login and API protection`
- `fix(ui): make mobile navbar sticky and truncate long titles`
- `feat(search): add global quick-jump search across dashboard`
- `chore(git): enforce Conventional Commits via commit-msg hook`

## Enable Local Git Hooks & Template
Run once after cloning:
```bash
git config core.hooksPath .githooks
git config commit.template .gitmessage
```
