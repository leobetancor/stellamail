'use strict';

function applyTemplate(text, vars) {
  if (!text || !vars) return text;
  return text.replace(/\{\{(\w+)\}\}/g, (match, key) => {
    return vars[key] !== undefined ? vars[key] : match;
  });
}

function loadTemplate(templateName, config) {
  if (!config.templates || !config.templates[templateName]) {
    console.error(`\u274C Template "${templateName}" not found in config.`);
    console.error('   Available: ' + (config.templates ? Object.keys(config.templates).join(', ') : 'none'));
    process.exit(1);
  }
  return config.templates[templateName];
}

module.exports = { applyTemplate, loadTemplate };
