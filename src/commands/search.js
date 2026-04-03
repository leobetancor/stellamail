'use strict';

const { getAccount } = require('../config');
const { withImap } = require('../imap');
const { formatDate, truncate, messageFlags, makeTable, chalk } = require('../format');

async function run(opts, config) {
  if (!opts.account) {
    console.error(chalk.red('❌ --account is required for search'));
    process.exit(1);
  }

  const acctConfig = getAccount(config, opts.account);
  const folder = opts.folder || 'INBOX';
  const limit = parseInt(opts.limit, 10) || 20;
  const isJson = opts.output === 'json';

  await withImap(acctConfig, config, async (client) => {
    const mailbox = await client.getMailboxLock(folder);
    try {
      // Build IMAP search criteria
      const criteria = {};
      if (opts.query) criteria.or = [
        { subject: opts.query },
        { from: opts.query },
        { body: opts.query }
      ];
      if (opts.from) criteria.from = opts.from;
      if (opts.subject) criteria.subject = opts.subject;
      if (opts.since) criteria.since = new Date(opts.since);
      if (opts.before) criteria.before = new Date(opts.before);
      if (opts['has-attachment']) criteria.header = { 'content-type': 'multipart/mixed' };

      // If no search criteria, search all
      if (Object.keys(criteria).length === 0) criteria.all = true;

      const results = await client.search(criteria);

      if (!results || results.length === 0) {
        if (isJson) {
          console.log(JSON.stringify([]));
        } else {
          console.log(chalk.yellow('No messages found matching your search.'));
        }
        return;
      }

      // Take last N results
      const seqs = results.slice(-limit);
      const messages = [];

      for await (const msg of client.fetch(seqs, {
        envelope: true,
        flags: true,
        bodyStructure: true
      }, { uid: true })) {
        messages.push(msg);
      }

      messages.sort((a, b) => b.seq - a.seq);

      if (isJson) {
        const jsonMessages = messages.slice(0, limit).map(msg => {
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

      console.log(chalk.cyan(`🔍 Search results — ${opts.account} (${results.length} found)`));

      const table = makeTable(['#', 'FLAGS', 'SUBJECT', 'FROM', 'DATE'], [7, 8, 30, 22, 21]);

      for (const msg of messages.slice(0, limit)) {
        const env = msg.envelope;
        const from = env.from && env.from[0]
          ? (env.from[0].name || env.from[0].address || '')
          : '';
        const hasAttach = msg.bodyStructure && msg.bodyStructure.type === 'multipart';
        const flags = messageFlags(msg.flags, hasAttach);
        const isUnread = msg.flags && !msg.flags.has('\\Seen');

        const numColor = isUnread ? chalk.cyan.bold : chalk.gray;
        const subjColor = isUnread ? chalk.white.bold : chalk.white;
        const fromColor = isUnread ? chalk.green.bold : chalk.green;
        const dateColor = isUnread ? chalk.yellow : chalk.gray;

        table.push([
          numColor(String(msg.seq)),
          flags,
          subjColor(truncate(env.subject || '(no subject)', 28)),
          fromColor(truncate(from, 20)),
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
stellamail search — Search emails

USAGE:
  stellamail search --account <name> [options]

OPTIONS:
  --account <name>       Account name (required)
  --query <text>         Search subject, from, and body
  --from <email>         Filter by sender
  --subject <text>       Filter by subject
  --since <date>         Messages after date
  --before <date>        Messages before date
  --has-attachment       Only messages with attachments
  --folder <name>        Folder name (default INBOX)
  --limit <n>            Max results (default 20)
  --output json          Output as JSON
  --config <path>        Path to config file
`;

module.exports = { run, help };
