# Preserve the stable version and publish privately

This guide covers local checkpoints and an optional later upload to the private repository `https://github.com/unscriptedz/box-maker`. Nothing in this guide runs automatically. No repository has been pushed or created on GitHub by this task. Create and retain the stable local commit/tag before application feature changes begin.

The audited baseline has now been committed locally on `main` as `d72577c467dcb7bf64fe1374c7527baf2d188ea2` and tagged `stable-audited-2026-10-18`. Git integrity and the clean baseline working tree were verified. The author was configured for this repository only using the details you supplied. Subsequent JSON import/export work is kept separately from that baseline.

## Complete the local Git checkpoint

Install Git for Windows from its official distribution, or use an existing installation. In a new terminal, check:

```powershell
git --version
Set-Location 'D:\stl box maker'
git rev-parse --show-toplevel
```

If the last command reports an existing repository, keep its branch and history. Inspect `git status` and `git log -5 --oneline` before committing. Do not run a reset, force push, or replace `.git`. If it reports that this is not a Git repository, initialize one:

```powershell
git init -b main
```

Set your author identity for this repository if Git does not already know it. You can use the no-reply email shown in your GitHub email settings:

```powershell
git config user.name 'YOUR NAME'
git config user.email 'YOUR GITHUB NO-REPLY EMAIL'
```

The ignore rules exclude dependencies, build outputs, local tools, caches, test output, environment files, credential files and editor/temporary files. Review the actual files before committing:

```powershell
git status --short --untracked-files=all
git check-ignore node_modules/example dist/example .env .env.local .npmrc .tools/example credentials.json temporary.tmp
git add .
git diff --cached --stat
git diff --cached --name-only
git commit -m 'Preserve audited stable Formbox baseline'
git tag stable-audited-2026-10-18
git rev-parse HEAD
```

If that tag already exists, preserve it and choose another tag name. If an ignored credential or build file is already tracked in existing history, `.gitignore` does not untrack or erase it; inspect that case before proceeding. Never publish a secret merely because it was present in an older commit.

Keep the stable tag separate from subsequent feature commits. Optionally create an offline Git archive after the commit:

```powershell
git bundle create '..\formbox-local-backup.bundle' --all
git bundle verify '..\formbox-local-backup.bundle'
```

## Push only when you choose to

On GitHub, create a **private**, empty repository in your own account. Leave its README, license and gitignore initialization options empty so the local project's history can be used. Verify that its visibility is Private.

Back in the project, inspect existing remotes first:

```powershell
git remote -v
```

If no `origin` exists, add the URL of your new private repository. Replace the owner/repository placeholders; do not put a password or token in the URL:

```powershell
git remote add origin https://github.com/unscriptedz/box-maker.git
```

If `origin` already exists, verify its destination rather than replacing it automatically. Use GitHub's normal browser/credential-manager authentication. When you explicitly decide to upload the stable snapshot, push its tag:

```powershell
git push origin refs/tags/stable-audited-2026-10-18
```

To publish the stable `main` branch, first review it, then push it without force:

```powershell
git branch --show-current
git log --oneline --decorate -5
git log --oneline main -5
git push -u origin main
```

Review separate feature branches before publishing them. The stable tag continues to identify the baseline even after later commits. A rejection due to existing remote history requires inspection; do not use `--force` to bypass it.

Official guidance: [adding locally hosted code to GitHub](https://docs.github.com/en/migrations/importing-source-code/using-the-command-line-to-import-source-code/adding-locally-hosted-code-to-github) and [Git bundle documentation](https://git-scm.com/docs/git-bundle).
