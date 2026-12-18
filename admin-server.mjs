import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { exec, execFile } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { validateData } from './scripts/check-data.mjs';

const __filename = fileURLToPath(import.meta.url);
const ROOT_DIR = path.dirname(__filename);

const PORT = Number(process.env.GCL_PORT) || 5199;
const HOST = '127.0.0.1';

const PUBLIC_DIR = path.join(ROOT_DIR, 'public');
const PUBLIC_IMAGES_DIR = path.join(PUBLIC_DIR, 'images');
const INDEX_FILE = path.join(ROOT_DIR, 'index.html');

const DATA_FILE = process.env.GCL_DATA_FILE
  ? path.resolve(ROOT_DIR, process.env.GCL_DATA_FILE)
  : path.join(PUBLIC_DIR, 'data.json');
const IMAGES_DIR = process.env.GCL_IMAGES_DIR
  ? path.resolve(ROOT_DIR, process.env.GCL_IMAGES_DIR)
  : PUBLIC_IMAGES_DIR;
const BACKUP_DIR = process.env.GCL_BACKUP_DIR
  ? path.resolve(ROOT_DIR, process.env.GCL_BACKUP_DIR)
  : path.join(ROOT_DIR, 'backup');

const MAX_DATA_BODY_BYTES = 2 * 1024 * 1024;
const MAX_UPLOAD_BODY_BYTES = 15 * 1024 * 1024;
const MAX_BACKUPS = 30;

const MIME_TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.txt': 'text/plain; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.jfif': 'image/jpeg',
  '.webp': 'image/webp',
  '.gif': 'image/gif',
  '.ico': 'image/x-icon',
};

function sendJson(res, statusCode, payload) {
  const body = JSON.stringify(payload);
  res.writeHead(statusCode, {
    'Content-Type': 'application/json; charset=utf-8',
    'Cache-Control': 'no-store',
  });
  res.end(body);
}

function sendText(res, statusCode, text) {
  res.writeHead(statusCode, {
    'Content-Type': 'text/plain; charset=utf-8',
    'Cache-Control': 'no-store',
  });
  res.end(text);
}

function isAllowedApiRequest(req) {
  const host = (req.headers.host || '').toLowerCase();
  const allowedHosts = [`127.0.0.1:${PORT}`, `localhost:${PORT}`];
  if (!allowedHosts.includes(host)) {
    return false;
  }

  if (req.method === 'POST') {
    const contentType = (req.headers['content-type'] || '').toLowerCase();
    if (!contentType.startsWith('application/json')) {
      return false;
    }
    const origin = req.headers.origin;
    if (origin !== undefined) {
      const allowedOrigins = [`http://127.0.0.1:${PORT}`, `http://localhost:${PORT}`];
      if (!allowedOrigins.includes(origin.toLowerCase())) {
        return false;
      }
    }
  }

  return true;
}

function readBody(req, maxBytes) {
  return new Promise((resolve, reject) => {
    const chunks = [];
    let total = 0;
    let settled = false;

    req.on('data', (chunk) => {
      if (settled) return;
      total += chunk.length;
      if (total > maxBytes) {
        settled = true;
        const err = new Error('Payload Too Large');
        err.statusCode = 413;
        reject(err);
        req.resume();
        return;
      }
      chunks.push(chunk);
    });

    req.on('end', () => {
      if (settled) return;
      settled = true;
      resolve(Buffer.concat(chunks).toString('utf8'));
    });

    req.on('error', (err) => {
      if (settled) return;
      settled = true;
      reject(err);
    });
  });
}

function formatBackupTimestamp(date) {
  const pad = (n) => String(n).padStart(2, '0');
  return (
    date.getFullYear() +
    pad(date.getMonth() + 1) +
    pad(date.getDate()) +
    '-' +
    pad(date.getHours()) +
    pad(date.getMinutes()) +
    pad(date.getSeconds())
  );
}

function createBackupAndPrune() {
  if (!fs.existsSync(DATA_FILE)) {
    return null;
  }
  fs.mkdirSync(BACKUP_DIR, { recursive: true });

  const stamp = formatBackupTimestamp(new Date());
  let backupName = `data-${stamp}.json`;
  let backupPath = path.join(BACKUP_DIR, backupName);
  let suffix = 2;
  while (fs.existsSync(backupPath)) {
    backupName = `data-${stamp}-${suffix}.json`;
    backupPath = path.join(BACKUP_DIR, backupName);
    suffix++;
  }

  fs.copyFileSync(DATA_FILE, backupPath);

  const backups = fs
    .readdirSync(BACKUP_DIR)
    .filter((f) => /^data-.*\.json$/.test(f))
    .map((f) => ({
      name: f,
      fullPath: path.join(BACKUP_DIR, f),
      mtimeMs: fs.statSync(path.join(BACKUP_DIR, f)).mtimeMs,
    }))
    .sort((a, b) => b.mtimeMs - a.mtimeMs || b.name.localeCompare(a.name));

  for (const old of backups.slice(MAX_BACKUPS)) {
    try {
      fs.unlinkSync(old.fullPath);
    } catch {}
  }

  return backupName;
}

function normalizeImageBaseName(namePart) {
  const clean = namePart
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[đĐ]/g, 'd')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
  return clean || `image-${Date.now()}`;
}

function verifyImageMagic(ext, buf) {
  if (ext === '.jpg' || ext === '.jpeg' || ext === '.jfif') {
    return buf.length >= 3 && buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff;
  }
  if (ext === '.png') {
    return (
      buf.length >= 4 &&
      buf[0] === 0x89 &&
      buf[1] === 0x50 &&
      buf[2] === 0x4e &&
      buf[3] === 0x47
    );
  }
  if (ext === '.webp') {
    return (
      buf.length >= 12 &&
      buf.toString('ascii', 0, 4) === 'RIFF' &&
      buf.toString('ascii', 8, 12) === 'WEBP'
    );
  }
  return false;
}

function isPathInside(baseDir, candidatePath) {
  const rel = path.relative(baseDir, candidatePath);
  return rel !== '' && !rel.startsWith('..') && !path.isAbsolute(rel);
}

function serveFile(res, filePath) {
  const ext = path.extname(filePath).toLowerCase();
  const mime = MIME_TYPES[ext] || 'application/octet-stream';
  try {
    const content = fs.readFileSync(filePath);
    res.writeHead(200, {
      'Content-Type': mime,
      'Cache-Control': 'no-store',
    });
    res.end(content);
  } catch (err) {
    if (err.code === 'ENOENT' || err.code === 'EISDIR') {
      sendText(res, 404, 'Not Found');
    } else {
      sendText(res, 500, 'Internal Server Error');
    }
  }
}

async function handleSaveData(req, res) {
  let rawBody;
  try {
    rawBody = await readBody(req, MAX_DATA_BODY_BYTES);
  } catch (err) {
    if (err.statusCode === 413) {
      return sendJson(res, 413, { ok: false, errors: ['Du lieu vuot qua gioi han 2 MB.'] });
    }
    return sendJson(res, 400, { ok: false, errors: ['Khong doc duoc du lieu gui len.'] });
  }

  let parsed;
  try {
    parsed = JSON.parse(rawBody);
  } catch (err) {
    return sendJson(res, 400, { ok: false, errors: [`JSON khong hop le: ${err.message}`] });
  }

  const errors = validateData(parsed);
  if (errors.length > 0) {
    return sendJson(res, 400, { ok: false, errors });
  }

  try {
    const backupName = createBackupAndPrune();
    const outDir = path.dirname(DATA_FILE);
    fs.mkdirSync(outDir, { recursive: true });

    const serialized = JSON.stringify(parsed, null, 2) + '\n';
    const tmpFile = path.join(outDir, `.data.json.tmp.${process.pid}.${Date.now()}`);
    fs.writeFileSync(tmpFile, serialized, { encoding: 'utf8' });

    const verifyRaw = fs.readFileSync(tmpFile, 'utf8');
    JSON.parse(verifyRaw);

    fs.renameSync(tmpFile, DATA_FILE);
    return sendJson(res, 200, { ok: true, backup: backupName });
  } catch (err) {
    return sendJson(res, 500, { ok: false, errors: [`Loi khi luu file: ${err.message}`] });
  }
}

async function handleUploadImage(req, res) {
  let rawBody;
  try {
    rawBody = await readBody(req, MAX_UPLOAD_BODY_BYTES);
  } catch (err) {
    if (err.statusCode === 413) {
      return sendJson(res, 413, { ok: false, error: 'Anh vuot qua gioi han 15 MB.' });
    }
    return sendJson(res, 400, { ok: false, error: 'Khong doc duoc du lieu anh.' });
  }

  let payload;
  try {
    payload = JSON.parse(rawBody);
  } catch {
    return sendJson(res, 400, { ok: false, error: 'JSON khong hop le.' });
  }

  const rawName = typeof payload?.name === 'string' ? path.basename(payload.name.trim()) : '';
  const rawBase64 = typeof payload?.dataBase64 === 'string' ? payload.dataBase64.trim() : '';
  if (!rawName || !rawBase64) {
    return sendJson(res, 400, { ok: false, error: 'Thieu ten file hoac du lieu anh.' });
  }

  const rawExt = path.extname(rawName).toLowerCase();
  const allowedExts = ['.jpg', '.jpeg', '.png', '.webp', '.jfif'];
  if (!allowedExts.includes(rawExt)) {
    return sendJson(res, 400, {
      ok: false,
      error: `Chi ho tro anh .jpg, .jpeg, .png, .webp, .jfif (khong ho tro "${rawExt || 'khong duoi'}").`,
    });
  }

  const cleanedBase64 = rawBase64.replace(/^data:image\/[^;]+;base64,/i, '');
  let buf;
  try {
    buf = Buffer.from(cleanedBase64, 'base64');
  } catch {
    return sendJson(res, 400, { ok: false, error: 'Du lieu base64 khong hop le.' });
  }

  if (!buf.length || !verifyImageMagic(rawExt, buf)) {
    return sendJson(res, 400, {
      ok: false,
      error: 'Noi dung file khong khop dinh dang anh (sai chu ky file).',
    });
  }

  const saveExt = rawExt === '.jfif' ? '.jpg' : rawExt;
  const basePart = rawName.slice(0, rawName.length - rawExt.length);
  const cleanBase = normalizeImageBaseName(basePart);

  fs.mkdirSync(IMAGES_DIR, { recursive: true });
  let finalName = `${cleanBase}${saveExt}`;
  let targetPath = path.join(IMAGES_DIR, finalName);
  let counter = 2;
  while (fs.existsSync(targetPath)) {
    finalName = `${cleanBase}-${counter}${saveExt}`;
    targetPath = path.join(IMAGES_DIR, finalName);
    counter++;
  }

  try {
    fs.writeFileSync(targetPath, buf);
    const sizeKB = Math.round(buf.length / 1024);
    return sendJson(res, 200, {
      ok: true,
      path: `./images/${finalName}`,
      sizeKB,
    });
  } catch (err) {
    return sendJson(res, 500, { ok: false, error: `Loi khi luu anh: ${err.message}` });
  }
}

let isPublishing = false;

function runGit(args) {
  return new Promise((resolve, reject) => {
    execFile(
      'git',
      args,
      { cwd: ROOT_DIR, windowsHide: true, timeout: 60000, maxBuffer: 4 * 1024 * 1024 },
      (err, stdout, stderr) => {
        if (err) {
          const detail = (stderr || stdout || err.message || '').trim();
          const wrapped = new Error(detail);
          wrapped.code = err.code;
          return reject(wrapped);
        }
        resolve({ stdout: (stdout || '').trim(), stderr: (stderr || '').trim() });
      }
    );
  });
}

function formatCommitTimestamp(date) {
  const pad = (n) => String(n).padStart(2, '0');
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())} ${pad(date.getHours())}:${pad(date.getMinutes())}:${pad(date.getSeconds())}`;
}

async function handlePublish(req, res) {
  if (isPublishing) {
    return sendJson(res, 409, {
      ok: false,
      error: 'Đang có tiến trình đăng lên web, vui lòng đợi xong.',
    });
  }

  isPublishing = true;
  try {
    try {
      await runGit(['--version']);
    } catch {
      return sendJson(res, 500, {
        ok: false,
        error: 'Máy chưa cài Git. Hãy tải Git for Windows tại https://git-scm.com/download/win rồi thử lại.',
      });
    }

    const { stdout: branch } = await runGit(['rev-parse', '--abbrev-ref', 'HEAD']);
    if (branch.toLowerCase() !== 'main') {
      return sendJson(res, 400, {
        ok: false,
        error: `Đang ở nhánh "${branch}", không phải main. Website chỉ cập nhật từ nhánh main.`,
      });
    }

    let parsedData;
    try {
      parsedData = JSON.parse(fs.readFileSync(DATA_FILE, 'utf8'));
    } catch (err) {
      return sendJson(res, 400, {
        ok: false,
        error: `Không đọc được public/data.json: ${err.message}`,
      });
    }
    const validationErrors = validateData(parsedData);
    if (validationErrors.length > 0) {
      return sendJson(res, 400, {
        ok: false,
        error: 'Dữ liệu public/data.json chưa hợp lệ.',
        errors: validationErrors,
      });
    }

    const { stdout: publicStatus } = await runGit(['status', '--short', '--', 'public']);
    let aheadCount = 0;
    try {
      const { stdout: aheadOut } = await runGit(['rev-list', '--count', '@{u}..HEAD']);
      aheadCount = Number(aheadOut) || 0;
    } catch {
      aheadCount = 0;
    }

    if (!publicStatus && aheadCount === 0) {
      return sendJson(res, 200, {
        ok: true,
        nothingToPublish: true,
        message: 'Không có thay đổi mới nào để đăng lên web.',
      });
    }

    if (publicStatus) {
      await runGit(['add', 'public']);
      const msg = `Cap nhat du lieu ${formatCommitTimestamp(new Date())}`;
      try {
        await runGit(['commit', '-m', msg]);
      } catch (err) {
        return sendJson(res, 500, {
          ok: false,
          error: `Lỗi khi tạo commit (kiểm tra git user.name / user.email): ${err.message}`,
        });
      }
    }

    try {
      await runGit(['pull', '--rebase']);
    } catch (err) {
      return sendJson(res, 500, {
        ok: false,
        error: `Lỗi khi đồng bộ từ GitHub (git pull --rebase): ${err.message}`,
      });
    }

    try {
      await runGit(['push']);
    } catch (err) {
      return sendJson(res, 500, {
        ok: false,
        error: `Lỗi khi đẩy lên GitHub (git push). Hãy kiểm tra mạng hoặc đăng nhập GitHub rồi thử lại. Chi tiết: ${err.message}`,
      });
    }

    return sendJson(res, 200, {
      ok: true,
      url: 'https://tungvu0827.github.io/GhienCauLong/',
      message: 'Đã đăng lên web thành công! Đợi 1–2 phút rồi mở web kiểm tra.',
    });
  } catch (err) {
    return sendJson(res, 500, {
      ok: false,
      error: `Lỗi khi đăng lên web: ${err.message}`,
    });
  } finally {
    isPublishing = false;
  }
}

const server = http.createServer(async (req, res) => {
  const rawUrl = req.url || '/';
  const rawPath = rawUrl.split('?')[0];

  if (rawPath.startsWith('/api/')) {
    if (!isAllowedApiRequest(req)) {
      return sendJson(res, 403, { ok: false, error: 'Forbidden' });
    }
    if (req.method === 'GET' && rawPath === '/api/ping') {
      return sendJson(res, 200, { ok: true, app: 'gcl-admin' });
    }
    if (req.method === 'POST' && rawPath === '/api/save-data') {
      return handleSaveData(req, res);
    }
    if (req.method === 'POST' && rawPath === '/api/upload-image') {
      return handleUploadImage(req, res);
    }
    if (req.method === 'POST' && rawPath === '/api/publish') {
      return handlePublish(req, res);
    }
    return sendJson(res, 404, { ok: false, error: 'API Not Found' });
  }

  if (req.method !== 'GET' && req.method !== 'HEAD') {
    return sendText(res, 405, 'Method Not Allowed');
  }

  let decodedPath;
  try {
    decodedPath = decodeURIComponent(rawPath);
  } catch {
    return sendText(res, 400, 'Bad Request');
  }

  if (
    rawPath.includes('..') ||
    decodedPath.includes('..') ||
    decodedPath.includes('\\') ||
    decodedPath.includes('\0')
  ) {
    return sendText(res, 403, 'Forbidden');
  }

  if (decodedPath === '/' || decodedPath === '/index.html') {
    return serveFile(res, INDEX_FILE);
  }

  if (decodedPath === '/data.json') {
    return serveFile(res, DATA_FILE);
  }

  if (decodedPath.startsWith('/images/')) {
    const relImg = decodedPath.slice('/images/'.length);
    const candidateInOverride = path.resolve(IMAGES_DIR, relImg);
    if (isPathInside(IMAGES_DIR, candidateInOverride) && fs.existsSync(candidateInOverride) && fs.statSync(candidateInOverride).isFile()) {
      return serveFile(res, candidateInOverride);
    }
    if (IMAGES_DIR !== PUBLIC_IMAGES_DIR) {
      const candidateInPublic = path.resolve(PUBLIC_IMAGES_DIR, relImg);
      if (isPathInside(PUBLIC_IMAGES_DIR, candidateInPublic) && fs.existsSync(candidateInPublic) && fs.statSync(candidateInPublic).isFile()) {
        return serveFile(res, candidateInPublic);
      }
    }
    return sendText(res, 404, 'Not Found');
  }

  const candidate = path.resolve(PUBLIC_DIR, decodedPath.replace(/^\/+/, ''));
  if (!isPathInside(PUBLIC_DIR, candidate)) {
    return sendText(res, 403, 'Forbidden');
  }
  if (!fs.existsSync(candidate) || !fs.statSync(candidate).isFile()) {
    return sendText(res, 404, 'Not Found');
  }
  return serveFile(res, candidate);
});

function openAdminBrowser() {
  if (process.platform === 'win32' && !process.env.GCL_NO_BROWSER) {
    exec(`start "" "http://127.0.0.1:${PORT}/#quantri-gcl82"`);
  }
}

server.on('error', (err) => {
  if (err.code === 'EADDRINUSE') {
    const pingReq = http.get(
      {
        hostname: HOST,
        port: PORT,
        path: '/api/ping',
        headers: { Host: `${HOST}:${PORT}` },
        timeout: 2000,
      },
      (pingRes) => {
        let body = '';
        pingRes.on('data', (c) => (body += c));
        pingRes.on('end', () => {
          try {
            const parsed = JSON.parse(body);
            if (parsed && parsed.ok === true && parsed.app === 'gcl-admin') {
              console.log(`Quan tri GCL dang chay tai http://127.0.0.1:${PORT}/#quantri-gcl82`);
              openAdminBrowser();
              process.exit(0);
              return;
            }
          } catch {}
          console.error(
            `Cong ${PORT} dang bi chuong trinh khac dung. Dat bien GCL_PORT khac hoac tat chuong trinh do.`
          );
          process.exit(1);
        });
      }
    );
    pingReq.on('error', () => {
      console.error(
        `Cong ${PORT} dang bi chuong trinh khac dung. Dat bien GCL_PORT khac hoac tat chuong trinh do.`
      );
      process.exit(1);
    });
    return;
  }
  console.error('Loi server:', err);
  process.exit(1);
});

server.listen(PORT, HOST, () => {
  console.log(`Quan tri GCL dang chay tai http://127.0.0.1:${PORT}/#quantri-gcl82`);
  console.log('Dong cua so nay de tat.');
  openAdminBrowser();
});
