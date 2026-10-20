# STL Box Maker project instructions

These conventions apply to all future work in this repository.

## Commits

- Use Conventional Commits for every new commit: `<type>: <clear description>`.
- Use clear, descriptive commit messages that explain what changed.
- Keep unrelated changes in separate commits.

| Type | Purpose |
| --- | --- |
| `feat:` | New features |
| `fix:` | Bug fixes |
| `refactor:` | Code improvements |
| `test:` | Tests |
| `docs:` | Documentation |
| `chore:` | Maintenance |

## Release tags

- Follow semantic versioning for new release tags: `vMAJOR.MINOR.PATCH`, such as `v0.1.0` or `v0.2.0`.
- Create release tags for intentional releases, not for every commit.
- Preserve existing history and tags; these conventions apply going forward.

## Validation

- Run the relevant tests before committing.
- Report which checks passed or failed, and clearly identify any checks that could not be run. Do not claim unrun tests passed.

## History and publishing

- Never overwrite or rewrite existing Git history or force-push without the user's explicit approval.
- Ask for permission before pushing commits or tags to GitHub. Push only the approved commits and refs to the approved destination.

## Completion summary

- After each completed feature, provide a short summary of the changes, the commit message and hash if a commit was created, and whether the relevant tests passed.
