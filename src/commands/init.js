'use strict';

const fs = require('fs');
const path = require('path');
const os = require('os');
const readline = require('readline');
const { chalk } = require('../format');

function createRL() {
  return readline.createInterface({
    input: process.stdin,
    output: process.stdout
  });
}

function ask(rl, question, defaultVal) {
  const suffix = defaultVal != null ? ` (${defaultVal}) [Enter to keep]` : '';
  return new Promise((resolve) => {
    rl.question(`  ${question}${suffix} > `, (answer) => {
      resolve(answer.trim() || (defaultVal != null ? String(defaultVal) : ''));
    });
  });
}

function askPassword(rl, question, defaultVal) {
  const suffix = defaultVal ? ' (same as SMTP)' : '';
  return new Promise((resolve) => {
    process.stdout.write(`  ${question}${suffix} > `);

    const stdin = process.stdin;
    const wasRaw = stdin.isRaw;
    if (stdin.setRawMode) stdin.setRawMode(true);

    let password = '';
    const onData = (ch) => {
      const c = ch.toString();
      if (c === '\n' || c === '\r') {
        stdin.removeListener('data', onData);
        if (stdin.setRawMode) stdin.setRawMode(!!wasRaw);
        process.stdout.write('\n');
        resolve(password || defaultVal || '');
        return;
      }
      if (c === '\u0003') { // Ctrl+C
        stdin.removeListener('data', onData);
        if (stdin.setRawMode) stdin.setRawMode(!!wasRaw);
        process.exit(0);
      }
      if (c === '\u007f' || c === '\b') { // Backspace
        if (password.length > 0) {
          password = password.slice(0, -1);
          process.stdout.write('\b \b');
        }
        return;
      }
      password += c;
      process.stdout.write('*');
    };

    stdin.resume();
    stdin.on('data', onData);
  });
}

function askYesNo(rl, question, defaultYes) {
  const hint = defaultYes ? 'Y/n' : 'y/N';
  return new Promise((resolve) => {
    rl.question(`  ${question} (${hint}) > `, (answer) => {
      const a = answer.trim().toLowerCase();
      if (a === '') resolve(defaultYes);
      else resolve(a === 'y' || a === 'yes');
    });
  });
}

async function setupAccount(rl) {
  console.log(`\n  ${chalk.cyan('📧 Let\'s set up your first account.')}\n`);

  const accountName = await ask(rl, 'Account name (e.g., work, personal)');
  if (!accountName) {
    console.error('  Account name is required.');
    process.exit(1);
  }
  const displayName = await ask(rl, 'Display name (e.g., "John Smith")');
  const email = await ask(rl, 'Email address');

  // SMTP
  console.log(`\n  ${chalk.cyan('📤 SMTP (sending)')}`);
  const smtpHost = await ask(rl, 'SMTP host');
  const smtpPort = parseInt(await ask(rl, 'SMTP port', 465), 10);
  const smtpSecure = await askYesNo(rl, 'Use SSL/TLS?', true);
  const smtpUser = await ask(rl, 'SMTP username', email);
  const smtpPass = await askPassword(rl, 'SMTP password');

  const account = {
    from: displayName ? `"${displayName}" <${email}>` : email,
    smtp: {
      host: smtpHost,
      port: smtpPort,
      secure: smtpSecure,
      user: smtpUser,
      pass: smtpPass
    }
  };

  // IMAP
  console.log(`\n  ${chalk.cyan('📥 IMAP (reading) — optional')}`);
  const setupImap = await askYesNo(rl, 'Set up IMAP?', true);
  if (setupImap) {
    const imapHost = await ask(rl, 'IMAP host');
    const imapPort = parseInt(await ask(rl, 'IMAP port', 993), 10);
    const imapSecure = await askYesNo(rl, 'Use SSL/TLS?', true);
    const imapUser = await ask(rl, 'IMAP username', smtpUser);
    const imapPass = await askPassword(rl, 'IMAP password', smtpPass);

    account.imap = {
      host: imapHost,
      port: imapPort,
      tls: imapSecure,
      user: imapUser,
      pass: imapPass
    };
  }

  // Safety
  console.log(`\n  ${chalk.cyan('🔒 Safety')}`);
  const requireCC = await askYesNo(rl, 'Require CC on sends?', false);
  if (requireCC) {
    const ccEmail = await ask(rl, 'Default CC email');
    if (ccEmail) {
      account.safety = { requireCC: true, defaultCC: ccEmail };
    }
  }

  // Signature
  console.log(`\n  ${chalk.cyan('✍️ Signature — optional')}`);
  const addSig = await askYesNo(rl, 'Add a signature?', true);
  if (addSig) {
    const sigName = await ask(rl, 'Your name', displayName);
    const sigTitle = await ask(rl, 'Your title');
    const sigCompany = await ask(rl, 'Company');
    const sigPhone = await ask(rl, 'Phone');

    const parts = [];
    if (sigName) parts.push(sigName);
    if (sigTitle) parts.push(sigTitle);
    if (sigCompany) parts.push(sigCompany);
    if (sigPhone) parts.push(sigPhone);

    if (parts.length > 0) {
      account.signature = parts.join('\n');
    }
  }

  return { name: accountName, config: account };
}

async function testConnections(accountName, acctConfig, config) {
  console.log('\n  Testing connection...');

  // Test SMTP
  const smtpHost = acctConfig.smtp.host;
  const smtpPort = acctConfig.smtp.port;
  process.stdout.write(`  📤 SMTP (${smtpHost}:${smtpPort})... `);
  try {
    const { createTransport } = require('../smtp');
    const transporter = createTransport(acctConfig, config);
    await transporter.verify();
    console.log(chalk.green('✅'));
  } catch (e) {
    console.log(chalk.red(`❌ ${e.message}`));
  }

  // Test IMAP
  if (acctConfig.imap) {
    const imapHost = acctConfig.imap.host;
    const imapPort = acctConfig.imap.port;
    process.stdout.write(`  📥 IMAP (${imapHost}:${imapPort})... `);
    try {
      const { withImap } = require('../imap');
      await withImap(acctConfig, config, async (client) => {
        await client.status('INBOX', { messages: true });
      });
      console.log(chalk.green('✅'));
    } catch (e) {
      console.log(chalk.red(`❌ ${e.message}`));
    }
  }
}

async function run() {
  const rl = createRL();

  console.log(`\n  ${chalk.bold('✨ Welcome to Stellamail')} — Safe email for humans and AI agents\n`);

  const defaultPath = path.join(os.homedir(), '.stellamail.config.json');
  const configPath = await ask(rl, 'Where to save config?', '~/.stellamail.config.json');
  const resolvedPath = configPath.startsWith('~/')
    ? path.join(os.homedir(), configPath.slice(2))
    : path.resolve(configPath);

  const accounts = {};
  let addMore = true;

  while (addMore) {
    const { name, config: acctConfig } = await setupAccount(rl);
    accounts[name] = acctConfig;

    console.log('');
    addMore = await askYesNo(rl, 'Add another account?', false);
  }

  rl.close();

  const config = { accounts };

  // Write config
  fs.writeFileSync(resolvedPath, JSON.stringify(config, null, 2));
  try {
    fs.chmodSync(resolvedPath, 0o600);
  } catch (e) {
    // Windows or other systems may not support chmod
  }

  console.log(`\n  ${chalk.green('✅ Config saved to ' + configPath + ' (permissions: 600)')}`);

  // Test connections for each account
  for (const [name, acctConfig] of Object.entries(accounts)) {
    await testConnections(name, acctConfig, config);
  }

  const firstAccount = Object.keys(accounts)[0];
  console.log(`
  You're all set! Try:
    stellamail inbox --account ${firstAccount}
    stellamail send --account ${firstAccount} --to friend@example.com --subject "Hello" --body "Hi!"
`);
}

const help = `
stellamail init — Interactive setup wizard

USAGE:
  stellamail init

Creates a config file interactively by prompting for account details,
SMTP/IMAP settings, safety options, and signatures.
`;

module.exports = { run, help };
