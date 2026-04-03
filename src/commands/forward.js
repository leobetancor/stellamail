'use strict';

const fs = require('fs');
const { simpleParser } = require('mailparser');
const { getAccount } = require('../config');
const { withImap } = require('../imap');
const { getSignature } = require('../signature');
const { validateAttachments, checkDuplicate } = require('../safety');
const { logSend } = require('../logger');
const { createTransport } = require('../smtp');
const { chalk } = require('../format');

async function run(opts, config) {
  const id = opts._positional && opts._positional[0];
  if (!id) {
    console.error(chalk.red('❌ Usage: stellamail forward <id> --account <name> --to <email>'));
    process.exit(1);
  }
  if (!opts.account) {
    console.error(chalk.red('❌ --account is required for forward'));
    process.exit(1);
  }
  if (!opts.to) {
    console.error(chalk.red('❌ --to is required for forward'));
    process.exit(1);
  }

  // Handle body-file
  if (opts['body-file']) {
    if (!fs.existsSync(opts['body-file'])) {
      console.error(chalk.red(`❌ Body file not found: ${opts['body-file']}`));
      process.exit(1);
    }
    opts.body = fs.readFileSync(opts['body-file'], 'utf8');
  }

  const acctConfig = getAccount(config, opts.account);
  const folder = opts.folder || 'INBOX';
  const seq = parseInt(id, 10);
  const isJson = opts.output === 'json';

  // Fetch original message via IMAP
  const original = await withImap(acctConfig, config, async (client) => {
    const mailbox = await client.getMailboxLock(folder);
    try {
      const msg = await client.fetchOne(String(seq), {
        source: true,
        envelope: true
      });
      return simpleParser(msg.source);
    } finally {
      mailbox.release();
    }
  });

  // Build forward subject
  const origSubject = original.subject || '';
  const subject = /^fwd:/i.test(origSubject) ? origSubject : `Fwd: ${origSubject}`;
  opts.subject = subject;

  // Build forwarded body
  const isHtml = !!opts.html;
  const origFrom = original.from ? original.from.text : '';
  const origTo = original.to ? original.to.text : '';
  const origDate = original.date ? original.date.toISOString() : '';
  const origText = original.text || original.html || '';

  let fullBody;
  const separator = '---------- Forwarded message ----------';
  const fwdHeader = `From: ${origFrom}\nDate: ${origDate}\nSubject: ${origSubject}\nTo: ${origTo}`;

  if (isHtml) {
    const coverMsg = opts.body || '';
    fullBody = coverMsg + '<br><br>' + separator + '<br>' +
      fwdHeader.replace(/\n/g, '<br>') + '<br><br>' +
      (original.html || origText);
  } else {
    const coverMsg = opts.body || '';
    fullBody = coverMsg + '\n\n' + separator + '\n' +
      fwdHeader + '\n\n' + origText;
  }

  // Signature
  const signature = opts['no-signature'] ? '' : getSignature(acctConfig, config, isHtml);
  const bodyWithSig = fullBody + signature;

  // Gather attachments: original + additional
  const origAttachments = (original.attachments || []).map(att => ({
    filename: att.filename || 'attachment',
    content: att.content,
    contentType: att.contentType
  }));

  if (!opts.attachments) opts.attachments = [];
  const additionalAttachments = opts.attachments.length
    ? validateAttachments(opts.attachments, config)
    : [];
  const allAttachments = origAttachments.concat(additionalAttachments);

  // Duplicate check
  let lockFile = null;
  if (!opts['no-duplicate-check']) {
    const dup = checkDuplicate(opts, config);
    lockFile = dup.lockFile;
  }

  // Build mail options
  const mailOptions = {
    from: acctConfig.from,
    to: opts.to,
    subject,
    attachments: allAttachments
  };
  if (opts.cc) mailOptions.cc = opts.cc;
  if (isHtml) {
    mailOptions.html = bodyWithSig;
  } else {
    mailOptions.text = bodyWithSig;
  }

  // Dry run
  if (opts['dry-run']) {
    if (isJson) {
      console.log(JSON.stringify({
        dryRun: true,
        from: mailOptions.from,
        to: mailOptions.to,
        cc: mailOptions.cc || null,
        subject: mailOptions.subject,
        format: isHtml ? 'html' : 'text',
        attachments: allAttachments.map(a => a.filename),
        bodyPreview: bodyWithSig.slice(0, 200)
      }, null, 2));
    } else {
      console.log('🧪 DRY RUN — Forward would be sent:');
      console.log(`   ${chalk.cyan('From:')}        ${mailOptions.from}`);
      console.log(`   ${chalk.cyan('To:')}          ${mailOptions.to}`);
      if (opts.cc) console.log(`   ${chalk.cyan('CC:')}          ${opts.cc}`);
      console.log(`   ${chalk.cyan('Subject:')}     ${subject}`);
      console.log(`   ${chalk.cyan('Format:')}      ${chalk.yellow(isHtml ? 'HTML' : 'Plain text')}`);
      console.log(`   ${chalk.cyan('Attachments:')} ${allAttachments.length ? allAttachments.map(a => a.filename).join(', ') : 'none'}`);
      console.log(`   ${chalk.cyan('Body preview:')}`);
      console.log(chalk.gray('   ' + bodyWithSig.slice(0, 200).replace(/\n/g, '\n   ') + (bodyWithSig.length > 200 ? '...' : '')));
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
    if (lockFile && fs.existsSync(lockFile)) fs.unlinkSync(lockFile);
    console.error(chalk.red('❌ SMTP connection failed: ' + e.message));
    process.exit(1);
  }

  try {
    const info = await transporter.sendMail(mailOptions);

    logSend({
      timestamp: new Date().toISOString(),
      account: opts.account,
      to: opts.to,
      cc: opts.cc || null,
      subject,
      attachments: allAttachments.map(a => a.filename),
      messageId: info.messageId,
      type: 'forward',
      status: 'sent'
    }, config);

    if (isJson) {
      console.log(JSON.stringify({
        status: 'sent',
        messageId: info.messageId,
        to: opts.to,
        cc: opts.cc || null,
        subject,
        type: 'forward'
      }, null, 2));
    } else {
      console.log(chalk.green('✅ Forward sent successfully!'));
      console.log(`   ${chalk.cyan('To:')}          ${opts.to}`);
      if (opts.cc) console.log(`   ${chalk.cyan('CC:')}          ${opts.cc}`);
      console.log(`   ${chalk.cyan('Subject:')}     ${subject}`);
      console.log(`   ${chalk.cyan('Attachments:')} ${allAttachments.length ? allAttachments.map(a => a.filename).join(', ') : 'none'}`);
      console.log(`   ${chalk.cyan('Message ID:')}  ${info.messageId}`);
    }
  } catch (e) {
    logSend({
      timestamp: new Date().toISOString(),
      account: opts.account,
      to: opts.to,
      subject,
      type: 'forward',
      status: 'failed',
      error: e.message
    }, config);

    console.error(chalk.red('❌ Forward FAILED: ' + e.message));
    process.exit(1);
  }
}

const help = `
stellamail forward — Forward an email

USAGE:
  stellamail forward <id> --account <name> --to <email> [options]

REQUIRED:
  <id>                   Message sequence number
  --account <name>       Account name from config
  --to <email>           Recipient email address

OPTIONAL:
  --body <text>          Cover message
  --body-file <path>     Read cover message from a file
  --folder <name>        Folder name (default INBOX)
  --cc <email>           CC recipient
  --attachment <path>    Additional attachment (repeatable)
  --html                 Treat body as HTML
  --no-signature         Skip auto-appending signature
  --no-duplicate-check   Skip duplicate blocking
  --dry-run              Preview without sending
  --output json          Output as JSON
  --config <path>        Path to config file
`;

module.exports = { run, help };
