# Contributing & Commit Message Standard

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
