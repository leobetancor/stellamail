'use strict';

const { readLog } = require('../logger');
const { formatDate, makeTable, chalk } = require('../format');

async function run(opts, config) {
  const limit = parseInt(opts.limit, 10) || 20;
  const isJson = opts.output === 'json';
  let entries = readLog(config);

  if (opts.account) {
    entries = entries.filter(e => e.account === opts.account);
  }
  if (opts.status) {
    entries = entries.filter(e => e.status === opts.status);
  }

  // Most recent first
  entries = entries.reverse().slice(0, limit);

  if (entries.length === 0) {
    if (isJson) {
      console.log(JSON.stringify([]));
    } else {
      console.log(chalk.yellow('No send log entries found.'));
    }
    return;
  }

  if (isJson) {
    console.log(JSON.stringify(entries, null, 2));
    return;
  }

  console.log(chalk.cyan(`📝 Send Log (${entries.length} entries)`));

  const table = makeTable(['TIMESTAMP', 'ACCOUNT', 'TO', 'SUBJECT', 'STATUS'], [22, 12, 24, 24, 10]);

  for (const e of entries) {
    const statusStr = e.status === 'sent'
      ? chalk.green.bold('✅ sent')
      : chalk.red.bold('❌ fail');

    table.push([
      chalk.gray(formatDate(e.timestamp)),
      e.account || '',
      chalk.green(e.to || ''),
      chalk.white((e.subject || '').slice(0, 22)),
      statusStr
    ]);
  }

  console.log(table.toString());
}

const help = `
stellamail log — View send log

USAGE:
  stellamail log [options]

OPTIONS:
  --limit <n>           Number of entries (default 20)
  --account <name>      Filter by account
  --status sent|failed  Filter by status
  --output json         Output as JSON
  --config <path>       Path to config file
`;

module.exports = { run, help };
