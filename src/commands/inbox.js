'use strict';

const { getAccount } = require('../config');
const { withImap } = require('../imap');
const { formatDate, truncate, messageFlags, makeTable, chalk } = require('../format');

async function run(opts, config) {
  if (!opts.account) {
    console.error(chalk.red('❌ --account is required for inbox'));
    process.exit(1);
  }

  const acctConfig = getAccount(config, opts.account);
  const folder = opts.folder || 'INBOX';
  const limit = parseInt(opts.limit, 10) || 20;
  const unreadOnly = !!opts.unread;
  const isJson = opts.output === 'json';

  await withImap(acctConfig, config, async (client) => {
    const mailbox = await client.getMailboxLock(folder);
    try {
      const total = client.mailbox.exists;
      let unreadCount = 0;

      // Count unread
      try {
        const status = await client.status(folder, { unseen: true });
        unreadCount = status.unseen || 0;
      } catch (e) {
        unreadCount = 0;
      }

      if (!isJson) {
        const unreadLabel = unreadCount > 0 ? chalk.yellow.bold(`${unreadCount} unread`) : chalk.green.bold(`0 unread`);
        console.log(chalk.cyan.bold(`\n  \uD83D\uDCEC Inbox`) + chalk.white.bold(` \u2014 ${opts.account}`) + chalk.gray(` (`) + unreadLabel + chalk.gray(`, ${total} total)`));
        console.log(chalk.gray('  Tip: stellamail read <id> --account ' + opts.account + '  •  stellamail inbox --account ' + opts.account + ' --output json'));
        console.log();
      }

      if (total === 0) {
        if (isJson) {
          console.log(JSON.stringify([]));
        } else {
          console.log('   No messages.');
        }
        return;
      }

      const query = unreadOnly ? { seen: false } : { all: true };
      const range = `${Math.max(1, total - limit + 1)}:${total}`;

      const messages = [];
      for await (const msg of client.fetch(range, {
        envelope: true,
        flags: true,
        bodyStructure: true
      })) {
        messages.push(msg);
      }

      messages.sort((a, b) => b.seq - a.seq);

      if (unreadOnly) {
        messages.splice(0, messages.length, ...messages.filter(m => !m.flags.has('\\Seen')));
      }

      const display = messages.slice(0, limit);

      if (isJson) {
        const jsonMessages = display.map(msg => {
          const env = msg.envelope;
          const from = env.from && env.from[0]
            ? { name: env.from[0].name || null, address: env.from[0].address || null }
            : null;
          const hasAttach = msg.bodyStructure && msg.bodyStructure.type === 'multipart';
          return {
            seq: msg.seq,
            subject: env.subject || null,
            from,
            date: env.date ? new Date(env.date).toISOString() : null,
            flags: Array.from(msg.flags || []),
            hasAttachment: hasAttach
          };
        });
        console.log(JSON.stringify(jsonMessages, null, 2));
        return;
      }

      const table = makeTable(['#', 'FLAGS', 'SUBJECT', 'FROM', 'DATE'], [6, 8, 35, 25, 18]);

      for (const msg of display) {
        const env = msg.envelope;
        const from = env.from && env.from[0]
          ? (env.from[0].name || env.from[0].address || '')
          : '';
        const hasAttach = msg.bodyStructure && msg.bodyStructure.type === 'multipart';
        const flags = messageFlags(msg.flags, hasAttach);
        const isUnread = msg.flags && !msg.flags.has('\\Seen');

        const numColor = isUnread ? chalk.cyan.bold : chalk.gray;
        const subjColor = isUnread ? chalk.white.bold : chalk.hex('#C8D1DC');
        const fromColor = isUnread ? chalk.green.bold : chalk.hex('#8FD19E');
        const dateColor = isUnread ? chalk.yellow.bold : chalk.hex('#D8C27A');

        table.push([
          numColor(String(msg.seq)),
          flags,
          subjColor(truncate(env.subject || '(no subject)', 33)),
          fromColor(truncate(from, 23)),
          dateColor(formatDate(env.date))
        ]);
      }

      console.log(table.toString());
    } finally {
      mailbox.release();
    }
  });
}

const help = `
stellamail inbox — List inbox messages

USAGE:
  stellamail inbox --account <name> [options]

OPTIONS:
  --account <name>    Account name (required)
  --limit <n>         Number of messages (default 20)
  --folder <name>     Folder name (default INBOX)
  --unread            Only show unread messages
  --output json       Output as JSON
  --config <path>     Path to config file
`;

module.exports = { run, help };
