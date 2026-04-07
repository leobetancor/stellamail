'use strict';

const { saveDraft, loadDraft, listDrafts, deleteDraft } = require('../draft');
const { makeTable, chalk, indentBlock, normalizeBodyText } = require('../format');

function printDraft(draft) {
  console.log(chalk.cyan.bold(`📝 Draft ${draft.id}`));
  console.log(`   ${chalk.cyan('Account:')}     ${draft.account}`);
  console.log(`   ${chalk.cyan('To:')}          ${draft.to}`);
  if (draft.cc) console.log(`   ${chalk.cyan('CC:')}          ${draft.cc}`);
  if (draft.bcc) console.log(`   ${chalk.cyan('BCC:')}         ${draft.bcc}`);
  console.log(`   ${chalk.cyan('Subject:')}     ${draft.subject}`);
  console.log(`   ${chalk.cyan('Type:')}        ${draft.type || 'send'}`);
  console.log(`   ${chalk.cyan('Created:')}     ${draft.createdAt}`);
  if (draft.attachments && draft.attachments.length) {
    console.log(`   ${chalk.cyan('Attachments:')} ${draft.attachments.join(', ')}`);
  }
  console.log(`   ${chalk.cyan('Body:')}`);
  console.log(chalk.gray(indentBlock(normalizeBodyText(draft.body || ''), '   ')));
}

async function run(opts, config) {
  const sub = (opts._positional && opts._positional[0]) || 'list';
  const isJson = opts.output === 'json';

  if (sub === 'save') {
    const missing = ['account', 'to', 'subject', 'body'].filter(k => !opts[k]);
    if (missing.length) {
      console.error(chalk.red('❌ Missing required args for draft save: --' + missing.join(', --')));
      process.exit(1);
    }

    const attachments = opts.attachments || [];
    const result = saveDraft({
      type: opts.type || 'send',
      account: opts.account,
      to: opts.to,
      cc: opts.cc || null,
      bcc: opts.bcc || null,
      subject: opts.subject,
      body: opts.body,
      attachments
    }, config);

    if (isJson) {
      console.log(JSON.stringify({ status: 'saved', id: result.id, path: result.path }, null, 2));
    } else {
      console.log(chalk.green(`✅ Draft saved: ${result.id}`));
      console.log(chalk.gray(`   ${result.path}`));
    }
    return;
  }

  if (sub === 'show') {
    const id = opts._positional[1];
    if (!id) {
      console.error(chalk.red('❌ Usage: stellamail draft show <id>'));
      process.exit(1);
    }
    const draft = loadDraft(id, config);
    if (isJson) {
      console.log(JSON.stringify(draft, null, 2));
    } else {
      printDraft(draft);
    }
    return;
  }

  if (sub === 'delete') {
    const id = opts._positional[1];
    if (!id) {
      console.error(chalk.red('❌ Usage: stellamail draft delete <id>'));
      process.exit(1);
    }
    deleteDraft(id, config);
    if (isJson) {
      console.log(JSON.stringify({ status: 'deleted', id }, null, 2));
    } else {
      console.log(chalk.green(`✅ Draft deleted: ${id}`));
    }
    return;
  }

  const drafts = listDrafts(config);
  if (isJson) {
    console.log(JSON.stringify(drafts, null, 2));
    return;
  }

  if (!drafts.length) {
    console.log(chalk.yellow('No drafts found.'));
    return;
  }

  console.log(chalk.cyan(`📝 Drafts (${drafts.length})`));
  const table = makeTable(['ID', 'TYPE', 'TO', 'SUBJECT', 'CREATED'], [28, 10, 24, 28, 22]);
  for (const d of drafts) {
    table.push([
      chalk.cyan(d.id),
      d.type || 'send',
      chalk.green(d.to || ''),
      chalk.white((d.subject || '').slice(0, 26)),
      chalk.gray(d.createdAt || '')
    ]);
  }
  console.log(table.toString());
}

const help = `
stellamail draft — Save, inspect, and delete email drafts

USAGE:
  stellamail draft list
  stellamail draft save --account <name> --to <email> --subject <text> --body <text> [options]
  stellamail draft show <id>
  stellamail draft delete <id>

OPTIONS:
  --account <name>       Account name
  --to <email>           Recipient
  --cc <email>           CC recipient
  --bcc <email>          BCC recipient
  --subject <text>       Subject line
  --body <text>          Body text
  --attachment <path>    Attachment path (repeatable)
  --type <kind>          Draft kind (default send)
  --output json          Output as JSON
  --config <path>        Path to config file
`;

module.exports = { run, help };
