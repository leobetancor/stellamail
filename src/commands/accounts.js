'use strict';

const { makeTable, chalk } = require('../format');

async function run(opts, config) {
  const accounts = config.accounts ? Object.keys(config.accounts) : [];
  const isJson = opts.output === 'json';

  if (accounts.length === 0) {
    if (isJson) {
      console.log(JSON.stringify([]));
    } else {
      console.log('No accounts configured.');
    }
    return;
  }

  if (isJson) {
    const jsonAccounts = accounts.map(name => {
      const acct = config.accounts[name];
      const smtpHost = (acct.smtp && acct.smtp.host) || (config.smtp && config.smtp.host) || null;
      return {
        name,
        from: acct.from || null,
        smtpHost,
        hasImap: !!acct.imap
      };
    });
    console.log(JSON.stringify(jsonAccounts, null, 2));
    return;
  }

  console.log(chalk.cyan('\uD83D\uDCE7 Configured Accounts'));

  const table = makeTable(['Account', 'From', 'SMTP Host', 'IMAP'], [12, 28, 20, 10]);

  for (const name of accounts) {
    const acct = config.accounts[name];
    const smtpHost = (acct.smtp && acct.smtp.host) || (config.smtp && config.smtp.host) || '';
    const hasImap = acct.imap ? chalk.green('\u2705') : chalk.gray('\u2014');

    table.push([
      name,
      acct.from || '',
      smtpHost,
      hasImap
    ]);
  }

  console.log(table.toString());
}

const help = `
stellamail accounts — List configured accounts

USAGE:
  stellamail accounts [options]

OPTIONS:
  --output json       Output as JSON
  --config <path>     Path to config file
`;

module.exports = { run, help };
