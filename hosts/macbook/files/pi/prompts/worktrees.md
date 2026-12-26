---
description: Notes on working in a git worktree and cherry-picking it back (not a real prompt yet)
---

# Working in a git worktree

These are notes for me, to turn into a real prompt later.

A worktree is a second folder for the same repo, with its own branch checked out. Two agents can work on the same project
at once without touching each other's files, and the work comes back to `main` without a PR.

The examples use the `homelab` project and a branch called `my-change`.

## The whole process

```sh
# 1. Create the worktree, from the main checkout
cd ~/homelab
git worktree add ../.worktrees/homelab/my-change -b my-change

# 2. Set it up
cd ../.worktrees/homelab/my-change
bun install

# 3. Work, review, and commit there
git add <files>
git commit -m "feat(pi): ..."

# 4. Copy the commits onto main
cd ~/homelab
git cherry-pick main..my-change

# 5. Clean up
git worktree remove ../.worktrees/homelab/my-change
git branch -D my-change
```

## What each step does

### 1. Create the worktree

`git worktree add <folder> -b <branch>` makes the folder, creates the branch, and checks it out there. The main checkout
stays on its own branch.

- **It starts from the last commit.** Uncommitted changes in the main checkout don't come along.
- **It can go anywhere,** because Git keeps a record of each one in `.git/worktrees/`. I keep them in a hidden
  `.worktrees` folder beside the project. Zed's `git.worktree_directory` setting puts the ones it creates there too.
- **Zed lists it by itself.** Its worktree menu can switch to it, open it in a new window, or delete it.
- **A branch can only be checked out in one worktree at a time.**

`git worktree list` shows them all.

### 2. Set it up

Files that Git ignores, like `node_modules` and `.env`, aren't in the new folder. Install the packages again, and copy over
anything else the project needs.

In `homelab`, `bun install` also runs `tofu init`, which fails when the AWS login has expired. Log in with
`aws sso login --profile adamhl8` and run `bunx bask prepare`, because the commit hook runs `tofu plan` and won't let
anything be committed until that works.

### 3. Work and commit

Everything works like in a normal checkout. Commits go into the repo that both folders share, so the main checkout can use
them right away, with no push or fetch.

Only commits can be brought over, so commit everything first.

### 4. Copy the commits onto main

`git cherry-pick main..my-change` takes each commit that's on `my-change` but not on `main`, and makes a copy of it on the
branch that's checked out, which is `main` here. For a single commit, `git cherry-pick my-change` does the same.

A merge would work too. Cherry-picking keeps the history a straight line with no merge commit, even when `main` has new
commits since the worktree was created.

Another agent can have uncommitted changes in the main checkout while this runs, with two limits. Git refuses to start when:

- **anything is staged,** even in other files
- **an uncommitted change is in a file the commits also change**

Run `git status` first to check for both.

### 5. Clean up

`git worktree remove` deletes the folder. It refuses when something in there isn't committed, so nothing gets lost by
accident.

`git branch -D` deletes the branch. The lowercase `-d` refuses, because the copies on `main` are new commits and Git doesn't
see the branch as merged. Check with `git log` that the commits are on `main` first. I have to run this one myself, because
`cc-safety-net` blocks it for agents.

## When something goes wrong

- **The cherry-pick was refused before it started** ("your local changes would be overwritten"). Run
  `git cherry-pick --quit`, commit or unstage what's in the way, and try again. **Don't use `--abort` here. It deletes
  staged changes,** which could be another agent's work.
- **The cherry-pick stopped at a conflict.** Both sides changed the same lines. Fix the files, `git add` them, and run
  `git cherry-pick --continue`. To give up, `git cherry-pick --abort` puts `main` back how it was, and leaves
  uncommitted changes in other files alone.
- **The main checkout says "this operation must be run in a work tree".** Something set `core.bare` to `true`, which
  `git config core.bare false` undoes. In a worktree, Git gives hooks a `GIT_DIR` that points at the real repo, so a test
  that runs `git init` in a temp folder changes the real repo instead. Such a test has to drop the `GIT_*` variables.
- **I deleted a worktree's folder by hand.** `git worktree prune` clears the record Git still has.
- **I want to move a worktree.** Use `git worktree move <folder> <new-folder>`, because Git loses track of one that's moved
  by hand.

## In this repo

- **Never run `tsinfra apply` from a worktree.** It links the dotfiles to the folder it runs from, so they'd break when the
  worktree is removed.
- **Pi loads its extensions, prompts, and skills from `~/homelab`.** A change in a worktree doesn't show up in Pi until it's
  on `main`, and then after `/reload`.
