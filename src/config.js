'use strict';

const fs = require('fs');
const path = require('path');
const os = require('os');

function resolvePath(p) {
  if (!p) return p;
  if (p.startsWith('~/')) return path.join(os.homedir(), p.slice(2));
  return p;
}

function findConfig(configPath) {
  const searchPaths = configPath
    ? [configPath]
    : [
        path.join(process.cwd(), 'stellamail.config.json'),
        path.join(__dirname, '..', 'stellamail.config.json'),
        path.join(os.homedir(), '.stellamail.config.json')
      ];

  for (const p of searchPaths) {
    if (fs.existsSync(p)) {
      // Check file permissions (warn only)
      try {
        const stat = fs.statSync(p);
        const mode = (stat.mode & 0o777).toString(8);
        if (mode !== '600' && mode !== '400') {
          const chalk = require('chalk');
          console.error(chalk.yellow('⚠️  Warning: Config file has loose permissions (' + mode + ')'));
          console.error(chalk.yellow('   Run: chmod 600 ' + p));
          console.error(chalk.yellow('   Your passwords may be readable by other users.'));
        }
      } catch (e) {
        // Ignore permission check errors (e.g. Windows)
      }

      try {
        return { config: JSON.parse(fs.readFileSync(p, 'utf8')), path: p };
      } catch (e) {
        console.error(`\u274C Config file found but invalid JSON: ${p}`);
        process.exit(1);
      }
    }
  }
  console.error('\u274C No stellamail.config.json found.');
  console.error('   Searched: ' + searchPaths.join(', '));
  console.error('   Create one from config-example.json to get started.');
  process.exit(1);
}

function getAccount(config, accountName) {
  const acct = config.accounts && config.accounts[accountName];
  if (!acct) {
    console.error(`\u274C Unknown account "${accountName}".`);
    console.error('   Available: ' + (config.accounts ? Object.keys(config.accounts).join(', ') : 'none'));
    process.exit(1);
  }

  // Environment variable password override: STELLAMAIL_<ACCOUNT>_PASS
  const envPass = process.env[`STELLAMAIL_${accountName.toUpperCase()}_PASS`];
  if (envPass) {
    if (acct.smtp) acct.smtp.pass = envPass;
    if (acct.imap) acct.imap.pass = envPass;
  }

  return acct;
}

module.exports = { findConfig, getAccount, resolvePath };
