#!/usr/bin/env node
/**
 * Stellamail — Safe email sender for AI agents
 * Designed for OpenClaw agents who need to send emails without disaster.
 *
 * Features:
 *   - Duplicate blocking (configurable window, default 24h)
 *   - Attachment validation (PDF header check, file exists, size limits)
 *   - Required CC enforcement (configurable per account)
 *   - Per-account signatures (text + HTML)
 *   - Email templates with variable substitution
 *   - Dry-run mode
 *   - Full send logging (JSON)
 *   - HTML email support
 *   - Multiple attachments
 *   - BCC, Reply-To, Priority headers
 *
 * Usage:
 *   node send-email.js --account <name> --to <email> --subject <text> --body <text> [options]
 *
 * Config: stellamail.config.json (same directory or --config path)
 */

const nodemailer = require('nodemailer');
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

// ── Find config ──────────────────────────────────────────────────────────────
function findConfig(configPath) {
  const searchPaths = configPath
    ? [configPath]
    : [
        path.join(process.cwd(), 'stellamail.config.json'),
        path.join(__dirname, 'stellamail.config.json'),
        path.join(__dirname, '..', 'stellamail.config.json'),
        path.join(require('os').homedir(), '.stellamail.config.json')
      ];

  for (const p of searchPaths) {
    if (fs.existsSync(p)) {
      try {
        return { config: JSON.parse(fs.readFileSync(p, 'utf8')), path: p };
      } catch (e) {
        console.error(`❌ Config file found but invalid JSON: ${p}`);
        process.exit(1);
      }
    }
  }
  console.error('❌ No stellamail.config.json found.');
  console.error('   Searched: ' + searchPaths.join(', '));
  console.error('   Create one from config-example.json to get started.');
  process.exit(1);
}

// ── Arg parsing ──────────────────────────────────────────────────────────────
function parseArgs() {
  const args = process.argv.slice(2);
  const opts = { attachments: [] };

  for (let i = 0; i < args.length; i++) {
    if (!args[i].startsWith('--')) continue;
    const key = args[i].slice(2);

    // Flags (no value)
    if (['dry-run', 'no-signature', 'html', 'no-duplicate-check', 'help'].includes(key)) {
      opts[key] = true;
      continue;
    }

    const val = args[i + 1];
    i++;

    // Multiple attachments
    if (key === 'attachment') {
      opts.attachments.push(val);
      continue;
    }

    // Template variables: --var key=value
    if (key === 'var') {
      if (!opts.vars) opts.vars = {};
      const eq = val.indexOf('=');
      if (eq > 0) {
        opts.vars[val.slice(0, eq)] = val.slice(eq + 1);
      }
      continue;
    }

    opts[key] = val;
  }

  return opts;
}

// ── Template engine ──────────────────────────────────────────────────────────
function applyTemplate(text, vars) {
  if (!text || !vars) return text;
  return text.replace(/\{\{(\w+)\}\}/g, (match, key) => {
    return vars[key] !== undefined ? vars[key] : match;
  });
}

function loadTemplate(templateName, config) {
  if (!config.templates || !config.templates[templateName]) {
    console.error(`❌ Template "${templateName}" not found in config.`);
    console.error('   Available: ' + (config.templates ? Object.keys(config.templates).join(', ') : 'none'));
    process.exit(1);
  }
  return config.templates[templateName];
}

// ── Signature ────────────────────────────────────────────────────────────────
function getSignature(account, config, isHtml) {
  // Check account-level signature first, then global
  const sig = account.signature || config.signature;
  if (!sig) return '';

  let sigText = isHtml ? (sig.html || sig.text || '') : (sig.text || '');

  // Apply signature variables
  if (sig.vars) {
    sigText = applyTemplate(sigText, sig.vars);
  }

  return sigText ? '\n\n' + sigText : '';
}

// ── Attachment validation ────────────────────────────────────────────────────
function validateAttachments(attachmentPaths, config) {
  const maxSizeMB = config.attachments?.maxSizeMB || 25;
  const validatePdf = config.attachments?.validatePdf !== false;
  const results = [];

  for (const filePath of attachmentPaths) {
    if (!fs.existsSync(filePath)) {
      console.error(`❌ ABORTED: Attachment not found: ${filePath}`);
      process.exit(1);
    }

    const stat = fs.statSync(filePath);
    const sizeMB = stat.size / (1024 * 1024);

    if (sizeMB > maxSizeMB) {
      console.error(`❌ ABORTED: Attachment too large (${sizeMB.toFixed(1)}MB > ${maxSizeMB}MB limit): ${filePath}`);
      process.exit(1);
    }

    // PDF validation
    if (validatePdf && filePath.toLowerCase().endsWith('.pdf')) {
      const header = Buffer.alloc(4);
      const fd = fs.openSync(filePath, 'r');
      fs.readSync(fd, header, 0, 4, 0);
      fs.closeSync(fd);
      if (header.toString() !== '%PDF') {
        console.error(`❌ ABORTED: File has .pdf extension but is not a valid PDF: ${filePath}`);
        process.exit(1);
      }
    }

    const sizeKB = Math.round(stat.size / 1024);
    console.log(`📎 Attachment verified: ${path.basename(filePath)} (${sizeKB}KB)`);
    results.push({
      filename: path.basename(filePath),
      path: filePath,
      contentType: getContentType(filePath)
    });
  }

  return results;
}

function getContentType(filePath) {
  const ext = path.extname(filePath).toLowerCase();
  const types = {
    '.pdf': 'application/pdf',
    '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg',
    '.png': 'image/png', '.gif': 'image/gif',
    '.doc': 'application/msword',
    '.docx': 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
    '.xls': 'application/vnd.ms-excel',
    '.xlsx': 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    '.csv': 'text/csv',
    '.txt': 'text/plain',
    '.zip': 'application/zip'
  };
  return types[ext] || 'application/octet-stream';
}

// ── Duplicate check ──────────────────────────────────────────────────────────
function checkDuplicate(opts, config) {
  const lockDir = config.duplicateCheck?.lockDir
    || path.join(require('os').homedir(), '.stellamail-locks');
  const cooldownSec = config.duplicateCheck?.cooldownSeconds || 86400;

  if (!fs.existsSync(lockDir)) fs.mkdirSync(lockDir, { recursive: true });

  const fingerprint = crypto.createHash('sha256').update(
    [opts.account, opts.to, opts.cc || '', opts.subject, opts.body,
     opts.attachments.map(a => path.basename(a)).sort().join(',')
    ].join('|')
  ).digest('hex');

  const lockFile = path.join(lockDir, fingerprint + '.lock');

  if (fs.existsSync(lockFile)) {
    const lastTs = parseInt(fs.readFileSync(lockFile, 'utf8'), 10);
    const age = Math.floor(Date.now() / 1000) - lastTs;
    if (age < cooldownSec) {
      const hrs = Math.floor(age / 3600);
      const mins = Math.floor((age % 3600) / 60);
      console.error(`🔒 BLOCKED_DUPLICATE: This exact email was sent ${hrs}h ${mins}m ago.`);
      console.error(`   To: ${opts.to} | Subject: ${opts.subject}`);
      console.error(`   Cooldown: ${cooldownSec / 3600}h | Lock: ${lockFile}`);
      process.exit(3);
    }
  }

  return { lockFile, lockDir };
}

// ── Logging ──────────────────────────────────────────────────────────────────
function logSend(entry, config) {
  const logFile = config.logging?.file
    || path.join(require('os').homedir(), '.stellamail-log.json');
  const maxEntries = config.logging?.maxEntries || 500;

  let log = [];
  if (fs.existsSync(logFile)) {
    try { log = JSON.parse(fs.readFileSync(logFile, 'utf8')); } catch (e) {}
  }
  log.push(entry);
  if (log.length > maxEntries) log = log.slice(-maxEntries);

  const logDir = path.dirname(logFile);
  if (!fs.existsSync(logDir)) fs.mkdirSync(logDir, { recursive: true });
  fs.writeFileSync(logFile, JSON.stringify(log, null, 2));
}

// ── Help ─────────────────────────────────────────────────────────────────────
function showHelp() {
  console.log(`
Stellamail — Safe email sender for AI agents

USAGE:
  node send-email.js --account <name> --to <email> --subject <text> --body <text> [options]

REQUIRED:
  --account <name>       Account name from config (e.g., "work", "support")
  --to <email>           Recipient email address
  --subject <text>       Email subject line
  --body <text>          Email body (plain text; use --html for HTML mode)

OPTIONAL:
  --cc <email>           CC recipient (required if account enforces it)
  --bcc <email>          BCC recipient
  --reply-to <email>     Reply-To address
  --attachment <path>    Attach a file (repeat for multiple: --attachment f1.pdf --attachment f2.pdf)
  --template <name>      Use a named template from config
  --var key=value        Template variable (repeat for multiple)
  --priority <level>     Email priority: high, normal, low
  --html                 Treat body as HTML
  --no-signature         Skip auto-appending signature
  --no-duplicate-check   Skip duplicate blocking
  --dry-run              Show what would be sent without actually sending
  --config <path>        Path to stellamail.config.json
  --help                 Show this help message
  --body-file <path>     Read body from a file instead of --body
`);
  process.exit(0);
}

// ── Main ─────────────────────────────────────────────────────────────────────
async function main() {
  const opts = parseArgs();
  if (opts.help) showHelp();

  const { config, path: configPath } = findConfig(opts.config);

  // Handle body-file
  if (opts['body-file']) {
    if (!fs.existsSync(opts['body-file'])) {
      console.error(`❌ Body file not found: ${opts['body-file']}`);
      process.exit(1);
    }
    opts.body = fs.readFileSync(opts['body-file'], 'utf8');
  }

  // Load template if specified
  if (opts.template) {
    const tmpl = loadTemplate(opts.template, config);
    if (tmpl.subject && !opts.subject) opts.subject = tmpl.subject;
    if (tmpl.body && !opts.body) opts.body = tmpl.body;
    if (tmpl.html) opts.html = true;
    if (tmpl.cc && !opts.cc) opts.cc = tmpl.cc;
  }

  // Apply template variables
  if (opts.vars) {
    if (opts.subject) opts.subject = applyTemplate(opts.subject, opts.vars);
    if (opts.body) opts.body = applyTemplate(opts.body, opts.vars);
  }

  // Validate required args
  const missing = ['account', 'to', 'subject', 'body'].filter(k => !opts[k]);
  if (missing.length) {
    console.error('❌ Missing required args: --' + missing.join(', --'));
    console.error('   Run with --help for usage info.');
    process.exit(1);
  }

  // Validate account
  const acctConfig = config.accounts?.[opts.account];
  if (!acctConfig) {
    console.error(`❌ Unknown account "${opts.account}".`);
    console.error('   Available: ' + (config.accounts ? Object.keys(config.accounts).join(', ') : 'none'));
    process.exit(1);
  }

  // CC enforcement
  if (acctConfig.requireCc && !opts.cc) {
    console.error(`❌ ABORTED: Account "${opts.account}" requires --cc. Always CC the appropriate person.`);
    process.exit(1);
  }

  // Validate attachments
  const attachments = opts.attachments.length
    ? validateAttachments(opts.attachments, config)
    : [];

  // Duplicate check
  let lockFile = null;
  if (!opts['no-duplicate-check']) {
    const dup = checkDuplicate(opts, config);
    lockFile = dup.lockFile;
  }

  // Build signature
  const isHtml = !!opts.html;
  const signature = opts['no-signature'] ? '' : getSignature(acctConfig, config, isHtml);
  const fullBody = opts.body + signature;

  // Build mail options
  const smtpConfig = {
    host: acctConfig.smtp?.host || config.smtp?.host,
    port: acctConfig.smtp?.port || config.smtp?.port || 465,
    secure: acctConfig.smtp?.secure ?? config.smtp?.secure ?? true,
    auth: {
      user: acctConfig.smtp?.user || acctConfig.auth?.user,
      pass: acctConfig.smtp?.pass || acctConfig.auth?.pass
    },
    tls: { rejectUnauthorized: config.smtp?.rejectUnauthorized ?? false }
  };

  const mailOptions = {
    from: acctConfig.from,
    to: opts.to,
    subject: opts.subject,
    attachments
  };

  if (opts.cc) mailOptions.cc = opts.cc;
  if (opts.bcc) mailOptions.bcc = opts.bcc;
  if (opts['reply-to']) mailOptions.replyTo = opts['reply-to'];

  if (isHtml) {
    mailOptions.html = fullBody;
  } else {
    mailOptions.text = fullBody;
  }

  // Priority headers
  if (opts.priority) {
    const priorities = {
      high: { 'X-Priority': '1', 'X-MSMail-Priority': 'High', importance: 'high' },
      normal: { 'X-Priority': '3', 'X-MSMail-Priority': 'Normal', importance: 'normal' },
      low: { 'X-Priority': '5', 'X-MSMail-Priority': 'Low', importance: 'low' }
    };
    const p = priorities[opts.priority];
    if (p) {
      mailOptions.headers = p;
      mailOptions.priority = opts.priority;
    }
  }

  // ── Dry run ────────────────────────────────────────────────────────────
  if (opts['dry-run']) {
    console.log('🧪 DRY RUN — Email would be sent:');
    console.log(`   From:       ${mailOptions.from}`);
    console.log(`   To:         ${mailOptions.to}`);
    if (mailOptions.cc) console.log(`   CC:         ${mailOptions.cc}`);
    if (mailOptions.bcc) console.log(`   BCC:        ${mailOptions.bcc}`);
    if (mailOptions.replyTo) console.log(`   Reply-To:   ${mailOptions.replyTo}`);
    console.log(`   Subject:    ${mailOptions.subject}`);
    console.log(`   Format:     ${isHtml ? 'HTML' : 'Plain text'}`);
    if (opts.priority) console.log(`   Priority:   ${opts.priority}`);
    console.log(`   Attachments:${attachments.length ? ' ' + attachments.map(a => a.filename).join(', ') : ' none'}`);
    console.log(`   Body preview:`);
    console.log('   ' + fullBody.slice(0, 200).replace(/\n/g, '\n   ') + (fullBody.length > 200 ? '...' : ''));
    process.exit(0);
  }

  // ── Send ───────────────────────────────────────────────────────────────
  // Write lock BEFORE sending
  if (lockFile) {
    fs.writeFileSync(lockFile, String(Math.floor(Date.now() / 1000)));
  }

  const transporter = nodemailer.createTransport(smtpConfig);

  try {
    await transporter.verify();
    console.log('✅ SMTP connection verified');
  } catch (e) {
    console.error('❌ SMTP connection failed: ' + e.message);
    // Remove lock on connection failure
    if (lockFile && fs.existsSync(lockFile)) fs.unlinkSync(lockFile);
    process.exit(1);
  }

  try {
    const info = await transporter.sendMail(mailOptions);

    logSend({
      timestamp: new Date().toISOString(),
      account: opts.account,
      to: opts.to,
      cc: opts.cc || null,
      bcc: opts.bcc || null,
      subject: opts.subject,
      attachments: attachments.map(a => a.filename),
      messageId: info.messageId,
      status: 'sent'
    }, config);

    console.log('✅ Email sent successfully!');
    console.log(`   To:          ${opts.to}`);
    if (opts.cc) console.log(`   CC:          ${opts.cc}`);
    if (opts.bcc) console.log(`   BCC:         ${opts.bcc}`);
    console.log(`   Subject:     ${opts.subject}`);
    console.log(`   Attachments: ${attachments.length ? attachments.map(a => a.filename).join(', ') : 'none'}`);
    console.log(`   Message ID:  ${info.messageId}`);
  } catch (e) {
    logSend({
      timestamp: new Date().toISOString(),
      account: opts.account,
      to: opts.to,
      subject: opts.subject,
      status: 'failed',
      error: e.message
    }, config);

    console.error('❌ Send FAILED: ' + e.message);
    process.exit(1);
  }
}

main();
