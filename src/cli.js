'use strict';

const { findConfig } = require('./config');
const { chalk } = require('./format');

const COMMANDS = {
  send: './commands/send',
  inbox: './commands/inbox',
  read: './commands/read',
  search: './commands/search',
  folders: './commands/folders',
  log: './commands/log',
  test: './commands/test',
  accounts: './commands/accounts',
  templates: './commands/templates'
};

function parseArgs(args) {
  const opts = { attachments: [], _positional: [] };

  for (let i = 0; i < args.length; i++) {
    if (!args[i].startsWith('--')) {
      opts._positional.push(args[i]);
      continue;
    }
    const key = args[i].slice(2);

    // Boolean flags
    if (['dry-run', 'no-signature', 'html', 'no-duplicate-check', 'help',
         'unread', 'has-attachment', 'raw'].includes(key)) {
      opts[key] = true;
      continue;
    }

    const val = args[i + 1];
    i++;

    if (key === 'attachment') {
      opts.attachments.push(val);
      continue;
    }

    if (key === 'var') {
      if (!opts.vars) opts.vars = {};
      const eq = val.indexOf('=');
      if (eq > 0) {
        opts.vars[val.slice(0, eq)] = val.slice(eq + 1);
      }
      continue;
    }

    opts[key] = val;
  }

  return opts;
}

function showHelp(commandName) {
  if (commandName && COMMANDS[commandName]) {
    const cmd = require(COMMANDS[commandName]);
    console.log(cmd.help || `No help available for "${commandName}".`);
    return;
  }

  console.log(`
${chalk.bold('Stellamail')} — Safe email CLI for AI agents and humans

${chalk.cyan('USAGE:')}
  stellamail <command> [options]

${chalk.cyan('COMMANDS:')}
  ${chalk.bold('send')}         Send an email
  ${chalk.bold('inbox')}        List inbox messages (IMAP)
  ${chalk.bold('read')} <id>    Read a single email (IMAP)
  ${chalk.bold('search')}       Search emails (IMAP)
  ${chalk.bold('folders')}      List mailbox folders (IMAP)
  ${chalk.bold('log')}          View send log
  ${chalk.bold('test')}         Test SMTP/IMAP connections
  ${chalk.bold('accounts')}     List configured accounts
  ${chalk.bold('templates')}    List available templates
  ${chalk.bold('help')} [cmd]   Show help for a command

${chalk.cyan('GLOBAL OPTIONS:')}
  --config <path>   Path to stellamail.config.json

${chalk.cyan('EXAMPLES:')}
  stellamail send --account work --to user@example.com --subject "Hello" --body "Hi there"
  stellamail send --account work --to user@example.com --template report-delivery --var address="45 Oak"
  stellamail inbox --account work --unread
  stellamail search --account work --from boss@example.com --since 2024-01-01
  stellamail test --account all
`);
}

async function run() {
  const args = process.argv.slice(2);

  if (args.length === 0 || (args.length === 1 && args[0] === '--help')) {
    showHelp();
    return;
  }

  const command = args[0];

  // Handle help
  if (command === 'help') {
    showHelp(args[1]);
    return;
  }

  if (!COMMANDS[command]) {
    console.error(`\u274C Unknown command: "${command}"`);
    console.error('   Run "stellamail help" for available commands.');
    process.exit(1);
  }

  const opts = parseArgs(args.slice(1));

  // Load config
  const { config } = findConfig(opts.config);

  // Run command
  const cmd = require(COMMANDS[command]);
  await cmd.run(opts, config);
}

module.exports = { run };
