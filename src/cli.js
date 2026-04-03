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
  templates: './commands/templates',
  reply: './commands/reply',
  forward: './commands/forward',
  move: './commands/move',
  delete: './commands/delete',
  flag: './commands/flag'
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
         'unread', 'has-attachment', 'raw', 'all', 'permanent'].includes(key)) {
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
  if (commandName === 'init') {
    const init = require('./commands/init');
    console.log(init.help);
    return;
  }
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
  ${chalk.bold('send')}           Send an email
  ${chalk.bold('reply')} <id>     Reply to an email
  ${chalk.bold('forward')} <id>   Forward an email
  ${chalk.bold('inbox')}          List inbox messages (IMAP)
  ${chalk.bold('read')} <id>      Read a single email (IMAP)
  ${chalk.bold('search')}         Search emails (IMAP)
  ${chalk.bold('folders')}        List mailbox folders (IMAP)
  ${chalk.bold('move')} <id>      Move a message to another folder
  ${chalk.bold('delete')} <id>    Delete a message
  ${chalk.bold('flag')} <id>      Toggle flags on a message
  ${chalk.bold('log')}            View send log
  ${chalk.bold('test')}           Test SMTP/IMAP connections
  ${chalk.bold('accounts')}       List configured accounts
  ${chalk.bold('templates')}      List available templates
  ${chalk.bold('init')}           Interactive setup wizard
  ${chalk.bold('help')} [cmd]     Show help for a command

${chalk.cyan('GLOBAL OPTIONS:')}
  --config <path>     Path to stellamail.config.json
  --output json       Output as JSON (clean, no formatting)

${chalk.cyan('EXAMPLES:')}
  stellamail send --account work --to user@example.com --subject "Hello" --body "Hi there"
  stellamail reply 42 --account work --body "Thanks!"
  stellamail forward 42 --account work --to colleague@example.com
  stellamail move 42 --account work --to Archive
  stellamail delete 42 --account work
  stellamail flag 42 --account work --add flagged
  stellamail inbox --account work --unread
  stellamail accounts --output json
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

  // Handle init (no config needed)
  if (command === 'init') {
    const init = require('./commands/init');
    await init.run();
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
