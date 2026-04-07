'use strict';

const fs = require('fs');
const path = require('path');
const os = require('os');
const crypto = require('crypto');
const { resolvePath } = require('./config');

function getDraftDir(config) {
  const raw = (config.drafts && config.drafts.dir) || path.join(os.homedir(), '.stellamail-drafts');
  return resolvePath(raw);
}

function ensureDraftDir(config) {
  const dir = getDraftDir(config);
  if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
  return dir;
}

function makeDraftId() {
  return 'draft_' + Date.now() + '_' + crypto.randomBytes(4).toString('hex');
}

function saveDraft(draft, config) {
  const dir = ensureDraftDir(config);
  const id = draft.id || makeDraftId();
  const full = {
    ...draft,
    id,
    createdAt: draft.createdAt || new Date().toISOString()
  };
  const file = path.join(dir, id + '.json');
  fs.writeFileSync(file, JSON.stringify(full, null, 2));
  return { id, path: file, draft: full };
}

function loadDraft(id, config) {
  const dir = ensureDraftDir(config);
  const file = path.join(dir, id + '.json');
  if (!fs.existsSync(file)) {
    const err = new Error('Draft not found: ' + id);
    err.code = 'DRAFT_NOT_FOUND';
    throw err;
  }
  return JSON.parse(fs.readFileSync(file, 'utf8'));
}

function listDrafts(config) {
  const dir = ensureDraftDir(config);
  return fs.readdirSync(dir)
    .filter(name => name.endsWith('.json'))
    .map(name => {
      const file = path.join(dir, name);
      try {
        const draft = JSON.parse(fs.readFileSync(file, 'utf8'));
        return { ...draft, _file: file };
      } catch (e) {
        return null;
      }
    })
    .filter(Boolean)
    .sort((a, b) => new Date(b.createdAt || 0) - new Date(a.createdAt || 0));
}

function deleteDraft(id, config) {
  const dir = ensureDraftDir(config);
  const file = path.join(dir, id + '.json');
  if (fs.existsSync(file)) fs.unlinkSync(file);
}

module.exports = { getDraftDir, saveDraft, loadDraft, listDrafts, deleteDraft };
