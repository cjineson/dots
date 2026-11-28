---
name: pull-request-workflow
description: Prepare, create, or update a Dots pull request, including validation, commit conventions, and release-aware PR descriptions.
---

# Dots pull request workflow

Use this workflow when asked to create or update a pull request. Follow the
current session's permissions and instructions for commits, pushes, and
remote changes.

1. Inspect the worktree, current branch, upstream, and any existing PR. Keep
   unrelated changes out of the commit; never overwrite another person's work.
2. Read `README.md`, `etc/agent-project-guide.md`, and the relevant design
   decisions. Preserve Expo Go compatibility and older archive imports.
3. Validate the actual changes. Run `npm run typecheck` and `npm test` for code;
   for Expo or native UI changes also run `npx expo-doctor` and iOS and Android
   Expo exports. Run focused browser tests when relevant. Report failures and
   whether physical-device testing was performed. Clean up only test outputs
   created for the task; never include generated exports in commits.
4. When a commit is requested or needed for a requested push, stage only the
   intended files. Use a conventional commit subject and include the
   `Co-authored-by: Copilot <223556219+Copilot@users.noreply.github.com>`
   trailer. Do not amend unless asked.
5. For a requested PR update, push the intended branch and update the existing
   PR rather than opening a duplicate. For a new PR, use the requested base and
   head; otherwise use the repository's default base and current branch.
6. Use a concise conventional PR title: squash-merge titles affect release
   versioning. The description should summarize the complete PR, compatibility
   implications, validation actually performed, and any device-testing gaps.
   Verify the remote branch, title, description, and PR state afterward.

Check `command -v rtk` once per session and follow `AGENTS.md` for command
wrapping. If `gh pr edit` fails because of its legacy GraphQL query, use the
GitHub API to update the PR and verify the result.
