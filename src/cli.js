'use strict';

const { findConfig } = require('./config');
const { chalk } = require('./format');
const Table = require('cli-table3');
const { version } = require('../package.json');

const COMMANDS = {
  send: './commands/send',
  draft: './commands/draft',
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

const ALL_COMMANDS = Object.keys(COMMANDS).concat('init', 'help', 'version');

function levenshtein(a, b) {
  const m = a.length, n = b.length;
  const dp = Array.from({ length: m + 1 }, () => Array(n + 1).fill(0));
  for (let i = 0; i <= m; i++) dp[i][0] = i;
  for (let j = 0; j <= n; j++) dp[0][j] = j;
  for (let i = 1; i <= m; i++) {
    for (let j = 1; j <= n; j++) {
      dp[i][j] = a[i - 1] === b[j - 1]
        ? dp[i - 1][j - 1]
        : 1 + Math.min(dp[i - 1][j], dp[i][j - 1], dp[i - 1][j - 1]);
    }
  }
  return dp[m][n];
}

function suggestCommand(input) {
  let best = null;
  let bestDist = Infinity;
  for (const cmd of ALL_COMMANDS) {
    const dist = levenshtein(input.toLowerCase(), cmd);
    if (dist < bestDist) {
      bestDist = dist;
      best = cmd;
    }
  }
  return bestDist <= 3 ? best : null;
}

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
         'unread', 'has-attachment', 'raw', 'all', 'permanent', 'version', 'recent'].includes(key)) {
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

function showBanner() {
  const banner = new Table({
    colWidths: [43],
    style: { head: [], border: ['cyan'] },
    chars: {
      'top': '─', 'top-mid': '', 'top-left': '┌', 'top-right': '┐',
      'bottom': '─', 'bottom-mid': '', 'bottom-left': '└', 'bottom-right': '┘',
      'left': '│', 'left-mid': '', 'mid': '', 'mid-mid': '',
      'right': '│', 'right-mid': '', 'middle': ''
    }
  });
  banner.push(
    [{ content: chalk.bold(`        ✉️  Stellamail v${version}`), hAlign: 'center' }],
    [{ content: chalk.white('  Safe email CLI for AI agents & humans'), hAlign: 'center' }]
  );
  console.log(banner.toString());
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

  showBanner();

  console.log(`
${chalk.yellow.bold('USAGE:')}
  stellamail <command> [options]

${chalk.yellow.bold('COMMANDS:')}
  ${chalk.cyan.bold('send')}           Send an email
  ${chalk.cyan.bold('reply')} ${chalk.red('<id>')}     Reply to an email
  ${chalk.cyan.bold('forward')} ${chalk.red('<id>')}   Forward an email
  ${chalk.cyan.bold('draft')}          Save/show/delete email drafts
  ${chalk.cyan.bold('inbox')}          List inbox messages (IMAP)
  ${chalk.cyan.bold('read')} ${chalk.red('<id>')}      Read a single email (IMAP)
  ${chalk.cyan.bold('search')}         Search emails (IMAP)
  ${chalk.cyan.bold('folders')}        List mailbox folders (IMAP)
  ${chalk.cyan.bold('move')} ${chalk.red('<id>')}      Move a message to another folder
  ${chalk.cyan.bold('delete')} ${chalk.red('<id>')}    Delete a message
  ${chalk.cyan.bold('flag')} ${chalk.red('<id>')}      Toggle flags on a message
  ${chalk.cyan.bold('log')}            View send log
  ${chalk.cyan.bold('test')}           Test SMTP/IMAP connections
  ${chalk.cyan.bold('accounts')}       List configured accounts
  ${chalk.cyan.bold('templates')}      List available templates
  ${chalk.cyan.bold('init')}           Interactive setup wizard
  ${chalk.cyan.bold('help')} ${chalk.gray('[cmd]')}    Show help for a command

${chalk.yellow.bold('GLOBAL OPTIONS:')}
  ${chalk.gray('--config <path>')}     Path to stellamail.config.json
  ${chalk.gray('--output json')}       Output as JSON (clean, no formatting)
  ${chalk.gray('--version')}           Show version number

${chalk.yellow.bold('EXAMPLES:')}
  ${chalk.green('stellamail send --account work --to user@example.com --subject "Hello" --body "Hi there"')}
  ${chalk.green('stellamail draft save --account work --to user@example.com --subject "Hello" --body "Hi there"')}
  ${chalk.green('stellamail reply 42 --account work --body "Thanks!"')}
  ${chalk.green('stellamail forward 42 --account work --to colleague@example.com')}
  ${chalk.green('stellamail move 42 --account work --to Archive')}
  ${chalk.green('stellamail delete 42 --account work')}
  ${chalk.green('stellamail flag 42 --account work --add flagged')}
  ${chalk.green('stellamail inbox --account work --unread')}
  ${chalk.green('stellamail accounts --output json')}
`);
}

async function run() {
  const args = process.argv.slice(2);

  // Handle --version anywhere in args
  if (args.includes('--version') || (args.length === 1 && args[0] === 'version')) {
    console.log(`stellamail v${version}`);
    return;
  }

  if (args.length === 0 || (args.length === 1 && args[0] === '--help')) {
    // If no config exists and bare `stellamail`, auto-launch init
    if (args.length === 0) {
      try {
        findConfig();
      } catch (e) {
        console.log(chalk.yellow('\n  👋 Welcome! No config found — let\'s set you up.\n'));
        const init = require('./commands/init');
        await init.run();
        return;
      }
    }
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
    const suggestion = suggestCommand(command);
    if (suggestion) {
      console.error(chalk.red(`❌ Unknown command "${command}".`) + ` Did you mean ${chalk.cyan.bold('"' + suggestion + '"')}?`);
    } else {
      console.error(chalk.red(`❌ Unknown command: "${command}"`));
    }
    console.error(chalk.gray('   Run "stellamail help" for available commands.'));
    process.exit(1);
  }

  const opts = parseArgs(args.slice(1));

  // Load config
  let config;
  try {
    const result = findConfig(opts.config);
    config = result.config;
  } catch (e) {
    if (e.code === 'NO_CONFIG') {
      console.error(chalk.red('❌ No stellamail.config.json found.'));
      console.error(chalk.gray('   Run "stellamail init" to set up your accounts.'));
      process.exit(1);
    }
    throw e;
  }

  // Run command
  const cmd = require(COMMANDS[command]);
  await cmd.run(opts, config);
}

module.exports = { run };
