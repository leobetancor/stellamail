'use strict';

const { applyTemplate } = require('./template');

function getSignature(account, config, isHtml) {
  const sig = account.signature || config.signature;
  if (!sig) return '';

  let sigText = isHtml ? (sig.html || sig.text || '') : (sig.text || '');

  if (sig.vars) {
    sigText = applyTemplate(sigText, sig.vars);
  }

  return sigText ? '\n\n' + sigText : '';
}

module.exports = { getSignature };
