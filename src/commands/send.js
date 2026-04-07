'use strict';

const fs = require('fs');
const path = require('path');
const { getAccount } = require('../config');
const { applyTemplate, loadTemplate } = require('../template');
const { getSignature } = require('../signature');
const { validateAttachments, findRecentAttachments, checkDuplicate } = require('../safety');
const { logSend } = require('../logger');
const { createTransport } = require('../smtp');
const { chalk, normalizeBodyText, textToHtml, indentBlock } = require('../format');

async function run(opts, config) {
  const isJson = opts.output === 'json';

  if (opts.draft) {
    const { loadDraft } = require('../draft');
    let draft;
    try {
      draft = loadDraft(opts.draft, config);
    } catch (e) {
      console.error(chalk.red('❌ ' + e.message));
      process.exit(1);
    }
    opts.account = opts.account || draft.account;
    opts.to = opts.to || draft.to;
    opts.cc = opts.cc || draft.cc;
    opts.bcc = opts.bcc || draft.bcc;
    opts.subject = opts.subject || draft.subject;
    opts.body = opts.body || draft.body;
    if (!opts.attachments || !opts.attachments.length) opts.attachments = (draft.attachments || []).slice();
  }

  // Handle body-file
  if (opts['body-file']) {
    if (!fs.existsSync(opts['body-file'])) {
      console.error(chalk.red(`❌ Body file not found: ${opts['body-file']}`));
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
    console.error(chalk.red('❌ Missing required args: --' + missing.join(', --')));
    console.error(chalk.gray('   Run with "stellamail help send" for usage info.'));
    process.exit(1);
  }

  const acctConfig = getAccount(config, opts.account);

  // CC enforcement
  if (acctConfig.requireCc && !opts.cc) {
    console.error(chalk.red(`❌ ABORTED: Account "${opts.account}" requires --cc. Always CC the appropriate person.`));
    process.exit(1);
  }

  // Validate attachments
  if (!opts.attachments) opts.attachments = [];

  if (opts.recent) {
    const recentMatches = findRecentAttachments(opts, config);
    if (!recentMatches.length) {
      console.error(chalk.red('❌ No recent files matched.'));
      process.exit(1);
    }
    opts.attachments.push(recentMatches[0].path);
    if (!isJson) {
      console.log(chalk.cyan(`🕘 Using recent attachment: ${path.basename(recentMatches[0].path)}`));
    }
  }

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
  const normalizedBody = normalizeBodyText(opts.body);
  const signature = opts['no-signature'] ? '' : getSignature(acctConfig, config, isHtml);
  const fullBody = normalizedBody + signature;

  // Build mail options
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
    mailOptions.html = `<div style="font-family:Arial,sans-serif;font-size:14px;color:#333;">${textToHtml(fullBody)}</div>`;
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

  // Dry run
  if (opts['dry-run']) {
    if (isJson) {
      console.log(JSON.stringify({
        dryRun: true,
        from: mailOptions.from,
        to: mailOptions.to,
        cc: mailOptions.cc || null,
        bcc: mailOptions.bcc || null,
        replyTo: mailOptions.replyTo || null,
        subject: mailOptions.subject,
        format: isHtml ? 'html' : 'text',
        priority: opts.priority || null,
        attachments: attachments.map(a => a.filename),
        bodyPreview: fullBody,
        attachmentDetails: attachments.map(a => ({ filename: a.filename, path: a.path || null }))
      }, null, 2));
    } else {
      console.log('🧪 DRY RUN — Email would be sent:');
      console.log(`   ${chalk.cyan('From:')}       ${mailOptions.from}`);
      console.log(`   ${chalk.cyan('To:')}         ${mailOptions.to}`);
      if (mailOptions.cc) console.log(`   ${chalk.cyan('CC:')}         ${mailOptions.cc}`);
      if (mailOptions.bcc) console.log(`   ${chalk.cyan('BCC:')}        ${mailOptions.bcc}`);
      if (mailOptions.replyTo) console.log(`   ${chalk.cyan('Reply-To:')}   ${mailOptions.replyTo}`);
      console.log(`   ${chalk.cyan('Subject:')}    ${mailOptions.subject}`);
      console.log(`   ${chalk.cyan('Format:')}     ${chalk.yellow(isHtml ? 'HTML' : 'Plain text + HTML fallback')}`);
      if (opts.priority) console.log(`   ${chalk.cyan('Priority:')}   ${opts.priority}`);
      console.log(`   ${chalk.cyan('Attachments:')}${attachments.length ? ' ' + attachments.map(a => a.filename).join(', ') : ' none'}`);
      if (attachments.length) {
        for (const att of attachments) {
          console.log(chalk.gray(`   • ${att.filename}${att.path ? ` ← ${att.path}` : ''}`));
        }
      }
      console.log(`   ${chalk.cyan('Body preview:')}`);
      console.log(chalk.gray(indentBlock(fullBody + (fullBody.length ? '' : '(empty)'), '   ')));
    }
    return;
  }

  // Write lock BEFORE sending
  if (lockFile) {
    fs.writeFileSync(lockFile, String(Math.floor(Date.now() / 1000)));
  }

  const transporter = createTransport(acctConfig, config);

  try {
    await transporter.verify();
    if (!isJson) console.log(chalk.green('✅ SMTP connection verified'));
  } catch (e) {
    console.error(chalk.red('❌ SMTP connection failed: ' + e.message));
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

    if (isJson) {
      console.log(JSON.stringify({
        status: 'sent',
        messageId: info.messageId,
        to: opts.to,
        cc: opts.cc || null,
        subject: opts.subject
      }, null, 2));
    } else {
      console.log(chalk.green('✅ Email sent successfully!'));
      console.log(`   ${chalk.cyan('To:')}          ${opts.to}`);
      if (opts.cc) console.log(`   ${chalk.cyan('CC:')}          ${opts.cc}`);
      if (opts.bcc) console.log(`   ${chalk.cyan('BCC:')}         ${opts.bcc}`);
      console.log(`   ${chalk.cyan('Subject:')}     ${opts.subject}`);
      console.log(`   ${chalk.cyan('Attachments:')} ${attachments.length ? attachments.map(a => a.filename).join(', ') : 'none'}`);
      console.log(`   ${chalk.cyan('Message ID:')}  ${info.messageId}`);
    }
  } catch (e) {
    logSend({
      timestamp: new Date().toISOString(),
      account: opts.account,
      to: opts.to,
      subject: opts.subject,
      status: 'failed',
      error: e.message
    }, config);

    console.error(chalk.red('❌ Send FAILED: ' + e.message));
    process.exit(1);
  }
}

const help = `
stellamail send — Send an email

USAGE:
  stellamail send --account <name> --to <email> --subject <text> --body <text> [options]

REQUIRED:
  --account <name>       Account name from config
  --to <email>           Recipient email address
  --subject <text>       Email subject line
  --body <text>          Email body

OPTIONAL:
  --cc <email>           CC recipient
  --bcc <email>          BCC recipient
  --reply-to <email>     Reply-To address
  --attachment <path>    Attach a file (repeatable)
  --draft <id>           Send a previously saved draft
  --recent               Attach the most recent matching file from common folders
  --recent-pattern <x>   Comma-separated filename/path match terms for --recent
  --recent-limit <n>     Number of recent files to inspect (default 5)
  --template <name>      Use a named template from config
  --var key=value        Template variable (repeatable)
  --priority <level>     high, normal, or low
  --html                 Treat body as HTML
  --body-file <path>     Read body from a file
  --no-signature         Skip auto-appending signature
  --no-duplicate-check   Skip duplicate blocking
  --dry-run              Show what would be sent without sending
  --output json          Output as JSON
  --config <path>        Path to config file
`;

module.exports = { run, help };
