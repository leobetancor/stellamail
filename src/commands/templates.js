'use strict';

const { makeTable, chalk } = require('../format');

async function run(opts, config) {
  const templates = config.templates ? Object.keys(config.templates) : [];
  const isJson = opts.output === 'json';

  if (templates.length === 0) {
    if (isJson) {
      console.log(JSON.stringify([]));
    } else {
      console.log('No templates configured.');
    }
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
    if (isJson) {
      console.log(JSON.stringify({
        name: opts.show,
        subject: tmpl.subject || null,
        cc: tmpl.cc || null,
        html: !!tmpl.html,
        body: tmpl.body || null
      }, null, 2));
      return;
    }
    console.log(chalk.cyan(`\uD83D\uDCDD Template: ${opts.show}`));
    if (tmpl.subject) console.log(`   Subject: ${tmpl.subject}`);
    if (tmpl.cc) console.log(`   CC:      ${tmpl.cc}`);
    if (tmpl.html) console.log(`   Format:  HTML`);
    console.log(`   Body:`);
    console.log('   ' + (tmpl.body || '(empty)').replace(/\n/g, '\n   '));
    return;
  }

  if (isJson) {
    const jsonTemplates = templates.map(name => {
      const tmpl = config.templates[name];
      return {
        name,
        subject: tmpl.subject || null,
        cc: tmpl.cc || null,
        html: !!tmpl.html
      };
    });
    console.log(JSON.stringify(jsonTemplates, null, 2));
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
  --output json     Output as JSON
  --config <path>   Path to config file
`;

module.exports = { run, help };
