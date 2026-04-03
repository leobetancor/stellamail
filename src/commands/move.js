'use strict';

const { getAccount } = require('../config');
const { withImap } = require('../imap');
const { chalk } = require('../format');

async function run(opts, config) {
  const id = opts._positional && opts._positional[0];
  if (!id) {
    console.error(chalk.red('❌ Usage: stellamail move <id> --account <name> --to <folder>'));
    process.exit(1);
  }
  if (!opts.account) {
    console.error(chalk.red('❌ --account is required for move'));
    process.exit(1);
  }
  if (!opts.to) {
    console.error(chalk.red('❌ --to <folder> is required for move'));
    process.exit(1);
  }

  const acctConfig = getAccount(config, opts.account);
  const folder = opts.folder || 'INBOX';
  const dest = opts.to;
  const seq = parseInt(id, 10);
  const isJson = opts.output === 'json';

  await withImap(acctConfig, config, async (client) => {
    const mailbox = await client.getMailboxLock(folder);
    try {
      await client.messageMove(String(seq), dest);

      if (isJson) {
        console.log(JSON.stringify({
          status: 'moved',
          id: seq,
          from: folder,
          to: dest,
          account: opts.account
        }, null, 2));
      } else {
        console.log(chalk.green(`✅ Message #${seq} moved from "${folder}" to "${dest}"`));
      }
    } finally {
      mailbox.release();
    }
  });
}

const help = `
stellamail move — Move a message to another folder

USAGE:
  stellamail move <id> --account <name> --to <folder> [options]

REQUIRED:
  <id>                Message sequence number
  --account <name>    Account name from config
  --to <folder>       Destination folder

OPTIONAL:
  --folder <name>     Source folder (default INBOX)
  --output json       Output as JSON
  --config <path>     Path to config file
`;

module.exports = { run, help };
