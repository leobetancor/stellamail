'use strict';

const { getAccount } = require('../config');
const { createTransport } = require('../smtp');
const { chalk } = require('../format');

async function testAccount(name, acctConfig, config, isJson) {
  const result = { account: name, smtp: null, imap: null };

  if (!isJson) console.log(chalk.cyan(`🔌 Testing account: ${chalk.cyan.bold(name)}`));

  // Test SMTP
  const smtpHost = (acctConfig.smtp && acctConfig.smtp.host) || (config.smtp && config.smtp.host) || 'unknown';
  const smtpPort = (acctConfig.smtp && acctConfig.smtp.port) || (config.smtp && config.smtp.port) || 465;
  if (!isJson) process.stdout.write(`   SMTP (${chalk.cyan(smtpHost + ':' + smtpPort)})... `);

  try {
    const transporter = createTransport(acctConfig, config);
    await transporter.verify();
    if (!isJson) console.log(chalk.green.bold('✅ Connected'));
    result.smtp = { status: 'connected', host: smtpHost, port: smtpPort };
  } catch (e) {
    if (!isJson) console.log(chalk.red.bold(`❌ Failed: ${e.message}`));
    result.smtp = { status: 'failed', host: smtpHost, port: smtpPort, error: e.message };
  }

  // Test IMAP
  if (acctConfig.imap) {
    const imapHost = acctConfig.imap.host || 'unknown';
    const imapPort = acctConfig.imap.port || 993;
    if (!isJson) process.stdout.write(`   IMAP (${chalk.cyan(imapHost + ':' + imapPort)})... `);

    try {
      const { withImap } = require('../imap');
      const msgCount = await withImap(acctConfig, config, async (client) => {
        const status = await client.status('INBOX', { messages: true });
        return status.messages;
      });
      if (!isJson) console.log(chalk.green.bold('✅ Connected') + ` (${chalk.yellow(msgCount)} messages)`);
      result.imap = { status: 'connected', host: imapHost, port: imapPort, messages: msgCount };
    } catch (e) {
      if (!isJson) console.log(chalk.red.bold(`❌ Failed: ${e.message}`));
      result.imap = { status: 'failed', host: imapHost, port: imapPort, error: e.message };
    }
  } else {
    if (!isJson) console.log(chalk.gray('   IMAP: not configured'));
    result.imap = { status: 'not_configured' };
  }

  return result;
}

async function run(opts, config) {
  if (!opts.account) {
    console.error(chalk.red('❌ --account is required (use account name or "all")'));
    process.exit(1);
  }

  const isJson = opts.output === 'json';

  if (opts.account === 'all') {
    const accounts = config.accounts ? Object.keys(config.accounts) : [];
    if (accounts.length === 0) {
      if (isJson) {
        console.log(JSON.stringify({ accounts: [] }));
      } else {
        console.log(chalk.yellow('No accounts configured.'));
      }
      return;
    }
    const results = [];
    for (const name of accounts) {
      const r = await testAccount(name, config.accounts[name], config, isJson);
      results.push(r);
      if (!isJson) console.log('');
    }
    if (isJson) {
      console.log(JSON.stringify({ accounts: results }, null, 2));
    }
  } else {
    const acctConfig = getAccount(config, opts.account);
    const r = await testAccount(opts.account, acctConfig, config, isJson);
    if (isJson) {
      console.log(JSON.stringify(r, null, 2));
    }
  }
}

const help = `
stellamail test — Test SMTP/IMAP connections

USAGE:
  stellamail test --account <name|all> [options]

OPTIONS:
  --account <name>    Account name or "all" (required)
  --output json       Output as JSON
  --config <path>     Path to config file
`;

module.exports = { run, help };
