'use strict';

const fs = require('fs');
const { simpleParser } = require('mailparser');
const { getAccount } = require('../config');
const { withImap } = require('../imap');
const { getSignature } = require('../signature');
const { validateAttachments, checkDuplicate } = require('../safety');
const { logSend } = require('../logger');
const { createTransport } = require('../smtp');
const { chalk, normalizeBodyText, textToHtml, indentBlock } = require('../format');

async function run(opts, config) {
  const id = opts._positional && opts._positional[0];
  if (!id) {
    console.error(chalk.red('❌ Usage: stellamail reply <id> --account <name> --body <text>'));
    process.exit(1);
  }
  if (!opts.account) {
    console.error(chalk.red('❌ --account is required for reply'));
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

  if (!opts.body) {
    console.error(chalk.red('❌ --body or --body-file is required for reply'));
    process.exit(1);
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

  // Build reply subject
  const origSubject = original.subject || '';
  const subject = /^re:/i.test(origSubject) ? origSubject : `Re: ${origSubject}`;

  // Set To to the original From
  const replyTo = original.from ? original.from.text : '';
  opts.to = replyTo;
  opts.subject = subject;

  // Reply-all: CC all original To/CC excluding self
  let ccList = [];
  if (opts.all) {
    const selfAddr = (acctConfig.from || '').replace(/.*<(.+)>.*/, '$1').toLowerCase();
    const addrs = [];
    if (original.to) {
      for (const a of original.to.value) {
        if (a.address && a.address.toLowerCase() !== selfAddr) addrs.push(a.address);
      }
    }
    if (original.cc) {
      for (const a of original.cc.value) {
        if (a.address && a.address.toLowerCase() !== selfAddr) addrs.push(a.address);
      }
    }
    ccList = ccList.concat(addrs);
  }
  if (opts.cc) ccList.push(opts.cc);
  const ccStr = ccList.length ? ccList.join(', ') : null;

  // Set In-Reply-To and References
  const origMsgId = original.messageId || '';
  const origRefs = original.references || [];
  const references = origRefs.concat(origMsgId).filter(Boolean);

  // Build quoted text
  const isHtml = !!opts.html;
  const replyBody = normalizeBodyText(opts.body);
  const origText = normalizeBodyText(original.text || original.html || '');
  let quotedBody;
  if (isHtml) {
    quotedBody = replyBody + '<br><br><blockquote>' + (original.html || textToHtml(origText)) + '</blockquote>';
  } else {
    const quoted = origText.split('\n').map(l => '> ' + l).join('\n');
    quotedBody = replyBody + '\n\n' + quoted;
  }

  // Signature
  const signature = opts['no-signature'] ? '' : getSignature(acctConfig, config, isHtml);
  const fullBody = quotedBody + signature;

  // Validate attachments
  if (!opts.attachments) opts.attachments = [];
  const attachments = opts.attachments.length
    ? validateAttachments(opts.attachments, config)
    : [];

  // Duplicate check
  let lockFile = null;
  if (!opts['no-duplicate-check']) {
    const dup = checkDuplicate(opts, config);
    lockFile = dup.lockFile;
  }

  // Build mail options
  const mailOptions = {
    from: acctConfig.from,
    to: replyTo,
    subject,
    inReplyTo: origMsgId,
    references: references.join(' '),
    attachments
  };
  if (ccStr) mailOptions.cc = ccStr;
  if (isHtml) {
    mailOptions.html = fullBody;
  } else {
    mailOptions.text = fullBody;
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
        inReplyTo: origMsgId,
        format: isHtml ? 'html' : 'text',
        attachments: attachments.map(a => a.filename),
        bodyPreview: fullBody.slice(0, 200)
      }, null, 2));
    } else {
      console.log('🧪 DRY RUN — Reply would be sent:');
      console.log(`   ${chalk.cyan('From:')}        ${mailOptions.from}`);
      console.log(`   ${chalk.cyan('To:')}          ${mailOptions.to}`);
      if (ccStr) console.log(`   ${chalk.cyan('CC:')}          ${ccStr}`);
      console.log(`   ${chalk.cyan('Subject:')}     ${subject}`);
      console.log(`   ${chalk.cyan('In-Reply-To:')} ${origMsgId}`);
      console.log(`   ${chalk.cyan('Format:')}      ${chalk.yellow(isHtml ? 'HTML' : 'Plain text')}`);
      console.log(`   ${chalk.cyan('Attachments:')} ${attachments.length ? attachments.map(a => a.filename).join(', ') : 'none'}`);
      console.log(`   ${chalk.cyan('Body preview:')}`);
      console.log(chalk.gray(indentBlock(fullBody, '   ')));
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
      to: replyTo,
      cc: ccStr || null,
      subject,
      attachments: attachments.map(a => a.filename),
      messageId: info.messageId,
      inReplyTo: origMsgId,
      type: 'reply',
      status: 'sent'
    }, config);

    if (isJson) {
      console.log(JSON.stringify({
        status: 'sent',
        messageId: info.messageId,
        to: replyTo,
        cc: ccStr || null,
        subject,
        inReplyTo: origMsgId,
        type: 'reply'
      }, null, 2));
    } else {
      console.log(chalk.green('✅ Reply sent successfully!'));
      console.log(`   ${chalk.cyan('To:')}          ${replyTo}`);
      if (ccStr) console.log(`   ${chalk.cyan('CC:')}          ${ccStr}`);
      console.log(`   ${chalk.cyan('Subject:')}     ${subject}`);
      console.log(`   ${chalk.cyan('Message ID:')}  ${info.messageId}`);
    }
  } catch (e) {
    logSend({
      timestamp: new Date().toISOString(),
      account: opts.account,
      to: replyTo,
      subject,
      type: 'reply',
      status: 'failed',
      error: e.message
    }, config);

    console.error(chalk.red('❌ Reply FAILED: ' + e.message));
    process.exit(1);
  }
}

const help = `
stellamail reply — Reply to an email

USAGE:
  stellamail reply <id> --account <name> --body <text> [options]

REQUIRED:
  <id>                   Message sequence number
  --account <name>       Account name from config
  --body <text>          Reply body

OPTIONAL:
  --body-file <path>     Read body from a file
  --folder <name>        Folder name (default INBOX)
  --all                  Reply-all (include original recipients)
  --cc <email>           Additional CC recipient
  --attachment <path>    Attach a file (repeatable)
  --html                 Treat body as HTML
  --no-signature         Skip auto-appending signature
  --no-duplicate-check   Skip duplicate blocking
  --dry-run              Preview without sending
  --output json          Output as JSON
  --config <path>        Path to config file
`;

module.exports = { run, help };
