# Stellamail CLI — Round 3: Init Wizard + Security

## Context
Round 1: Core CLI (send, inbox, read, search, folders, log, test, accounts, templates)
Round 2: reply, forward, move, delete, flag + --output json
Round 3: Interactive setup wizard + config security

DO NOT break anything from rounds 1 or 2.

## New Command: `stellamail init`

Interactive wizard to create a config file. Prompts user through setup.

### Flow

```
$ stellamail init

  ✨ Welcome to Stellamail — Safe email for humans and AI agents

  Where to save config? (~/.stellamail.config.json) >
  
  📧 Let's set up your first account.
  
  Account name (e.g., work, personal) > work
  Display name (e.g., "John Smith") > John Smith
  Email address > john@example.com
  
  📤 SMTP (sending)
  SMTP host > smtp.example.com
  SMTP port (465) > 
  Use SSL/TLS? (Y/n) >
  SMTP username (john@example.com) >
  SMTP password > ****
  
  📥 IMAP (reading) — optional
  Set up IMAP? (Y/n) >
  IMAP host > imap.example.com
  IMAP port (993) >
  Use SSL/TLS? (Y/n) >
  IMAP username (john@example.com) >
  IMAP password (same as SMTP) >
  
  🔒 Safety
  Require CC on sends? (y/N) > y
  Default CC email > boss@example.com
  
  ✍️ Signature — optional
  Add a signature? (Y/n) >
  Your name > John Smith
  Your title > Inspector
  Company > Acme Co
  Phone > (555) 123-4567
  
  Add another account? (y/N) >
  
  ✅ Config saved to ~/.stellamail.config.json (permissions: 600)
  
  Testing connection...
  📤 SMTP (smtp.example.com:465)... ✅
  📥 IMAP (imap.example.com:993)... ✅
  
  You're all set! Try:
    stellamail inbox --account work
    stellamail send --account work --to friend@example.com --subject "Hello" --body "Hi!"
```

### Implementation

Create `src/commands/init.js`:
- Use Node's built-in `readline` module for prompts (no new deps)
- Smart defaults: IMAP user = SMTP user, IMAP pass = SMTP pass, port auto-detect
- Password input: use `readline` with muted output (show ****)
- After saving, auto-run connection test
- Generate signature from collected info

### File

`src/commands/init.js`

## Config Security Features

### 1. Permission Check on Load

In `src/config.js`, after loading the config file, check file permissions:

```javascript
const stat = fs.statSync(configPath);
const mode = (stat.mode & 0o777).toString(8);
if (mode !== '600' && mode !== '400') {
  console.error(chalk.yellow('⚠️  Warning: Config file has loose permissions (' + mode + ')'));
  console.error(chalk.yellow('   Run: chmod 600 ' + configPath));
  console.error(chalk.yellow('   Your passwords may be readable by other users.'));
}
```

Only warn, don't block — some systems (Windows) don't support Unix permissions.

### 2. Environment Variable Override

Support env vars for passwords (useful for CI/CD, Docker, VPS):
- Pattern: `STELLAMAIL_<ACCOUNT>_PASS`
- Example: `STELLAMAIL_WORK_PASS=secret123 stellamail inbox --account work`

In config resolution, check env var before using config file password:
```javascript
const envPass = process.env[`STELLAMAIL_${accountName.toUpperCase()}_PASS`];
if (envPass) account.smtp.pass = envPass;
```

### 3. Auto-chmod on Init

When `stellamail init` creates the config file:
```javascript
fs.writeFileSync(configPath, JSON.stringify(config, null, 2));
fs.chmodSync(configPath, 0o600);
```

## Files to Create/Update

- **Create:** `src/commands/init.js`
- **Update:** `src/cli.js` — add init command routing
- **Update:** `src/config.js` — add permission check + env var override
- **Update:** `bin/stellamail.js` — add init to help text

## Testing

1. `stellamail init` — runs wizard, creates config, sets permissions
2. `stellamail inbox --account work` — works with newly created config
3. `chmod 644 ~/.stellamail.config.json` then run any command — shows permission warning
4. `STELLAMAIL_WORK_PASS=test stellamail test --account work` — uses env var password

## Rules
- CommonJS only
- No new dependencies (use built-in readline)
- Don't break existing functionality
- Password masking in terminal

When completely finished, run this command to notify:
openclaw system event --text "Done: Stellamail round 3 — added init wizard, config permission checks, and env var password override." --mode now
