'use strict';

const { ImapFlow } = require('imapflow');

function createImapClient(acctConfig, globalConfig) {
  const imapCfg = acctConfig.imap;
  if (!imapCfg) {
    console.error('\u274C No IMAP configuration for this account.');
    process.exit(1);
  }

  return new ImapFlow({
    host: imapCfg.host,
    port: imapCfg.port || 993,
    secure: imapCfg.secure !== undefined ? imapCfg.secure : true,
    auth: {
      user: imapCfg.user,
      pass: imapCfg.pass
    },
    logger: false
  });
}

async function withImap(acctConfig, globalConfig, fn) {
  const client = createImapClient(acctConfig, globalConfig);
  await client.connect();
  try {
    return await fn(client);
  } finally {
    await client.logout();
  }
}

module.exports = { createImapClient, withImap };
