'use strict';

const { simpleParser } = require('mailparser');
const { getAccount } = require('../config');
const { withImap } = require('../imap');
const { formatDateFull, chalk, normalizeBodyText, indentBlock } = require('../format');
const Table = require('cli-table3');

async function run(opts, config) {
  const id = opts._positional && opts._positional[0];
  if (!id) {
    console.error(chalk.red('❌ Usage: stellamail read <id> --account <name>'));
    process.exit(1);
  }
  if (!opts.account) {
    console.error(chalk.red('❌ --account is required for read'));
    process.exit(1);
  }

  const acctConfig = getAccount(config, opts.account);
  const folder = opts.folder || 'INBOX';
  const seq = parseInt(id, 10);
  const isJson = opts.output === 'json';

  await withImap(acctConfig, config, async (client) => {
    const mailbox = await client.getMailboxLock(folder);
    try {
      const msg = await client.fetchOne(String(seq), {
        source: true,
        envelope: true
      });

      const parsed = await simpleParser(msg.source);

      const from = parsed.from ? parsed.from.text : '';
      const to = parsed.to ? parsed.to.text : '';
      const cc = parsed.cc ? parsed.cc.text : '';
      const date = parsed.date ? parsed.date.toISOString() : '';
      const subject = parsed.subject || '(no subject)';
      const body = normalizeBodyText((parsed.text || parsed.html || '').trim());

      if (isJson) {
        const attachmentList = (parsed.attachments || []).map(att => ({
          filename: att.filename || 'attachment',
          size: att.size || 0,
          contentType: att.contentType || ''
        }));
        console.log(JSON.stringify({
          seq,
          from,
          to,
          cc: cc || null,
          date,
          subject,
          body,
          html: parsed.html || null,
          attachments: attachmentList
        }, null, 2));
        return;
      }

      if (opts.raw) {
        console.log(parsed.text || parsed.html || '');
        return;
      }

      // Build header rows
      const headerLines = [];
      headerLines.push(`  ${chalk.cyan.bold('From:')}    ${chalk.green(from)}`);
      headerLines.push(`  ${chalk.cyan.bold('To:')}      ${chalk.green(to)}`);
      if (cc) headerLines.push(`  ${chalk.cyan.bold('CC:')}      ${chalk.green(cc)}`);
      headerLines.push(`  ${chalk.cyan.bold('Date:')}    ${chalk.yellow(formatDateFull(parsed.date))}`);
      headerLines.push(`  ${chalk.white.bold('Subject:')} ${chalk.hex('#F5F7FA').bold(subject)}`);

      if (parsed.attachments && parsed.attachments.length) {
        for (const att of parsed.attachments) {
          const sizeKB = Math.round((att.size || 0) / 1024);
          headerLines.push(`  ${chalk.magenta('📎 Attachments:')} ${chalk.magenta(att.filename || 'attachment')} ${chalk.magenta('(' + sizeKB + 'KB)')}`);
        }
      }

      // Color the body: quoted lines (starting with >) are gray/dim
      const bodyLines = body.split('\n').map(line => {
        if (/^\s*>/.test(line)) return chalk.gray(line);
        if (!line.trim()) return '';
        return chalk.hex('#E8EDF2')(line);
      });

      const boxChars = {
        'top': '─', 'top-mid': '', 'top-left': '┌', 'top-right': '┐',
        'bottom': '─', 'bottom-mid': '', 'bottom-left': '└', 'bottom-right': '┘',
        'left': '│', 'left-mid': '├', 'mid': '─', 'mid-mid': '┤',
        'right': '│', 'right-mid': '┤', 'middle': '│'
      };

      const table = new Table({
        colWidths: [63],
        style: { head: [], border: ['gray'] },
        chars: boxChars
      });

      table.push([headerLines.join('\n')]);
      table.push(['\n' + indentBlock(bodyLines.join('\n'), '') + '\n']);

      console.log(table.toString());
    } finally {
      mailbox.release();
    }
  });
}

const help = `
stellamail read — Read a single email

USAGE:
  stellamail read <id> --account <name> [options]

OPTIONS:
  --account <name>    Account name (required)
  --folder <name>     Folder name (default INBOX)
  --raw               Show raw text, no formatting
  --output json       Output as JSON
  --config <path>     Path to config file
`;

module.exports = { run, help };
