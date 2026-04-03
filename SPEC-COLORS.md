# Stellamail — Inbox Color Overhaul

## Problem
The inbox looks flat and boring. The FROM column is green but everything else is basically white. There's no visual hierarchy. It needs to look like a PREMIUM terminal email client.

## Target Look
Think of how terminal apps like `lazygit`, `btop`, or `k9s` look — high contrast, clear visual hierarchy, every element has purpose.

## Inbox Color Scheme (MUST implement exactly)

### Header Line
```
  📬 Inbox — radon (3 unread, 25 total)
```
- "📬 Inbox" → cyan bold
- "radon" → white bold  
- "3 unread" → yellow bold (or green if 0 unread)
- "25 total" → gray

### Table Headers Row
- Background: use chalk.bgCyan.black or chalk.bgBlue.white for the header row
- Make headers STAND OUT from the data rows
- Headers: #, FLAGS, SUBJECT, FROM, DATE

### Unread Messages (no \\Seen flag)
- # column: white bold
- FLAGS: cyan "●" dot (not "NEW" text — too wide)
- SUBJECT: white bold
- FROM: cyan bold
- DATE: yellow

### Read Messages (has \\Seen flag)
- # column: gray
- FLAGS: (empty or dim)
- SUBJECT: gray
- FROM: gray  
- DATE: dark gray (chalk.gray or chalk.dim)

### Special Flags
- Replied: green "↵" (single char, not emoji)
- Starred/Flagged: yellow "★" (single char)
- Attachment: magenta "◆" (single char)
- Combine with space: "● ↵ ◆"

### Table Borders
- Use chalk.gray for borders — subtle, not distracting

### Key Visual Rule
**Unread = bright and bold. Read = dim and gray.** This is the #1 thing that makes an inbox scannable. Your eye should immediately jump to unread messages.

## Also Fix

### Column Widths
Current widths might be off. Adjust for 140-col terminal:
- #: 6
- FLAGS: 8  
- SUBJECT: 35
- FROM: 25
- DATE: 18

### FROM Column
Show the name when available, email only as fallback. Truncate with "…" not "...".

## Implementation

Edit ONLY these files:
- `src/format.js` — update `messageFlags()` to use single-char symbols, update `makeTable()` 
- `src/commands/inbox.js` — update color scheme for rows

DO NOT touch any other command files. DO NOT break --output json mode.

## Testing
Run: `node bin/stellamail.js inbox --account radon --config ~/.stellamail.config.json`
Verify the colors look good in a dark terminal.

When completely finished, run this command to notify:
openclaw system event --text "Done: Stellamail inbox color overhaul — bright unread, dim read, single-char flags, header background." --mode now
