import http from 'node:http';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT_DIR = path.resolve(__dirname, '..');

const PORT = 5299;
const HOST = '127.0.0.1';

function requestRaw({ method = 'GET', reqPath = '/', headers = {}, body = null }) {
  return new Promise((resolve, reject) => {
    const finalHeaders = {
      Host: `${HOST}:${PORT}`,
      ...headers,
    };
    const bodyBuf = body !== null ? Buffer.from(body, 'utf8') : null;
    if (bodyBuf) {
      finalHeaders['Content-Length'] = bodyBuf.length;
    }

    const req = http.request(
      {
        hostname: HOST,
        port: PORT,
        method,
        path: reqPath,
        headers: finalHeaders,
      },
      (res) => {
        const chunks = [];
        res.on('data', (c) => chunks.push(c));
        res.on('end', () => {
          const buf = Buffer.concat(chunks);
          resolve({
            status: res.statusCode,
            headers: res.headers,
            text: buf.toString('utf8'),
            buf,
          });
        });
      }
    );
    req.on('error', reject);
    if (bodyBuf) req.write(bodyBuf);
    req.end();
  });
}

async function waitForServer(timeoutMs = 5000) {
  const start = Date.now();
  while (Date.now() - start < timeoutMs) {
    try {
      const res = await requestRaw({ reqPath: '/api/ping' });
      if (res.status === 200) return;
    } catch {}
    await new Promise((r) => setTimeout(r, 100));
  }
  throw new Error('Server did not start within timeout');
}

const results = [];
function record(id, ok, detail) {
  results.push({ id, ok, detail });
  console.log(`${ok ? 'PASS' : 'FAIL'} ${id}: ${detail}`);
}

const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'gcl-admin-test-'));
const tmpDataFile = path.join(tmpDir, 'data.json');
const tmpImagesDir = path.join(tmpDir, 'images');
const tmpBackupDir = path.join(tmpDir, 'backup');
fs.mkdirSync(tmpImagesDir, { recursive: true });
fs.copyFileSync(path.join(ROOT_DIR, 'public', 'data.json'), tmpDataFile);

const serverProc = spawn(process.execPath, [path.join(ROOT_DIR, 'admin-server.mjs')], {
  cwd: ROOT_DIR,
  env: {
    ...process.env,
    GCL_PORT: String(PORT),
    GCL_DATA_FILE: tmpDataFile,
    GCL_IMAGES_DIR: tmpImagesDir,
    GCL_BACKUP_DIR: tmpBackupDir,
    GCL_NO_BROWSER: '1',
  },
  stdio: ['ignore', 'pipe', 'pipe'],
});

let serverStderr = '';
serverProc.stderr.on('data', (d) => (serverStderr += d.toString()));

try {
  await waitForServer();

  // T1: GET /api/ping
  {
    const res = await requestRaw({ reqPath: '/api/ping' });
    let parsed = null;
    try {
      parsed = JSON.parse(res.text);
    } catch {}
    const ok = res.status === 200 && parsed?.ok === true && parsed?.app === 'gcl-admin';
    record('T1', ok, `status=${res.status}, body=${res.text}`);
  }

  // T2: Static serving + path traversal protection
  {
    const homeRes = await requestRaw({ reqPath: '/' });
    const dataRes = await requestRaw({ reqPath: '/data.json' });
    const realImages = fs.readdirSync(path.join(ROOT_DIR, 'public', 'images'));
    const sampleImg = realImages.find((f) => /\.(jpg|jpeg|png|webp|jfif)$/i.test(f));
    const imgRes = await requestRaw({ reqPath: `/images/${encodeURIComponent(sampleImg)}` });
    const trav1 = await requestRaw({ reqPath: '/../package.json' });
    const trav2 = await requestRaw({ reqPath: '/%2e%2e/package.json' });

    const tmpDataRaw = fs.readFileSync(tmpDataFile, 'utf8');
    const okHome = homeRes.status === 200 && homeRes.text.includes('<title>');
    const okData = dataRes.status === 200 && dataRes.text === tmpDataRaw;
    const okImg = imgRes.status === 200 && imgRes.buf.length > 0;
    const okTrav1 = trav1.status === 403 || trav1.status === 404;
    const okTrav2 = trav2.status === 403 || trav2.status === 404;
    record(
      'T2',
      okHome && okData && okImg && okTrav1 && okTrav2,
      `home=${homeRes.status}, dataMatch=${okData}, img(${sampleImg})=${imgRes.status}, trav1=${trav1.status}, trav2=${trav2.status}`
    );
  }

  // T3: POST /api/save-data valid
  {
    const validData = JSON.parse(fs.readFileSync(tmpDataFile, 'utf8'));
    const origName = validData.athletes[0].name;
    const testName = origName + ' TEST';
    validData.athletes[0].name = testName;

    const res = await requestRaw({
      method: 'POST',
      reqPath: '/api/save-data',
      headers: {
        'Content-Type': 'application/json',
        Origin: `http://${HOST}:${PORT}`,
      },
      body: JSON.stringify(validData),
    });

    const saved = JSON.parse(fs.readFileSync(tmpDataFile, 'utf8'));
    const backups = fs.existsSync(tmpBackupDir) ? fs.readdirSync(tmpBackupDir) : [];
    const ok =
      res.status === 200 &&
      saved.athletes[0].name === testName &&
      backups.length === 1;
    record(
      'T3',
      ok,
      `status=${res.status}, updatedName="${saved.athletes[0].name}", backupsCount=${backups.length}`
    );
  }

  // T4: POST /api/save-data invalid {}
  {
    const beforeBytes = fs.readFileSync(tmpDataFile);
    const res = await requestRaw({
      method: 'POST',
      reqPath: '/api/save-data',
      headers: {
        'Content-Type': 'application/json',
        Origin: `http://${HOST}:${PORT}`,
      },
      body: JSON.stringify({}),
    });
    const afterBytes = fs.readFileSync(tmpDataFile);
    const unchanged = Buffer.compare(beforeBytes, afterBytes) === 0;
    record('T4', res.status === 400 && unchanged, `status=${res.status}, fileUnchanged=${unchanged}`);
  }

  // T5: CSRF / Content-Type / Origin checks
  {
    const resCt = await requestRaw({
      method: 'POST',
      reqPath: '/api/save-data',
      headers: { 'Content-Type': 'text/plain' },
      body: '{}',
    });
    const resOrigin = await requestRaw({
      method: 'POST',
      reqPath: '/api/save-data',
      headers: {
        'Content-Type': 'application/json',
        Origin: 'http://evil.example',
      },
      body: '{}',
    });
    record(
      'T5',
      resCt.status === 403 && resOrigin.status === 403,
      `text/plain=${resCt.status}, evilOrigin=${resOrigin.status}`
    );
  }

  // T6: POST /api/upload-image
  {
    const tinyJpeg = Buffer.from([
      0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10, 0x4a, 0x46, 0x49, 0x46, 0x00, 0x01,
      0x01, 0x00, 0x00, 0x01, 0x00, 0x01, 0x00, 0x00, 0xff, 0xd9,
    ]);
    const b64Jpeg = `data:image/jpeg;base64,${tinyJpeg.toString('base64')}`;

    const up1 = await requestRaw({
      method: 'POST',
      reqPath: '/api/upload-image',
      headers: {
        'Content-Type': 'application/json',
        Origin: `http://${HOST}:${PORT}`,
      },
      body: JSON.stringify({ name: 'Ảnh Thử.jfif', dataBase64: b64Jpeg }),
    });
    const j1 = JSON.parse(up1.text);

    const up2 = await requestRaw({
      method: 'POST',
      reqPath: '/api/upload-image',
      headers: {
        'Content-Type': 'application/json',
        Origin: `http://${HOST}:${PORT}`,
      },
      body: JSON.stringify({ name: 'Ảnh Thử.jfif', dataBase64: b64Jpeg }),
    });
    const j2 = JSON.parse(up2.text);

    const upTxt = await requestRaw({
      method: 'POST',
      reqPath: '/api/upload-image',
      headers: {
        'Content-Type': 'application/json',
        Origin: `http://${HOST}:${PORT}`,
      },
      body: JSON.stringify({
        name: 'hack.txt',
        dataBase64: Buffer.from('hello').toString('base64'),
      }),
    });

    const upFakePng = await requestRaw({
      method: 'POST',
      reqPath: '/api/upload-image',
      headers: {
        'Content-Type': 'application/json',
        Origin: `http://${HOST}:${PORT}`,
      },
      body: JSON.stringify({
        name: 'fake.png',
        dataBase64: Buffer.from('not a png file').toString('base64'),
      }),
    });

    const ok =
      up1.status === 200 &&
      j1.path === './images/anh-thu.jpg' &&
      up2.status === 200 &&
      j2.path === './images/anh-thu-2.jpg' &&
      upTxt.status === 400 &&
      upFakePng.status === 400;

    record(
      'T6',
      ok,
      `up1=${up1.status}(${j1.path}), up2=${up2.status}(${j2.path}), txt=${upTxt.status}, fakePng=${upFakePng.status}`
    );
  }
} catch (err) {
  console.error('Test harness error:', err, serverStderr);
  process.exitCode = 1;
} finally {
  serverProc.kill();
  await new Promise((r) => setTimeout(r, 150));
  try {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  } catch {}
}

const failed = results.filter((r) => !r.ok);
if (failed.length > 0 || results.length < 6) {
  process.exit(1);
}
