**English** | [简体中文](README.md)

# dsh-agently-qqmail-panel

Current version 0.2.4; verified on Linux (DSH 0.2.2-rc.5).

Agent Mail panel for [DeepSeek Harness](https://github.com/deepseek-ai): a self-contained mailbox in the sidebar, backed by [`@tencent-qqmail/agently-cli`](https://www.npmjs.com/package/@tencent-qqmail/agently-cli).

The Host half is the only trust boundary — authentication, validation, sanitizing, confirmation tokens and every write to disk happen there. The browser half only renders and collects form input.

## Features

- Sign in once through the Agently CLI's OAuth device flow; the panel never stores or forwards a token.
- Browse `inbox / sent / trash / spam`, read a message, search with three scopes, filter for unread.
- Write, reply, reply-all, forward, move to trash, delete permanently, empty the trash.
- Attach files by upload; download attachments through a verified filesystem path.
- English and Chinese dictionaries; theme colors inherited from the host.
- New-mail push (optional, off by default): when enabled, one `message +watch` stream stays alive in the Host, the panel polls a local buffer, and the sidebar icon shows an unread dot. Only `{dir, message_id, occurred_at}` crosses that channel — never a body; the long poll keeps spending request quota.
- A phone layout: below 768px of panel width the three columns become three screens — folders with an inbox-only unread badge, then the list, then the message — each with a back control.
- Compose and reply are a mail sheet: a header bar (cancel, centered title, send), hairline-separated header rows, a borderless body that fills the pane, and a bottom toolbar for attachments, body format and the mode switches.

## Review before execute

Every action with a side effect is two-phase:

1. **Preview.** The Host validates parameters and computes a digest, then answers
   `202 {status:'pending', summary, confirmToken, expiresIn}` — **without running any command that could change anything**.
2. **Confirm.** The same request carries the token. The Host checks it (present, unexpired, unused, digest matching) and burns it, then executes.

The digest covers every executable field: recipients, cc, bcc, subject, body SHA-256, body format, attachment hashes, `replyAll`, `includeAttachments`, the `DELETE ALL` phrase, and the cleanup cutoff. What the review card showed is what runs; any difference is a `409` and a fresh review.

A token is **not** proof that a human is present — an Agent running as the same uid holds the same credentials. It stops misclicks and content swaps.

## Security model

| Area | Handling |
|---|---|
| Callers | Routes live under the `/api` prefix, after the host's Host/Origin fence and authentication. Non-owner peers get `403`; unauthenticated clients get `401`. |
| Mail HTML | `sanitize-html` allowlist: `<script>`, `<style>`, `on*`, `style=`, `<base>`, `<meta http-equiv="refresh">`, `<svg>`, `<form>` and friends are dropped; `<a>` is rewritten to a non-clickable `<span>`. |
| Rendering | `iframe sandbox=""` (no scripts, no forms) with a CSP `meta` at the top of the `srcdoc`; remote images never load, and each `<img>` becomes a placeholder carrying its alt text. |
| Attachments | Each download lands in a fresh empty subdirectory; the Host checks `lstat`, `realpath` and the parent directory before returning any bytes. A suspicious product is renamed into `quarantine/`, never deleted in place. |
| Egress text | Every error and log line goes through `redact()`: tokens, mailbox local parts and home paths are masked. |
| Quotas | Per-route buckets (reads 60/min, writes 20/min, uploads 5/min and 2 concurrent) answer `429` **without spawning the CLI**. Every real CLI call also shares an upstream budget (default 8/min, 80/hour) and waits instead of exhausting the account quota. |

## Requirements

- DeepSeek Harness `0.2.2-rc.5` (`engines.dsh` pins `>=0.2.2-rc.5 <0.3.0`).
- `@tencent-qqmail/agently-cli` `1.0.18` — installed with the plugin by default; a global install works too, or point `cliPath` at one.

A local `link:` install does not resolve a package's own dependencies, so run `pnpm install` in the plugin directory once; otherwise the bundled CLI lookup fails and the panel falls back to a global install or reports it missing.

## Configuration

All keys are optional; defaults shown.

| Key | Default | Meaning |
|---|---|---|
| `cliPath` | `""` | Empty resolves per bundled → global. |
| `bundledCli` | `true` | Use the copy installed with the plugin. |
| `runtimeDir` | `<dshHome>/agently-qqmail-panel` | Working root; `0700`, `realpath`-frozen at start. |
| `uploadsRoot` | `<runtimeDir>/uploads` | Staging root; must live under `runtimeDir`. |
| `attachmentDir` | `<runtimeDir>/attachments` | Download target; also the download `cwd`. |
| `attachmentQuotaBytes` | `1073741824` | Total attachment bytes, quarantine included. |
| `uploadTtlMs` | `600000` | Staging lifetime. |
| `attachmentRetentionDays` | `7` | Download retention. |
| `confirmTtlMs` | `120000` | Write-action token lifetime. |
| `authTtlMs` | `60000` | Sign-out and install token lifetime. |
| `maxUploadBytes` | `10485760` | Per-file upload cap, lowered by the account limit. |
| `maxRequestBytes` | `2097152` | Business body cap for non-upload routes. |
| `listPollMs` | `120000` | List refresh interval. |
| `listCacheMs` | `60000` | How long one folder page stays warm. A new message invalidates its folder immediately. |
| `doctorCacheMs` | `30000` | `/doctor` cache; invalidated on sign-in, sign-out and install. |
| `countsCacheMs` | `600000` | Unread cache for the inbox badge and the sidebar dot. One `+list` call for the inbox only. |
| `unreadCounts` | `true` | Show the inbox unread badge on the phone folder screen; sent/trash/spam are never checked. |
| `upstreamRequestsPerMinute` | `8` | Plugin-side cap on upstream requests per minute; the account allows 10, reserving room for the watcher and bursts. |
| `upstreamRequestsPerHour` | `80` | Plugin-side cap on upstream requests per hour; the account allows 200, reserving room for the watcher long poll. |
| `upstreamMaxWaitMs` | `15000` | Longest time a request may wait for quota; beyond that it returns 429 with an accurate `Retry-After`. |
| `watch` | `false` | Keep the new-mail stream alive. `+watch` long polling measures about 2–3 requests/minute and eats most of the 200/hour budget, so it is off by default. |
| `watchBufferSize` | `50` | Events retained for a panel that opens later. |
| `watchReconnectMax` | `6` | Restarts before the watcher reports `failed` and stops. |
| `unreadPollMs` | `60000` | Unread poll interval. |
| `unreadBadge` | `false` | Unread dot on the sidebar icon. |
| `allowGlobalInstall` | `false` | Enables `POST /install-cli-global`; otherwise `403`. |
| `allowSkillInstall` | `false` | Enables `POST /install-skill`; otherwise `403`. |

## Known limits

- Verified on Linux only; Windows and macOS are untested.
- Polling only — no real-time push.
- The watch stream is off by default; when enabled its long poll keeps spending request quota. It dies with sleep, network loss, or an expired grant. The settings card reports the watcher state, and it stops retrying after `watchReconnectMax` instead of looping. A rate limit (exit 7) stops it immediately so it cannot compete with the panel for quota; reload the plugin after the quota recovers to restart it.
- The unread dot reflects the real inbox unread count: seeded from the Host when the page loads, adjusted as mail arrives or is read, and re-read after a write and when the tab regains focus.
- Automated reactions — auto-reply, auto-download, keyword rules — are deliberately out of scope: a mail-triggered action would bypass the review step, and anyone who can send you mail would control the trigger. Use the `agently-mail` skill from an Agent, or a scheduled task.
- The inbox unread badge follows new mail: the Host drops its counts cache on every new-mail event, so a
  re-read always answers with a fresh number, and the panel re-reads whenever its data is older
  than ten minutes.
- The inbox unread badge is bounded: the CLI has no count endpoint, so it is counted from one page of at most 50 unread messages and shows `50+` beyond that. Nothing unread means no badge. `Sent/Trash/Spam` are not checked at all; their lists are fetched only when the user opens them.
- No restore from trash (the CLI has no such subcommand).
- Plain text and Markdown bodies; no rich-text editor.
- Drafts live in component state and are lost when the panel switches.
- Marketing mail loses its visual design when `<style>` is dropped; that is a deliberate trade.

## Development

```bash
pnpm install
```

The self-test suite — 75 checks over digests, exit codes, sanitizing, file names and routes — is kept
out of this repository and runs locally as `node test/run.mjs`.

Verified against a live mailbox: `--version`/`auth status`/`+me`/`+list`/`+read` normalization, the
`202 → 409 (tampered) → 200 → 409 (replayed)` send cycle with an attachment, `+trash` then `+delete`,
and the three authentication assertions on the running server (401 without a cookie, 403 for an
untrusted `Host`, 403 for a forged `Origin`).

Host code is loaded at activation, so a source change needs a `dsh web` restart; the profile uses
`link:` and therefore picks up the new files on the next boot.

## License

MIT
