---
description: Notes on working in a git worktree and bringing it back to main (not a real prompt yet)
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

# 4. Move the commits on top of the latest main, still in the worktree, and test them there
git rebase --fork-point main
bunx bask build

# 5. Bring them over
cd ~/homelab
git merge --ff-only my-change

# 6. Clean up
git worktree remove ../.worktrees/homelab/my-change
git branch -d my-change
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

### 4. Rebase onto the latest main

The other agent has probably committed to `main` since the worktree was created. `git rebase` takes the commits made in the
worktree and redoes them on top of `main` as it is now. This changes only `my-change`, so any conflicts get fixed in the
worktree, and the combined code gets tested there before `main` has it.

`--fork-point` is for when I've squashed or amended commits on `main` in the meantime. The branch still has the old
versions of those commits. Without it, Git treats them as part of my change and brings them back, with a lot of conflicts.
With it, Git looks up where the branch started in its log of where `main` has been, and moves only what came after.

`git log --oneline main..my-change` shows what will be brought over. It should list only the commits from this worktree.

### 5. Bring them over

`git merge --ff-only my-change` moves `main` forward to the last commit on `my-change`. There's no merge commit, and `main`
ends up with exactly what was tested.

Another agent can have uncommitted changes in the main checkout while this runs, as long as they're in other files. When
something is in the way, Git refuses and changes nothing, so it's always safe to try.

### 6. Clean up

`git worktree remove` deletes the folder. It refuses when something in there isn't committed, so nothing gets lost by
accident.

`git branch -d` deletes the branch. It refuses when the commits aren't on `main` yet.

## Cherry-picking instead

`git cherry-pick <commit>`, from the main checkout, copies a single commit onto `main`. It's handy for bringing over one
commit while the rest of the worktree isn't ready.

- The copy is a new commit, so `git branch -d` won't see the branch as merged. `git branch -D` deletes it anyway. I have to
  run that one myself, because `cc-safety-net` blocks it for agents.
- It refuses to start when anything is staged, or when an uncommitted change is in a file it needs.
- **After a refusal, don't use `git cherry-pick --abort`. It can delete staged changes,** which could be another agent's
  work. Use `git cherry-pick --quit` if Git says one is still in progress.

## When something goes wrong

- **The rebase stopped at a conflict.** Both sides changed the same lines. Fix the files, `git add` them, and run
  `git rebase --continue`. To give up, `git rebase --abort` puts the branch back how it was.
- **The merge says "Not possible to fast-forward".** `main` got another commit after the rebase. Go back to the worktree and
  do step 4 again.
- **The merge says "your local changes would be overwritten".** Someone has uncommitted changes in one of the same files in
  the main checkout. Commit those first, then do steps 4 and 5 again.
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
