'use strict';

const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const os = require('os');

function getContentType(filePath) {
  const ext = path.extname(filePath).toLowerCase();
  const types = {
    '.pdf': 'application/pdf',
    '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg',
    '.png': 'image/png', '.gif': 'image/gif',
    '.doc': 'application/msword',
    '.docx': 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
    '.xls': 'application/vnd.ms-excel',
    '.xlsx': 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    '.csv': 'text/csv',
    '.txt': 'text/plain',
    '.zip': 'application/zip'
  };
  return types[ext] || 'application/octet-stream';
}

function validateAttachments(attachmentPaths, config) {
  const maxSizeMB = (config.attachments && config.attachments.maxSizeMB) || 25;
  const validatePdf = !(config.attachments && config.attachments.validatePdf === false);
  const results = [];

  for (const filePath of attachmentPaths) {
    if (!fs.existsSync(filePath)) {
      console.error(`\u274C ABORTED: Attachment not found: ${filePath}`);
      process.exit(1);
    }

    const stat = fs.statSync(filePath);
    const sizeMB = stat.size / (1024 * 1024);

    if (sizeMB > maxSizeMB) {
      console.error(`\u274C ABORTED: Attachment too large (${sizeMB.toFixed(1)}MB > ${maxSizeMB}MB limit): ${filePath}`);
      process.exit(1);
    }

    if (validatePdf && filePath.toLowerCase().endsWith('.pdf')) {
      const header = Buffer.alloc(4);
      const fd = fs.openSync(filePath, 'r');
      fs.readSync(fd, header, 0, 4, 0);
      fs.closeSync(fd);
      if (header.toString() !== '%PDF') {
        console.error(`\u274C ABORTED: File has .pdf extension but is not a valid PDF: ${filePath}`);
        process.exit(1);
      }
    }

    const sizeKB = Math.round(stat.size / 1024);
    console.log(`\uD83D\uDCCE Attachment verified: ${path.basename(filePath)} (${sizeKB}KB)`);
    results.push({
      filename: path.basename(filePath),
      path: filePath,
      contentType: getContentType(filePath)
    });
  }

  return results;
}

function findRecentAttachments(opts, config) {
  const limit = Math.max(1, parseInt(opts['recent-limit'], 10) || 5);
  const patterns = (opts['recent-pattern'] || '')
    .split(',')
    .map(s => s.trim().toLowerCase())
    .filter(Boolean);

  const searchDirs = [];
  if (config.attachments && Array.isArray(config.attachments.recentDirs)) {
    searchDirs.push(...config.attachments.recentDirs);
  }
  searchDirs.push('~/Downloads', '~/Documents');

  const seen = new Set();
  const files = [];

  for (const rawDir of searchDirs) {
    const dir = rawDir.startsWith('~/') ? path.join(os.homedir(), rawDir.slice(2)) : rawDir;
    if (!dir || seen.has(dir) || !fs.existsSync(dir)) continue;
    seen.add(dir);

    let entries = [];
    try {
      entries = fs.readdirSync(dir, { withFileTypes: true });
    } catch (e) {
      continue;
    }

    for (const entry of entries) {
      if (!entry.isFile()) continue;
      const fullPath = path.join(dir, entry.name);
      let stat;
      try {
        stat = fs.statSync(fullPath);
      } catch (e) {
        continue;
      }
      files.push({ path: fullPath, name: entry.name, mtimeMs: stat.mtimeMs, size: stat.size });
    }
  }

  files.sort((a, b) => b.mtimeMs - a.mtimeMs);

  const filtered = files.filter(file => {
    if (!patterns.length) return true;
    const hay = `${file.name} ${file.path}`.toLowerCase();
    return patterns.every(p => hay.includes(p));
  });

  return filtered.slice(0, limit);
}

function checkDuplicate(opts, config) {
  const lockDir = (config.duplicateCheck && config.duplicateCheck.lockDir)
    || path.join(os.homedir(), '.stellamail-locks');
  const resolvedLockDir = lockDir.startsWith('~/') ? path.join(os.homedir(), lockDir.slice(2)) : lockDir;
  const cooldownSec = (config.duplicateCheck && config.duplicateCheck.cooldownSeconds) || 86400;

  if (!fs.existsSync(resolvedLockDir)) fs.mkdirSync(resolvedLockDir, { recursive: true });

  const fingerprint = crypto.createHash('sha256').update(
    [opts.account, opts.to, opts.cc || '', opts.subject, opts.body,
     opts.attachments.map(a => path.basename(a)).sort().join(',')
    ].join('|')
  ).digest('hex');

  const lockFile = path.join(resolvedLockDir, fingerprint + '.lock');

  if (fs.existsSync(lockFile)) {
    const lastTs = parseInt(fs.readFileSync(lockFile, 'utf8'), 10);
    const age = Math.floor(Date.now() / 1000) - lastTs;
    if (age < cooldownSec) {
      const hrs = Math.floor(age / 3600);
      const mins = Math.floor((age % 3600) / 60);
      console.error(`\uD83D\uDD12 BLOCKED_DUPLICATE: This exact email was sent ${hrs}h ${mins}m ago.`);
      console.error(`   To: ${opts.to} | Subject: ${opts.subject}`);
      console.error(`   Cooldown: ${cooldownSec / 3600}h | Lock: ${lockFile}`);
      process.exit(3);
    }
  }

  return { lockFile, lockDir: resolvedLockDir };
}

module.exports = { validateAttachments, findRecentAttachments, checkDuplicate };
