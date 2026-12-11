'use strict';

const fs = require('node:fs/promises');
const path = require('node:path');
const { randomUUID } = require('node:crypto');
const validation = import('../shared/data-validation.mjs');

async function exists(file) {
  try { await fs.stat(file); return true; }
  catch (error) {
    if (error.code === 'ENOENT') return false;
    throw error;
  }
}

async function readLibrary(file, today) {
  const { checkDataSize, MAX_SNAPSHOT_BYTES, recoverAppData } = await validation;
  if ((await fs.stat(file)).size > MAX_SNAPSHOT_BYTES) throw new Error('Library too large.');
  const raw = await fs.readFile(file, 'utf8');
  checkDataSize(raw, MAX_SNAPSHOT_BYTES);
  const result = recoverAppData(JSON.parse(raw), today);
  if (result.recovered) {
    await fs.copyFile(file, file + '.recovery-' + randomUUID() + '.json');
    return { ...result.data, recovered: true };
  }
  const preserveWorkspaces = (await fs.readdir(path.dirname(file))).some(name => name.includes('.recovery-'));
  return preserveWorkspaces ? { ...result.data, preserveWorkspaces: true } : result.data;
}

async function loadLibrary(target, legacy, today) {
  if (await exists(target)) return readLibrary(target, today);
  if (!(await exists(legacy))) return { decks: [] };

  const temporary = target + '.' + randomUUID() + '.tmp';
  await fs.mkdir(path.dirname(target), { recursive: true });
  try {
    await fs.copyFile(legacy, temporary);
    const data = await readLibrary(temporary, today);
    await fs.rename(temporary, target);
    return data;
  } finally { await fs.rm(temporary, { force: true }); }
}

module.exports = { loadLibrary };
