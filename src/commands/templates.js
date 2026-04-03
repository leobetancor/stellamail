'use strict';

const { makeTable, chalk } = require('../format');

async function run(opts, config) {
  const templates = config.templates ? Object.keys(config.templates) : [];

  if (templates.length === 0) {
    console.log('No templates configured.');
    return;
  }

  // Show specific template details
  if (opts.show) {
    const tmpl = config.templates[opts.show];
    if (!tmpl) {
      console.error(`\u274C Template "${opts.show}" not found.`);
      console.error('   Available: ' + templates.join(', '));
      process.exit(1);
    }
    console.log(chalk.cyan(`\uD83D\uDCDD Template: ${opts.show}`));
    if (tmpl.subject) console.log(`   Subject: ${tmpl.subject}`);
    if (tmpl.cc) console.log(`   CC:      ${tmpl.cc}`);
    if (tmpl.html) console.log(`   Format:  HTML`);
    console.log(`   Body:`);
    console.log('   ' + (tmpl.body || '(empty)').replace(/\n/g, '\n   '));
    return;
  }

  console.log(chalk.cyan('\uD83D\uDCDD Available Templates'));

  const table = makeTable(['Name', 'Subject', 'CC', 'HTML'], [18, 36, 24, 8]);

  for (const name of templates) {
    const tmpl = config.templates[name];
    table.push([
      name,
      tmpl.subject || '',
      tmpl.cc || '',
      tmpl.html ? 'Yes' : 'No'
    ]);
  }

  console.log(table.toString());
}

const help = `
stellamail templates — List available templates

USAGE:
  stellamail templates [options]

OPTIONS:
  --show <name>     Show template details
  --config <path>   Path to config file
`;

module.exports = { run, help };
