'use strict';

const chalk = require('chalk');
const Table = require('cli-table3');

function formatDate(dateStr) {
  const d = new Date(dateStr);
  if (isNaN(d.getTime())) return dateStr || '';
  const months = ['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec'];
  const month = months[d.getMonth()];
  const day = d.getDate();
  let hours = d.getHours();
  const mins = String(d.getMinutes()).padStart(2, '0');
  const ampm = hours >= 12 ? 'PM' : 'AM';
  hours = hours % 12 || 12;
  return `${month} ${day}, ${hours}:${mins} ${ampm}`;
}

function formatDateFull(dateStr) {
  const d = new Date(dateStr);
  if (isNaN(d.getTime())) return dateStr || '';
  const months = ['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec'];
  return `${months[d.getMonth()]} ${d.getDate()}, ${d.getFullYear()} ${formatDate(dateStr).split(', ')[1]}`;
}

function truncate(str, len) {
  if (!str) return '';
  return str.length > len ? str.slice(0, len - 1) + '\u2026' : str;
}

function messageFlags(flags, hasAttachment) {
  const parts = [];
  if (flags) {
    if (!flags.has('\\Seen')) parts.push(chalk.cyan('●'));
    if (flags.has('\\Answered')) parts.push(chalk.green('↵'));
    if (flags.has('\\Flagged')) parts.push(chalk.yellow('★'));
  }
  if (hasAttachment) parts.push(chalk.magenta('◆'));
  return parts.join(' ');
}

function makeTable(headers, colWidths) {
  return new Table({
    head: headers.map(h => chalk.bgCyan.black.bold(` ${h} `)),
    colWidths: colWidths,
    style: { head: [], border: ['gray'] },
    wordWrap: true
  });
}

module.exports = { formatDate, formatDateFull, truncate, messageFlags, makeTable, chalk };
