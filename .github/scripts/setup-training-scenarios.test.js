"use strict";

const assert = require("node:assert/strict");
const { execFileSync } = require("node:child_process");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const test = require("node:test");

test("setup works when the default and an existing practice branch are in other worktrees", (t) => {
  const temp = fs.mkdtempSync(path.join(os.tmpdir(), "course-setup-test-"));
  t.after(() => fs.rmSync(temp, { recursive: true, force: true }));
  const repo = path.join(temp, "repo");
  const remote = path.join(temp, "remote.git");
  const bin = path.join(temp, "bin");
  fs.mkdirSync(repo);
  fs.mkdirSync(bin);

  const env = {
    ...process.env,
    PATH: `${bin}${path.delimiter}${process.env.PATH}`,
    GIT_CONFIG_GLOBAL: path.join(temp, "gitconfig"),
    GIT_CONFIG_NOSYSTEM: "1",
    GIT_TERMINAL_PROMPT: "0",
  };
  const git = (cwd, ...args) =>
    execFileSync("git", args, { cwd, env, encoding: "utf8", stdio: "pipe" }).trim();
  const gitPath = execFileSync("which", ["git"], { encoding: "utf8" }).trim();
  const source = path.resolve(__dirname, "../..");
  for (const file of [
    ".github/scripts/setup-training-scenarios.js",
    "samples/book-app-web/src/App.tsx",
    "samples/book-app-web/src/components/ReadingStats.tsx",
    "samples/book-app-web/README.md",
  ]) {
    const destination = path.join(repo, file);
    fs.mkdirSync(path.dirname(destination), { recursive: true });
    fs.copyFileSync(path.join(source, file), destination);
  }

  fs.writeFileSync(path.join(bin, "gh"), `#!/bin/sh
case "$1 $2" in
  "repo view") echo '{"nameWithOwner":"learner/course","defaultBranchRef":{"name":"main"},"hasIssuesEnabled":true}' ;;
  "api user") echo learner ;;
  "workflow list") echo '[{"path":".github/workflows/book-app-web.yml","state":"active"}]' ;;
  "label list"|"issue list"|"pr list") echo '[]' ;;
  "pr create") echo https://github.com/learner/course/pull/1 ;;
  "pr view") echo '{"comments":[]}' ;;
esac
`, { mode: 0o755 });
  fs.writeFileSync(path.join(bin, "git"), `#!/bin/sh
if [ "$1 $2 $3" = "remote get-url origin" ]; then
  echo https://github.com/learner/course.git
else
  exec "${gitPath}" "$@"
fi
`, { mode: 0o755 });

  git(temp, "init", "--bare", "--initial-branch=main", remote);
  git(repo, "init", "--initial-branch=main");
  git(repo, "config", "user.name", "Course Test");
  git(repo, "config", "user.email", "course-test@example.com");
  git(repo, "add", ".");
  git(repo, "commit", "-m", "Initial course");
  const baseCommit = git(repo, "rev-parse", "HEAD");
  git(repo, "remote", "add", "origin", remote);
  git(repo, "push", "origin", "main");
  git(repo, "branch", "session");
  git(repo, "switch", "session");
  git(repo, "worktree", "add", path.join(temp, "main-worktree"), "main");
  git(repo, "branch", "practice-card-polish", "main");
  git(repo, "worktree", "add", path.join(temp, "practice-worktree"), "practice-card-polish");
  git(repo, "push", "origin", "main:refs/heads/practice-search-case-bug");

  const script = path.join(repo, ".github/scripts/setup-training-scenarios.js");
  const runSetup = (...args) =>
    execFileSync(process.execPath, [script, ...args], {
      cwd: repo, env, encoding: "utf8", stdio: "pipe",
    });

  runSetup("--dry-run");
  assert.equal(git(repo, "branch", "--show-current"), "session");
  runSetup("--yes");
  assert.equal(git(repo, "branch", "--show-current"), "session");
  assert.equal(git(repo, "rev-parse", "main"), baseCommit);
  assert.equal(git(repo, "status", "--porcelain"), "");
  assert.equal(git(repo, `--git-dir=${remote}`, "rev-parse", "refs/heads/practice-card-polish"), baseCommit);
  assert.equal(git(repo, `--git-dir=${remote}`, "rev-parse", "refs/heads/practice-search-case-bug"), baseCommit);
  for (const branch of [
    "practice-unread-count-bug",
    "practice-empty-state-copy",
    "practice-failing-stats-check",
    "fix-empty-state-copy",
    "feature-reading-dashboard",
  ]) {
    assert.equal(git(repo, `--git-dir=${remote}`, "rev-parse", `refs/heads/${branch}^`), baseCommit);
  }
  runSetup("--yes");
  assert.equal(git(repo, "branch", "--show-current"), "session");
});
