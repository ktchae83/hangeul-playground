import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { chromium } from '@playwright/test';

const BASE_PATH = '/hangeul-playground/';
const DIST_DIR = path.resolve(import.meta.dirname, '..', 'dist');

const MIME_TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.ico': 'image/x-icon',
  '.woff': 'font/woff',
  '.woff2': 'font/woff2',
  '.wav': 'audio/wav',
  '.mp3': 'audio/mpeg',
};

if (!fs.existsSync(path.join(DIST_DIR, 'index.html'))) {
  console.error(`[smoke-dist] ERROR: dist/index.html 이 없습니다. 먼저 npm run build 를 실행하세요.`);
  process.exit(1);
}

const server = http.createServer((req, res) => {
  const reqUrl = new URL(req.url || '/', 'http://127.0.0.1');
  const pathname = decodeURIComponent(reqUrl.pathname);

  if (pathname === '/favicon.ico') {
    res.writeHead(204);
    res.end();
    return;
  }

  if (!pathname.startsWith(BASE_PATH)) {
    res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
    res.end(`Subpath mismatch: expected prefix ${BASE_PATH}, got ${pathname}`);
    return;
  }

  const relPath = pathname.slice(BASE_PATH.length) || 'index.html';
  const resolved = path.resolve(DIST_DIR, relPath);
  if (!resolved.startsWith(DIST_DIR)) {
    res.writeHead(403);
    res.end('Forbidden');
    return;
  }

  let targetFile = resolved;
  if (fs.existsSync(targetFile) && fs.statSync(targetFile).isDirectory()) {
    targetFile = path.join(targetFile, 'index.html');
  }

  if (!fs.existsSync(targetFile) || !fs.statSync(targetFile).isFile()) {
    res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
    res.end(`Not Found: ${pathname}`);
    return;
  }

  const ext = path.extname(targetFile).toLowerCase();
  res.writeHead(200, { 'Content-Type': MIME_TYPES[ext] || 'application/octet-stream' });
  fs.createReadStream(targetFile).pipe(res);
});

await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
const address = server.address();
const port = typeof address === 'object' && address ? address.port : 0;
const targetUrl = `http://127.0.0.1:${port}${BASE_PATH}`;

let browser;
try {
  browser = await chromium.launch({ headless: true });
  const page = await browser.newPage({ viewport: { width: 1280, height: 800 } });

  const pageErrors = [];
  const badResponses = [];
  page.on('pageerror', (err) => pageErrors.push(err.message));
  page.on('response', (resp) => {
    if (resp.status() >= 400) {
      badResponses.push(`${resp.status()} ${resp.url()}`);
    }
  });

  const mainResp = await page.goto(targetUrl, { waitUntil: 'networkidle', timeout: 20_000 });
  if (!mainResp || mainResp.status() !== 200) {
    throw new Error(`메인 페이지 응답 비정상: ${mainResp ? mainResp.status() : 'no response'}`);
  }

  await page.getByRole('heading', { name: '한글 놀이터' }).waitFor({ state: 'visible', timeout: 10_000 });
  const consonantCount = await page.locator('.consonant-tile').count();
  const vowelCount = await page.locator('.vowel-tile').count();
  const resultChar = (await page.locator('.result-char').textContent())?.trim();

  if (consonantCount !== 5 || vowelCount !== 4 || resultChar !== '가') {
    throw new Error(
      `초기 렌더링 상태 불일치 (자음=${consonantCount}, 모음=${vowelCount}, 글자=${resultChar})`
    );
  }
  await page.locator('.drawing-canvas').waitFor({ state: 'visible', timeout: 5_000 });

  if (badResponses.length > 0) {
    throw new Error(`정적 리소스 로드 실패 감지:\n${badResponses.join('\n')}`);
  }
  if (pageErrors.length > 0) {
    throw new Error(`런타임 페이지 오류 감지:\n${pageErrors.join('\n')}`);
  }

  console.log(`[smoke-dist] PASS: ${targetUrl} (에셋 오류 0건, 런타임 예외 0건, 초기 화면 정상)`);
} finally {
  if (browser) await browser.close();
  await new Promise((resolve) => server.close(resolve));
}
