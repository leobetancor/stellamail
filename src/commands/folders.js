'use strict';

const { getAccount } = require('../config');
const { withImap } = require('../imap');
const { chalk } = require('../format');

async function run(opts, config) {
  if (!opts.account) {
    console.error('\u274C --account is required for folders');
    process.exit(1);
  }

  const acctConfig = getAccount(config, opts.account);
  const isJson = opts.output === 'json';

  await withImap(acctConfig, config, async (client) => {
    const folders = await client.list();

    if (isJson) {
      const jsonFolders = [];
      for (const f of folders) {
        let messageCount = null;
        try {
          const status = await client.status(f.path, { messages: true });
          messageCount = status.messages;
        } catch (e) {}
        jsonFolders.push({
          path: f.path,
          name: f.name || f.path,
          messages: messageCount
        });
      }
      console.log(JSON.stringify(jsonFolders, null, 2));
      return;
    }

    console.log(chalk.cyan(`\uD83D\uDCC1 Folders \u2014 ${opts.account}`));

    for (let i = 0; i < folders.length; i++) {
      const f = folders[i];
      const isLast = i === folders.length - 1;
      const prefix = isLast ? '\u2514\u2500\u2500 ' : '\u251C\u2500\u2500 ';

      let countStr = '';
      try {
        const status = await client.status(f.path, { messages: true });
        countStr = ` (${status.messages})`;
      } catch (e) {
        countStr = '';
      }

      console.log(`${prefix}${f.path}${countStr}`);
    }
  });
}

const help = `
stellamail folders — List mailbox folders

USAGE:
  stellamail folders --account <name> [options]

OPTIONS:
  --account <name>    Account name (required)
  --output json       Output as JSON
  --config <path>     Path to config file
`;

module.exports = { run, help };
