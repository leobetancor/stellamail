# Stellamail CLI — Round 2 Additions

## Context
Round 1 is complete with: send, inbox, read, search, folders, log, test, accounts, templates.
Now add these features. DO NOT break anything from round 1.

## New Commands

### `stellamail reply <id>`
Reply to an email:
- `--account <name>` (required)
- `--body <text>` (required)
- `--body-file <path>` (alternative to --body)
- `--folder <name>` (default INBOX)
- `--all` (reply-all, includes all original recipients)
- `--cc <email>` (additional CC)
- `--attachment <path>` (repeatable)
- `--html` (HTML body)
- `--no-signature` (skip signature)
- `--no-duplicate-check` (skip duplicate blocking)
- `--dry-run` (preview without sending)
- `--config <path>`

Behavior:
1. Fetch the original message by sequence ID via IMAP
2. Set subject to "Re: <original subject>" (don't double-prefix if already starts with "Re:")
3. Set To to the original From address
4. If `--all`, also CC all original To/CC recipients (excluding self)
5. Set In-Reply-To and References headers from original Message-ID
6. Prepend quoted original text with "> " prefix (plain text) or blockquote (HTML)
7. Apply signature, duplicate check, then send via SMTP
8. All safety rails apply (duplicate blocking, CC enforcement, logging)

### `stellamail forward <id>`
Forward an email:
- `--account <name>` (required)
- `--to <email>` (required — who to forward to)
- `--body <text>` (optional cover message)
- `--body-file <path>` (alternative)
- `--folder <name>` (default INBOX)
- `--cc <email>` (optional)
- `--attachment <path>` (additional attachments, repeatable)
- `--no-signature`
- `--no-duplicate-check`
- `--dry-run`
- `--config <path>`

Behavior:
1. Fetch original message via IMAP
2. Set subject to "Fwd: <original subject>" (don't double-prefix)
3. Include original message below a "---------- Forwarded message ----------" separator
4. Include original attachments + any additional ones
5. Apply signature, duplicate check, send via SMTP

### `stellamail move <id>`
Move a message to another folder:
- `--account <name>` (required)
- `--to <folder>` (required — destination folder)
- `--folder <name>` (source folder, default INBOX)
- `--config <path>`

### `stellamail delete <id>`
Delete a message (move to Trash):
- `--account <name>` (required)
- `--folder <name>` (default INBOX)
- `--permanent` (actually delete, don't just move to Trash)
- `--config <path>`

### `stellamail flag <id>`
Toggle flags on a message:
- `--account <name>` (required)
- `--folder <name>` (default INBOX)
- `--add <flag>` (add flag: seen, flagged, answered, draft)
- `--remove <flag>` (remove flag)
- `--config <path>`

Example: `stellamail flag 142 --account work --add flagged`
Example: `stellamail flag 142 --account work --remove seen` (mark as unread)

## Global Addition: --output json

Add `--output json` support to ALL commands that produce output:
- `inbox` → JSON array of message objects
- `read` → JSON object with headers + body + attachments
- `search` → JSON array of message objects
- `folders` → JSON array of folder objects
- `log` → JSON array of log entries
- `accounts` → JSON array of account objects
- `templates` → JSON array of template objects
- `test` → JSON object with connection results
- `send` → JSON object with send result (messageId, status)
- `reply` → JSON object with send result
- `forward` → JSON object with send result
- `move` → JSON object with result
- `delete` → JSON object with result
- `flag` → JSON object with result

When `--output json` is set, suppress ALL decorative output (emoji, chalk colors, table borders). Output clean JSON only.

## New Files to Create

- `src/commands/reply.js`
- `src/commands/forward.js`
- `src/commands/move.js`
- `src/commands/delete.js`
- `src/commands/flag.js`

## Files to Update

- `src/cli.js` — add new commands to router, add --output parsing
- `bin/stellamail.js` — update help text
- ALL existing command files — add --output json support

## Testing

After building, verify:
1. `stellamail help` — shows all commands including new ones
2. `stellamail help reply` — reply-specific help
3. `stellamail help forward` — forward-specific help
4. `stellamail accounts --output json --config config-example.json` — outputs clean JSON
5. `stellamail templates --output json --config config-example.json` — outputs clean JSON

## Rules
- CommonJS only (require, not import)
- Keep chalk v4
- Don't break ANY existing functionality
- All safety rails apply to reply/forward (duplicate blocking, attachment validation, logging)

When completely finished, run this command to notify:
openclaw system event --text "Done: Stellamail round 2 — added reply, forward, move, delete, flag commands and --output json to all commands." --mode now
