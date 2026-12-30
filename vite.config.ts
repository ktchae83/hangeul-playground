import { createHash } from 'node:crypto';
import { execFile } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import react from '@vitejs/plugin-react';
import { defineConfig, type Plugin } from 'vite';

function koreanTtsPlugin(): Plugin {
  const cacheDir = '/tmp/hangeul-tts-cache';
  fs.mkdirSync(cacheDir, { recursive: true, mode: 0o700 });

  return {
    name: 'korean-tts-middleware',
    configureServer(server) {
      server.middlewares.use('/api/tts', (req, res) => {
        if (req.method !== 'GET' && req.method !== 'HEAD') {
          res.statusCode = 405;
          res.setHeader('Allow', 'GET, HEAD');
          res.end('Method Not Allowed');
          return;
        }

        const url = new URL(req.url || '/', 'http://localhost');
        const text = [...(url.searchParams.get('text') || '')]
          .filter((ch) => {
            const code = ch.charCodeAt(0);
            return code >= 0x20 && code !== 0x7f;
          })
          .join('')
          .trim()
          .slice(0, 60);
        if (!text) {
          res.statusCode = 400;
          res.end('Missing text');
          return;
        }

        const hash = createHash('md5').update(text).digest('hex');
        const wavPath = path.join(cacheDir, `${hash}.wav`);

        const sendWav = () => {
          fs.readFile(wavPath, (err, data) => {
            if (err) {
              res.statusCode = 500;
              res.end('TTS read error');
              return;
            }
            res.setHeader('Content-Type', 'audio/wav');
            res.setHeader('Cache-Control', 'public, max-age=86400');
            res.end(data);
          });
        };

        if (fs.existsSync(wavPath)) {
          sendWav();
          return;
        }

        execFile(
          'say',
          [
            '-v',
            'Yuna',
            '-r',
            '155',
            '--file-format=WAVE',
            '--data-format=LEI16@22050',
            '-o',
            wavPath,
            '--',
            text,
          ],
          (err) => {
            if (err) {
              res.statusCode = 500;
              res.end('TTS generation failed');
              return;
            }
            sendWav();
          }
        );
      });
    },
  };
}

// https://vite.dev/config/
export default defineConfig({
  base: '/hangeul-playground/',
  plugins: [react(), koreanTtsPlugin()],
  build: {
    // 아이들이 자주 쓰는 구형 아이패드(iPadOS 14~16)·구형 갤럭시 브라우저까지 문법 호환
    target: ['es2020', 'chrome87', 'edge88', 'firefox78', 'safari14'],
  },
});
