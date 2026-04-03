'use strict';

const fs = require('fs');
const path = require('path');
const os = require('os');
const { resolvePath } = require('./config');

function getLogFile(config) {
  const raw = (config.logging && config.logging.file) || path.join(os.homedir(), '.stellamail-log.json');
  return resolvePath(raw);
}

function logSend(entry, config) {
  const logFile = getLogFile(config);
  const maxEntries = (config.logging && config.logging.maxEntries) || 500;

  let log = [];
  if (fs.existsSync(logFile)) {
    try { log = JSON.parse(fs.readFileSync(logFile, 'utf8')); } catch (e) {}
  }
  log.push(entry);
  if (log.length > maxEntries) log = log.slice(-maxEntries);

  const logDir = path.dirname(logFile);
  if (!fs.existsSync(logDir)) fs.mkdirSync(logDir, { recursive: true });
  fs.writeFileSync(logFile, JSON.stringify(log, null, 2));
}

function readLog(config) {
  const logFile = getLogFile(config);
  if (!fs.existsSync(logFile)) return [];
  try { return JSON.parse(fs.readFileSync(logFile, 'utf8')); } catch (e) { return []; }
}

module.exports = { logSend, readLog };
