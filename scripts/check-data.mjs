import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT_DIR = path.resolve(__dirname, '..');

export function validateData(data) {
  const errors = [];

  if (!data || typeof data !== 'object' || Array.isArray(data)) {
    errors.push('Du lieu goc phai la mot object JSON hop le.');
    return errors;
  }

  const requiredKeys = ['channel', 'athletes', 'bestsellers', 'beginners'];
  for (const key of requiredKeys) {
    if (!(key in data) || data[key] === null || data[key] === undefined) {
      errors.push(`Thieu khoa bat buoc: "${key}".`);
    }
  }

  for (const arrKey of ['athletes', 'bestsellers', 'beginners']) {
    if (arrKey in data && !Array.isArray(data[arrKey])) {
      errors.push(`Truong "${arrKey}" phai la mot mang.`);
    }
  }

  if (Array.isArray(data.athletes)) {
    const seenIds = new Set();
    data.athletes.forEach((ath, idx) => {
      if (!ath || typeof ath !== 'object') {
        errors.push(`athletes[${idx}] khong phai object.`);
        return;
      }
      const rawId = typeof ath.id === 'string' ? ath.id.trim() : '';
      const rawName = typeof ath.name === 'string' ? ath.name.trim() : '';
      if (!rawId) {
        errors.push(`athletes[${idx}] thieu "id".`);
      } else if (seenIds.has(rawId)) {
        errors.push(`Trung id VDV: "${rawId}" (tai athletes[${idx}]).`);
      } else {
        seenIds.add(rawId);
      }
      if (!rawName) {
        errors.push(`athletes[${idx}] (${rawId || 'khong id'}) thieu "name".`);
      }
    });
  }

  function walk(node, currentPath) {
    if (typeof node === 'string') {
      if (node.includes('blob:') || node.includes('data:image')) {
        errors.push(`Chuoi chua "blob:" hoac "data:image" tai ${currentPath}.`);
      }
      return;
    }
    if (Array.isArray(node)) {
      node.forEach((item, i) => walk(item, `${currentPath}[${i}]`));
      return;
    }
    if (node && typeof node === 'object') {
      for (const [k, v] of Object.entries(node)) {
        const nextPath = currentPath ? `${currentPath}.${k}` : k;
        if (k === 'link' && typeof v === 'string') {
          const trimmed = v.trim();
          if (trimmed !== '' && !trimmed.startsWith('https://')) {
            errors.push(`Link khong bat dau bang "https://" tai ${nextPath}: "${trimmed.slice(0, 80)}".`);
          }
        }
        walk(v, nextPath);
      }
    }
  }

  walk(data, '');
  return errors;
}

const isDirectRun =
  process.argv[1] && path.resolve(process.argv[1]) === path.resolve(__filename);

if (isDirectRun) {
  const targetPath = process.argv[2]
    ? path.resolve(process.argv[2])
    : path.join(ROOT_DIR, 'public', 'data.json');

  let raw;
  try {
    raw = fs.readFileSync(targetPath, 'utf8');
  } catch (err) {
    console.error(`[check-data] Khong doc duoc file ${targetPath}: ${err.message}`);
    process.exit(1);
  }

  let parsed;
  try {
    parsed = JSON.parse(raw);
  } catch (err) {
    console.error(`[check-data] Loi parse JSON trong ${targetPath}: ${err.message}`);
    process.exit(1);
  }

  const errors = validateData(parsed);
  if (errors.length > 0) {
    console.error(`[check-data] Phat hien ${errors.length} loi trong ${targetPath}:`);
    for (const e of errors) {
      console.error(`  - ${e}`);
    }
    process.exit(1);
  }

  console.log(`[check-data] OK: ${targetPath}`);
}
