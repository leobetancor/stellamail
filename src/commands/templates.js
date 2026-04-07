'use strict';

const { makeTable, chalk } = require('../format');

async function run(opts, config) {
  const templates = config.templates ? Object.keys(config.templates) : [];
  const isJson = opts.output === 'json';

  if (templates.length === 0) {
    if (isJson) {
      console.log(JSON.stringify([]));
    } else {
      console.log(chalk.yellow('No templates configured.'));
    }
    return;
  }

  // Show specific template details
  if (opts.show) {
    const tmpl = config.templates[opts.show];
    if (!tmpl) {
      console.error(chalk.red(`❌ Template "${opts.show}" not found.`));
      console.error(chalk.gray('   Available: ' + templates.join(', ')));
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
    console.log(chalk.cyan(`📝 Template: ${chalk.cyan.bold(opts.show)}`));
    console.log(chalk.gray('   Use with: stellamail send --account <name> --template ' + opts.show + ' --var key=value'));
    if (tmpl.subject) {
      // Highlight {{variables}} in yellow
      const coloredSubject = tmpl.subject.replace(/\{\{[^}]+\}\}/g, m => chalk.yellow(m));
      console.log(`   Subject: ${coloredSubject}`);
    }
    if (tmpl.cc) console.log(`   CC:      ${chalk.green(tmpl.cc)}`);
    if (tmpl.html) console.log(`   Format:  ${chalk.yellow('HTML')}`);
    console.log(`   Body:`);
    const bodyText = (tmpl.body || '(empty)').replace(/\{\{[^}]+\}\}/g, m => chalk.yellow(m));
    console.log('   ' + bodyText.replace(/\n/g, '\n   '));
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

  console.log(chalk.cyan('📝 Available Templates'));

  const table = makeTable(['Name', 'Subject', 'CC', 'HTML'], [18, 36, 24, 8]);

  for (const name of templates) {
    const tmpl = config.templates[name];
    const coloredSubject = (tmpl.subject || '').replace(/\{\{[^}]+\}\}/g, m => chalk.yellow(m));
    table.push([
      chalk.cyan.bold(name),
      coloredSubject,
      chalk.green(tmpl.cc || ''),
      tmpl.html ? chalk.yellow('Yes') : 'No'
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
