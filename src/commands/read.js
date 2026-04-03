'use strict';

const { simpleParser } = require('mailparser');
const { getAccount } = require('../config');
const { withImap } = require('../imap');
const { formatDateFull, chalk } = require('../format');

async function run(opts, config) {
  const id = opts._positional && opts._positional[0];
  if (!id) {
    console.error('\u274C Usage: stellamail read <id> --account <name>');
    process.exit(1);
  }
  if (!opts.account) {
    console.error('\u274C --account is required for read');
    process.exit(1);
  }

  const acctConfig = getAccount(config, opts.account);
  const folder = opts.folder || 'INBOX';
  const seq = parseInt(id, 10);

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
      const date = formatDateFull(parsed.date);
      const subject = parsed.subject || '(no subject)';

      if (opts.raw) {
        console.log(parsed.text || parsed.html || '');
        return;
      }

      console.log(` From:    ${chalk.cyan(from)}`);
      console.log(` To:      ${to}`);
      if (cc) console.log(` CC:      ${cc}`);
      console.log(` Date:    ${date}`);
      console.log(` Subject: ${chalk.bold(subject)}`);

      if (parsed.attachments && parsed.attachments.length) {
        for (const att of parsed.attachments) {
          const sizeKB = Math.round((att.size || 0) / 1024);
          console.log(` \uD83D\uDCCE       ${att.filename || 'attachment'} (${sizeKB}KB)`);
        }
      }

      console.log(' \u2500'.repeat(36));
      console.log(` ${(parsed.text || parsed.html || '(empty)').trim()}`);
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
  --config <path>     Path to config file
`;

module.exports = { run, help };
