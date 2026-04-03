'use strict';

const { getAccount } = require('../config');
const { createTransport } = require('../smtp');
const { chalk } = require('../format');

async function testAccount(name, acctConfig, config) {
  console.log(chalk.cyan(`\uD83D\uDD0C Testing account: ${name}`));

  // Test SMTP
  const smtpHost = (acctConfig.smtp && acctConfig.smtp.host) || (config.smtp && config.smtp.host) || 'unknown';
  const smtpPort = (acctConfig.smtp && acctConfig.smtp.port) || (config.smtp && config.smtp.port) || 465;
  process.stdout.write(`   SMTP (${smtpHost}:${smtpPort})... `);

  try {
    const transporter = createTransport(acctConfig, config);
    await transporter.verify();
    console.log(chalk.green('\u2705 Connected'));
  } catch (e) {
    console.log(chalk.red(`\u274C Failed: ${e.message}`));
  }

  // Test IMAP
  if (acctConfig.imap) {
    const imapHost = acctConfig.imap.host || 'unknown';
    const imapPort = acctConfig.imap.port || 993;
    process.stdout.write(`   IMAP (${imapHost}:${imapPort})... `);

    try {
      const { withImap } = require('../imap');
      const msgCount = await withImap(acctConfig, config, async (client) => {
        const status = await client.status('INBOX', { messages: true });
        return status.messages;
      });
      console.log(chalk.green(`\u2705 Connected (${msgCount} messages)`));
    } catch (e) {
      console.log(chalk.red(`\u274C Failed: ${e.message}`));
    }
  } else {
    console.log('   IMAP: not configured');
  }
}

async function run(opts, config) {
  if (!opts.account) {
    console.error('\u274C --account is required (use account name or "all")');
    process.exit(1);
  }

  if (opts.account === 'all') {
    const accounts = config.accounts ? Object.keys(config.accounts) : [];
    if (accounts.length === 0) {
      console.log('No accounts configured.');
      return;
    }
    for (const name of accounts) {
      await testAccount(name, config.accounts[name], config);
      console.log('');
    }
  } else {
    const acctConfig = getAccount(config, opts.account);
    await testAccount(opts.account, acctConfig, config);
  }
}

const help = `
stellamail test — Test SMTP/IMAP connections

USAGE:
  stellamail test --account <name|all> [options]

OPTIONS:
  --account <name>    Account name or "all" (required)
  --config <path>     Path to config file
`;

module.exports = { run, help };
