'use strict';

const { getAccount } = require('../config');
const { withImap } = require('../imap');
const { chalk } = require('../format');

async function run(opts, config) {
  const id = opts._positional && opts._positional[0];
  if (!id) {
    console.error(chalk.red('❌ Usage: stellamail delete <id> --account <name>'));
    process.exit(1);
  }
  if (!opts.account) {
    console.error(chalk.red('❌ --account is required for delete'));
    process.exit(1);
  }

  const acctConfig = getAccount(config, opts.account);
  const folder = opts.folder || 'INBOX';
  const seq = parseInt(id, 10);
  const permanent = !!opts.permanent;
  const isJson = opts.output === 'json';

  await withImap(acctConfig, config, async (client) => {
    const mailbox = await client.getMailboxLock(folder);
    try {
      if (permanent) {
        await client.messageDelete(String(seq));
        if (isJson) {
          console.log(JSON.stringify({
            status: 'deleted',
            id: seq,
            folder,
            permanent: true,
            account: opts.account
          }, null, 2));
        } else {
          console.log(chalk.green(`✅ Message #${seq} permanently deleted from "${folder}"`));
        }
      } else {
        await client.messageMove(String(seq), 'Trash');
        if (isJson) {
          console.log(JSON.stringify({
            status: 'deleted',
            id: seq,
            folder,
            movedTo: 'Trash',
            permanent: false,
            account: opts.account
          }, null, 2));
        } else {
          console.log(chalk.green(`✅ Message #${seq} moved to Trash`));
        }
      }
    } finally {
      mailbox.release();
    }
  });
}

const help = `
stellamail delete — Delete a message

USAGE:
  stellamail delete <id> --account <name> [options]

REQUIRED:
  <id>                Message sequence number
  --account <name>    Account name from config

OPTIONAL:
  --folder <name>     Source folder (default INBOX)
  --permanent         Permanently delete (don't move to Trash)
  --output json       Output as JSON
  --config <path>     Path to config file
`;

module.exports = { run, help };
