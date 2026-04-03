# Stellamail CLI — Polish Round

## Context
Core CLI is complete with 15 commands. This round is about polish, UX improvements, and making it look professional.

DO NOT break any existing functionality. Only improve.

## 1. Color Code ALL Commands

Apply the same color treatment from inbox to every command that outputs to terminal:

### `read` command
- **From/To/CC/Date labels:** cyan bold
- **Subject:** white bold
- **Email addresses:** green
- **Date:** yellow
- **Attachment info:** magenta
- **Separator line:** gray
- **Body text:** default white
- **Quoted text (lines starting with >):** gray/dim

### `search` command
- Same color scheme as inbox table

### `folders` command
- **Folder names:** cyan
- **Message counts:** yellow
- **Tree characters (├── └──):** gray
- **Special folders (INBOX):** cyan bold
- **Spam/Trash:** red

### `log` command
- **Sent status:** green bold ✅
- **Failed status:** red bold ❌
- **Timestamps:** gray
- **Email addresses:** green
- **Subjects:** white

### `test` command
- **Connected:** green bold
- **Failed:** red bold
- **Host info:** cyan
- **Message counts:** yellow

### `accounts` command
- **Account names:** cyan bold
- **Email addresses:** green
- **IMAP status ✅/❌:** green/red

### `templates` command
- **Template names:** cyan bold
- **Variables ({{var}}):** yellow
- **CC defaults:** green

### `send` (dry-run output)
- **Labels (From/To/CC/Subject):** cyan
- **Values:** white
- **Format indicator:** yellow
- **Body preview:** gray

### `reply` / `forward` (dry-run output)
- Same as send dry-run

### `flag` / `move` / `delete` result messages
- **Success:** green
- **Info:** cyan

## 2. Better `read` Output

When reading an email, make it look like a proper email viewer:

```
┌─────────────────────────────────────────────────────────────┐
│  From:    chuck@openclaw.ai                                 │
│  To:      client@example.com                                │
│  CC:      leo@makeasmartchoice.us                           │
│  Date:    Apr 2, 2026 11:30 PM                              │
│  Subject: Radon Report - 45 Oak Ave                         │
│  📎 Attachments: 45-Oak-Ave-Radon.pdf (234KB)              │
├─────────────────────────────────────────────────────────────┤
│                                                             │
│  Hi Sarah,                                                  │
│                                                             │
│  Please find attached your Radon Test Report...             │
│                                                             │
└─────────────────────────────────────────────────────────────┘
```

Use cli-table3 with a single-column table for the header block, then print body below.

## 3. Better `help` Output

Color the help text:
- **Command names:** cyan bold
- **Descriptions:** white
- **Section headers (COMMANDS, GLOBAL OPTIONS, EXAMPLES):** yellow bold
- **Example commands:** green
- **Required flags:** red
- **Optional flags:** gray

## 4. Version Command

Add `stellamail --version` or `stellamail version`:
- Read version from package.json
- Output: `stellamail v1.0.0`

## 5. Better Error Messages

All error messages should be consistently formatted:
- Red ❌ prefix for errors
- Yellow ⚠️ prefix for warnings
- Cyan ℹ️ prefix for info
- Suggest the correct command when possible:
  ```
  ❌ Unknown command "inbx". Did you mean "inbox"?
  ```

## 6. Startup Banner for `help`

When running `stellamail help` (no args), show a small branded banner:

```
  ┌─────────────────────────────────────────┐
  │         ✉️  Stellamail v1.0.0           │
  │   Safe email CLI for AI agents & humans │
  └─────────────────────────────────────────┘
```

Use cli-table3 for the box. Keep it small — 3 lines max.

## Rules
- CommonJS only
- No new dependencies
- Don't break existing functionality
- All color should be from chalk (already installed)
- When --output json is used, NO colors (already handled, just preserve this)

When completely finished, run this command to notify:
openclaw system event --text "Done: Stellamail polish round — color coded all commands, better read view, colored help, version command, error suggestions, startup banner." --mode now
