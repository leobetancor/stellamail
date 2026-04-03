'use strict';

const nodemailer = require('nodemailer');

function createTransport(acctConfig, globalConfig) {
  const smtpConfig = {
    host: (acctConfig.smtp && acctConfig.smtp.host) || (globalConfig.smtp && globalConfig.smtp.host),
    port: (acctConfig.smtp && acctConfig.smtp.port) || (globalConfig.smtp && globalConfig.smtp.port) || 465,
    secure: acctConfig.smtp && acctConfig.smtp.secure !== undefined
      ? acctConfig.smtp.secure
      : (globalConfig.smtp && globalConfig.smtp.secure !== undefined ? globalConfig.smtp.secure : true),
    auth: {
      user: (acctConfig.smtp && acctConfig.smtp.user) || (acctConfig.auth && acctConfig.auth.user),
      pass: (acctConfig.smtp && acctConfig.smtp.pass) || (acctConfig.auth && acctConfig.auth.pass)
    },
    tls: { rejectUnauthorized: (globalConfig.smtp && globalConfig.smtp.rejectUnauthorized !== undefined) ? globalConfig.smtp.rejectUnauthorized : false }
  };
  return nodemailer.createTransport(smtpConfig);
}

module.exports = { createTransport };
