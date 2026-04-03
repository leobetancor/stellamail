# Stellamail CLI — Full Spec

## Overview
Build a complete CLI email tool called `stellamail`. Think Himalaya but with safety rails baked in from day one. This is designed for both AI agents and humans to use.

## What Already Exists
- `existing-sender.js` — the working send functionality (duplicate blocking, attachment validation, signatures, templates, etc.)
- `config-example.json` — the config format

**DO NOT break the existing send functionality.** Build around it.

## Architecture

```
stellamail/
├── bin/
│   └── stellamail.js          # CLI entry point (#!/usr/bin/env node)
├── src/
│   ├── cli.js                 # Arg parser + subcommand router
│   ├── config.js              # Config loader (find + validate + resolve paths)
│   ├── commands/
│   │   ├── send.js            # Send email (port from existing-sender.js)
│   │   ├── inbox.js           # List inbox (IMAP)
│   │   ├── read.js            # Read single email (IMAP)
│   │   ├── search.js          # Search emails (IMAP)
│   │   ├── folders.js         # List folders (IMAP)
│   │   ├── log.js             # View send log
│   │   ├── test.js            # Test SMTP/IMAP connection
│   │   ├── accounts.js        # List configured accounts
│   │   └── templates.js       # List available templates
│   ├── imap.js                # IMAP client wrapper (using imapflow)
│   ├── smtp.js                # SMTP sender (using nodemailer)
│   ├── safety.js              # Duplicate check, attachment validation
│   ├── signature.js           # Signature builder
│   ├── template.js            # Template engine
│   ├── logger.js              # Send logging
│   └── format.js              # Terminal formatting (colors, tables)
├── package.json
├── config-example.json
└── README.md
```

## Dependencies
- `nodemailer` — SMTP sending
- `imapflow` — IMAP reading (modern, promise-based)
- `chalk` — Terminal colors
- `cli-table3` — Terminal tables
- `mailparser` — Parse email content for reading

No other dependencies. Keep it lean.

## Subcommands

### `stellamail send`
Port the existing sender. All existing flags must work:
- `--account`, `--to`, `--cc`, `--bcc`, `--subject`, `--body`, `--body-file`
- `--attachment` (repeatable), `--template`, `--var key=value` (repeatable)
- `--reply-to`, `--priority high|normal|low`, `--html`
- `--no-signature`, `--no-duplicate-check`, `--dry-run`
- `--config <path>`

### `stellamail inbox`
List inbox messages with color-coded table:
- `--account <name>` (required)
- `--limit <n>` (default 20)
- `--folder <name>` (default INBOX)
- `--unread` (only unread)
- `--config <path>`

Output format:
```
📬 Inbox — work (3 unread, 47 total)
┌─────┬───────┬────────────────────────────┬──────────────────────┬─────────────────────┐
│ #   │ FLAGS │ SUBJECT                    │ FROM                 │ DATE                │
├─────┼───────┼────────────────────────────┼──────────────────────┼─────────────────────┤
│ 142 │ 🔵    │ Radon Report - 45 Oak Ave  │ chuck@openclaw.ai    │ Apr 2, 11:30 PM     │
│ 141 │ 🔵 📎 │ Invoice #2847              │ billing@example.com  │ Apr 2, 9:15 PM      │
│ 140 │       │ Re: Inspection Thursday    │ sarah@gmail.com      │ Apr 2, 6:44 PM      │
└─────┴───────┴────────────────────────────┴──────────────────────┴─────────────────────┘
```

Flags: 🔵 = unread, 📎 = has attachment, ⭐ = flagged/starred, ↩️ = replied

### `stellamail read <id>`
Read a single email by sequence number:
- `--account <name>` (required)
- `--folder <name>` (default INBOX)
- `--raw` (show raw text, no formatting)
- `--config <path>`

Output format:
```
 From:    chuck@openclaw.ai
 To:      client@example.com
 CC:      leo@makeasmartchoice.us
 Date:    Apr 2, 2026 11:30 PM
 Subject: Radon Report - 45 Oak Ave
 📎       45-Oak-Ave-Radon.pdf (234KB)
 ────────────────────────────────────
 Hi Sarah,

 Please find attached your Radon Test Report...
```

### `stellamail search`
Search emails:
- `--account <name>` (required)
- `--query <text>` (search subject + from + body)
- `--from <email>` (filter by sender)
- `--subject <text>` (filter by subject)
- `--since <date>` (messages after date)
- `--before <date>` (messages before date)
- `--has-attachment` (only messages with attachments)
- `--folder <name>` (default INBOX)
- `--limit <n>` (default 20)
- `--config <path>`

Output: Same table format as inbox.

### `stellamail folders`
List mailbox folders:
- `--account <name>` (required)
- `--config <path>`

Output:
```
📁 Folders — work
├── INBOX (47)
├── Drafts (2)
├── Sent (156)
├── Spam (3)
└── Trash (12)
```

### `stellamail log`
View send log:
- `--limit <n>` (default 20)
- `--account <name>` (filter by account)
- `--status sent|failed` (filter by status)
- `--config <path>`

Output: Color-coded table with timestamp, account, to, subject, status.

### `stellamail test`
Test SMTP and IMAP connections:
- `--account <name>` (required, or "all" to test all)
- `--config <path>`

Output:
```
🔌 Testing account: work
   SMTP (smtp.example.com:465)... ✅ Connected
   IMAP (imap.example.com:993)... ✅ Connected (47 messages)
```

### `stellamail accounts`
List configured accounts:
- `--config <path>`

Output:
```
📧 Configured Accounts
┌──────────┬──────────────────────────┬───────────────────┬──────────┐
│ Account  │ From                     │ SMTP Host         │ IMAP     │
├──────────┼──────────────────────────┼───────────────────┼──────────┤
│ work     │ you@example.com          │ smtp.example.com  │ ✅       │
│ support  │ support@example.com      │ smtp.example.com  │ ✅       │
└──────────┴──────────────────────────┴───────────────────┴──────────┘
```

### `stellamail templates`
List available templates:
- `--config <path>`
- `--show <name>` (show template details)

### `stellamail help`
Show help for all commands or a specific command:
- `stellamail help` — overview
- `stellamail help send` — send-specific help

## Config Changes

Add IMAP settings to the config format. Each account needs optional IMAP config:

```json
{
  "accounts": {
    "work": {
      "from": "\"Your Name\" <you@example.com>",
      "smtp": {
        "host": "smtp.example.com",
        "port": 465,
        "secure": true,
        "user": "you@example.com",
        "pass": "your-password-here"
      },
      "imap": {
        "host": "imap.example.com",
        "port": 993,
        "secure": true,
        "user": "you@example.com",
        "pass": "your-password-here"
      },
      "requireCc": true,
      "signature": { ... }
    }
  }
}
```

## Package.json

```json
{
  "name": "stellamail",
  "version": "1.0.0",
  "description": "Safe email CLI for AI agents and humans",
  "bin": {
    "stellamail": "./bin/stellamail.js"
  },
  "dependencies": {
    "nodemailer": "^6.9.0",
    "imapflow": "^1.0.0",
    "mailparser": "^3.6.0",
    "chalk": "^4.1.2",
    "cli-table3": "^0.6.0"
  }
}
```

**IMPORTANT:** Use chalk v4 (CommonJS), NOT chalk v5 (ESM only). Same for any deps — use CommonJS versions.

## Terminal Formatting Rules
- Use chalk for colors: green for success, red for errors, yellow for warnings, cyan for info
- Use cli-table3 for tables with borders
- Truncate long subjects/senders to fit terminal width
- Show emoji flags for message status
- Format dates as "Apr 2, 11:30 PM" (short, human-friendly)
- Use box-drawing characters for folder trees

## Safety Rules (MUST preserve from existing)
1. Duplicate blocking with configurable cooldown
2. Attachment validation (file exists, PDF header check, size limits)
3. CC enforcement per account
4. Full send logging
5. One send attempt only — no retries
6. Lock file written BEFORE send attempt
7. Lock file removed on connection failure (not send failure)

## Testing
After building, test these:
1. `stellamail help` — shows all commands
2. `stellamail send --dry-run` — dry run works
3. `stellamail accounts` — lists accounts from config
4. `stellamail templates` — lists templates
5. `stellamail log` — shows (empty) log
6. `npm link` and verify `stellamail` command works globally

## What NOT to do
- Don't use ESM (import/export) — stick with CommonJS (require)
- Don't add unnecessary dependencies
- Don't break the existing send functionality
- Don't hardcode any credentials or company-specific info
- Don't add a database — flat JSON files only
- Don't over-engineer — keep it simple and working

When completely finished, run this command to notify:
openclaw system event --text "Done: Built stellamail CLI with send, inbox, read, search, folders, log, test, accounts, templates commands. Ready for testing." --mode now
