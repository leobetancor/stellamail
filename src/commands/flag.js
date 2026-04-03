'use strict';

const { getAccount } = require('../config');
const { withImap } = require('../imap');

const FLAG_MAP = {
  seen: '\\Seen',
  flagged: '\\Flagged',
  answered: '\\Answered',
  draft: '\\Draft'
};

async function run(opts, config) {
  const id = opts._positional && opts._positional[0];
  if (!id) {
    console.error('\u274c Usage: stellamail flag <id> --account <name> --add|--remove <flag>');
    process.exit(1);
  }
  if (!opts.account) {
    console.error('\u274c --account is required for flag');
    process.exit(1);
  }
  if (!opts.add && !opts.remove) {
    console.error('\u274c --add <flag> or --remove <flag> is required');
    console.error('   Valid flags: seen, flagged, answered, draft');
    process.exit(1);
  }

  const acctConfig = getAccount(config, opts.account);
  const folder = opts.folder || 'INBOX';
  const seq = parseInt(id, 10);
  const isJson = opts.output === 'json';

  const flagName = opts.add || opts.remove;
  const imapFlag = FLAG_MAP[flagName.toLowerCase()];
  if (!imapFlag) {
    console.error(`\u274c Unknown flag: "${flagName}"`);
    console.error('   Valid flags: seen, flagged, answered, draft');
    process.exit(1);
  }

  const adding = !!opts.add;

  await withImap(acctConfig, config, async (client) => {
    const mailbox = await client.getMailboxLock(folder);
    try {
      if (adding) {
        await client.messageFlagsAdd(String(seq), [imapFlag]);
      } else {
        await client.messageFlagsRemove(String(seq), [imapFlag]);
      }

      if (isJson) {
        console.log(JSON.stringify({
          status: 'updated',
          id: seq,
          folder,
          action: adding ? 'added' : 'removed',
          flag: flagName.toLowerCase(),
          account: opts.account
        }, null, 2));
      } else {
        const action = adding ? 'Added' : 'Removed';
        console.log(`\u2705 ${action} flag "${flagName}" on message #${seq}`);
      }
    } finally {
      mailbox.release();
    }
  });
}

const help = `
stellamail flag — Toggle flags on a message

USAGE:
  stellamail flag <id> --account <name> --add|--remove <flag>

REQUIRED:
  <id>                Message sequence number
  --account <name>    Account name from config
  --add <flag>        Add a flag (seen, flagged, answered, draft)
  --remove <flag>     Remove a flag

OPTIONAL:
  --folder <name>     Folder name (default INBOX)
  --output json       Output as JSON
  --config <path>     Path to config file

EXAMPLES:
  stellamail flag 142 --account work --add flagged
  stellamail flag 142 --account work --remove seen
`;

module.exports = { run, help };
