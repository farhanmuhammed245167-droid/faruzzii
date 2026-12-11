import 'dotenv/config';
import express from 'express';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { GoogleGenAI, Type } from '@google/genai';
import zlib from 'zlib';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT) || 3000;
const isProd = process.env.NODE_ENV === 'production' || Boolean(process.env.K_SERVICE);

const CRC32_TABLE = (() => {
  const table = new Uint32Array(256);
  for (let i = 0; i < 256; i++) {
    let c = i;
    for (let k = 0; k < 8; k++) {
      c = (c & 1) !== 0 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    }
    table[i] = c >>> 0;
  }
  return table;
})();

function crc32(buf: Buffer): number {
  let crc = 0xffffffff;
  for (let i = 0; i < buf.length; i++) {
    crc = CRC32_TABLE[(crc ^ buf[i]) & 0xff] ^ (crc >>> 8);
  }
  return (crc ^ 0xffffffff) >>> 0;
}

function toDosTimeDate(mtime: Date): { time: number; date: number } {
  const year = Math.max(1980, mtime.getFullYear());
  const time =
    ((mtime.getHours() & 0x1f) << 11) |
    ((mtime.getMinutes() & 0x3f) << 5) |
    ((mtime.getSeconds() >> 1) & 0x1f);
  const date =
    (((year - 1980) & 0x7f) << 9) |
    (((mtime.getMonth() + 1) & 0x0f) << 5) |
    (mtime.getDate() & 0x1f);
  return { time, date };
}

const ZIP_IGNORED_DIRS = new Set([
  'node_modules',
  'dist',
  '.git',
  '.aistudio',
  'tmp',
]);

const ZIP_IGNORED_REL_PATHS = new Set([
  'public/assets/aistudio',
  '.env',
  '.env.local',
  '.DS_Store',
]);

function collectProjectFiles(rootDir: string, relBase = ''): Array<{ relPath: string; fullPath: string }> {
  const dirPath = relBase ? path.join(rootDir, relBase) : rootDir;
  const entries = fs.readdirSync(dirPath, { withFileTypes: true });
  const results: Array<{ relPath: string; fullPath: string }> = [];

  for (const entry of entries) {
    const relPath = relBase ? `${relBase}/${entry.name}` : entry.name;
    if (ZIP_IGNORED_REL_PATHS.has(relPath) || entry.name.startsWith('.env.')) {
      continue;
    }
    if (entry.isDirectory()) {
      if (ZIP_IGNORED_DIRS.has(entry.name)) continue;
      results.push(...collectProjectFiles(rootDir, relPath));
    } else if (entry.isFile()) {
      results.push({ relPath, fullPath: path.join(rootDir, relPath) });
    }
  }
  return results;
}

export function buildProjectZipBuffer(rootDir: string): Buffer {
  const files = collectProjectFiles(rootDir);
  const localParts: Buffer[] = [];
  const centralParts: Buffer[] = [];
  let offset = 0;

  for (const file of files) {
    const raw = fs.readFileSync(file.fullPath);
    const stat = fs.statSync(file.fullPath);
    const { time, date } = toDosTimeDate(stat.mtime);
    const checksum = crc32(raw);

    const compressed = zlib.deflateRawSync(raw, { level: 6 });
    const useDeflate = compressed.length < raw.length;
    const payload = useDeflate ? compressed : raw;
    const method = useDeflate ? 8 : 0;

    const nameBuf = Buffer.from(`cine-flow-app/${file.relPath}`, 'utf8');

    const localHeader = Buffer.alloc(30);
    localHeader.writeUInt32LE(0x04034b50, 0);
    localHeader.writeUInt16LE(20, 4);
    localHeader.writeUInt16LE(0x0800, 6);
    localHeader.writeUInt16LE(method, 8);
    localHeader.writeUInt16LE(time, 10);
    localHeader.writeUInt16LE(date, 12);
    localHeader.writeUInt32LE(checksum, 14);
    localHeader.writeUInt32LE(payload.length, 18);
    localHeader.writeUInt32LE(raw.length, 22);
    localHeader.writeUInt16LE(nameBuf.length, 26);
    localHeader.writeUInt16LE(0, 28);

    localParts.push(localHeader, nameBuf, payload);

    const centralHeader = Buffer.alloc(46);
    centralHeader.writeUInt32LE(0x02014b50, 0);
    centralHeader.writeUInt16LE(20, 4);
    centralHeader.writeUInt16LE(20, 6);
    centralHeader.writeUInt16LE(0x0800, 8);
    centralHeader.writeUInt16LE(method, 10);
    centralHeader.writeUInt16LE(time, 12);
    centralHeader.writeUInt16LE(date, 14);
    centralHeader.writeUInt32LE(checksum, 16);
    centralHeader.writeUInt32LE(payload.length, 20);
    centralHeader.writeUInt32LE(raw.length, 24);
    centralHeader.writeUInt16LE(nameBuf.length, 28);
    centralHeader.writeUInt16LE(0, 30);
    centralHeader.writeUInt16LE(0, 32);
    centralHeader.writeUInt16LE(0, 34);
    centralHeader.writeUInt16LE(0, 36);
    centralHeader.writeUInt32LE(0, 38);
    centralHeader.writeUInt32LE(offset, 42);

    centralParts.push(centralHeader, nameBuf);
    offset += localHeader.length + nameBuf.length + payload.length;
  }

  const centralDir = Buffer.concat(centralParts);
  const endRecord = Buffer.alloc(22);
  endRecord.writeUInt32LE(0x06054b50, 0);
  endRecord.writeUInt16LE(0, 4);
  endRecord.writeUInt16LE(0, 6);
  endRecord.writeUInt16LE(files.length, 8);
  endRecord.writeUInt16LE(files.length, 10);
  endRecord.writeUInt32LE(centralDir.length, 12);
  endRecord.writeUInt32LE(offset, 16);
  endRecord.writeUInt16LE(0, 20);

  return Buffer.concat([...localParts, centralDir, endRecord]);
}

function getAi(): GoogleGenAI {
  return new GoogleGenAI({
    apiKey: process.env.GEMINI_API_KEY,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
}

function getTtsAi(): GoogleGenAI {
  return new GoogleGenAI({
    apiKey: process.env.GEMINI_API_KEY,
    apiVersion: 'v1beta',
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
}

function extractApiError(err: unknown): { status: number; message: string } {
  const msg = err instanceof Error ? err.message : String(err);
  if (msg.includes('API_KEY_INVALID') || msg.includes('PERMISSION_DENIED')) {
    return {
      status: 403,
      message: 'Gemini API key is missing or invalid. Please configure GEMINI_API_KEY in Settings > Secrets.',
    };
  }
  if (msg.includes('RESOURCE_EXHAUSTED') || msg.includes('429')) {
    return {
      status: 429,
      message: 'Rate limit reached on Gemini API. Please wait a moment and try again.',
    };
  }
  return { status: 500, message: msg || 'Server error while calling Gemini.' };
}

async function startServer() {
  const app = express();
  app.use(express.json({ limit: '25mb' }));

  app.get('/api/health', (_req, res) => {
    res.status(200).json({ ok: true });
  });

  app.get('/api/download-project', (_req, res) => {
    try {
      const zipBuffer = buildProjectZipBuffer(__dirname);
      res.setHeader('Content-Type', 'application/zip');
      res.setHeader('Content-Disposition', 'attachment; filename="cine-flow-app.zip"');
      res.setHeader('Content-Length', String(zipBuffer.length));
      res.status(200).send(zipBuffer);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Failed to build project ZIP archive.';
      res.status(500).json({ error: msg });
    }
  });

  // AI Voiceover & Narration (Gemini 3.8 Flash Lite TTS -> complete WAV)
  app.post('/api/shorts/voiceover', async (req, res) => {
    try {
      const { script, voiceName = 'Kore', style = 'Engaging, clear YouTube Shorts narrator' } =
        req.body || {};

      if (!script || typeof script !== 'string' || !script.trim()) {
        res.status(400).json({ error: 'Voiceover script is required.' });
        return;
      }

      if (!process.env.GEMINI_API_KEY) {
        res.status(503).json({
          error: 'GEMINI_API_KEY is not configured. Add it in Settings > Secrets to generate AI voiceovers.',
        });
        return;
      }

      const allowedVoices = ['Puck', 'Charon', 'Kore', 'Fenrir', 'Zephyr'];
      const chosenVoice = allowedVoices.includes(voiceName) ? voiceName : 'Kore';

      const response = await getTtsAi().models.generateContent({
        model: 'gemini-3.8-flash-lite-tts',
        contents: [
          {
            role: 'user',
            parts: [
              {
                text: script.trim().slice(0, 1800),
                speechMetadata: {
                  style: String(style).slice(0, 140),
                },
              },
            ],
          },
        ],
        config: {
          responseModalities: ['AUDIO'],
          speechConfig: {
            voiceConfig: {
              prebuiltVoiceConfig: { voiceName: chosenVoice },
            },
          },
        },
      });

      const base64Audio =
        response.candidates?.[0]?.content?.parts?.[0]?.inlineData?.data;

      if (!base64Audio) {
        res.status(502).json({ error: 'No audio returned from TTS model.' });
        return;
      }

      res.json({
        audioBase64: base64Audio,
        mimeType: 'audio/wav',
        voiceName: chosenVoice,
      });
    } catch (err) {
      const { status, message } = extractApiError(err);
      res.status(status).json({ error: message });
    }
  });

  // Generate timed Malayalam / English / Bilingual YouTube Shorts captions & script
  app.post('/api/shorts/captions', async (req, res) => {
    try {
      const { topicOrScript, language = 'bilingual', targetDuration = 30 } = req.body || {};
      if (!topicOrScript || typeof topicOrScript !== 'string' || !topicOrScript.trim()) {
        res.status(400).json({ error: 'Please provide a script or topic.' });
        return;
      }

      if (!process.env.GEMINI_API_KEY) {
        res.status(503).json({
          error: 'GEMINI_API_KEY is not configured. Add it in Settings > Secrets to generate AI captions.',
        });
        return;
      }

      const langInstruction =
        language === 'malayalam'
          ? 'Write all captions in natural, conversational Malayalam script (മലയാളം).'
          : language === 'bilingual'
          ? 'For each caption segment, write concise English on line 1 and natural Malayalam script (മലയാളം) on line 2 separated by a newline.'
          : 'Write all captions in punchy, engaging English.';

      const response = await getAi().models.generateContent({
        model: 'gemini-4-hydrogen',
        contents: `Create timed YouTube Shorts captions and a cohesive narration script for a ${targetDuration}-second vertical video based on:\n"${topicOrScript.trim()}"\n\n${langInstruction}\nKeep each caption short (3-8 words per line) so it reads cleanly on a 9:16 mobile screen. Ensure startTime + duration fits within ${targetDuration} seconds.`,
        config: {
          systemInstruction:
            'You are a YouTube Shorts scriptwriter and caption timer. Output crisp, hook-driven short-form captions.',
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              narrationScript: {
                type: Type.STRING,
                description: 'Full continuous spoken narration script matching the captions.',
              },
              captions: {
                type: Type.ARRAY,
                items: {
                  type: Type.OBJECT,
                  properties: {
                    text: { type: Type.STRING },
                    startTime: { type: Type.NUMBER },
                    duration: { type: Type.NUMBER },
                  },
                },
              },
            },
          },
        },
      });

      const parsed = JSON.parse((response.text ?? '{}').trim());
      res.json({
        narrationScript: parsed.narrationScript || '',
        captions: Array.isArray(parsed.captions) ? parsed.captions : [],
      });
    } catch (err) {
      const { status, message } = extractApiError(err);
      res.status(status).json({ error: message });
    }
  });

  // Transcribe audio to Malayalam / English captions
  app.post('/api/shorts/transcribe', async (req, res) => {
    try {
      const { audioBase64, mimeType = 'audio/wav', language = 'english' } = req.body || {};
      if (!audioBase64) {
        res.status(400).json({ error: 'Audio data is required.' });
        return;
      }
      if (!process.env.GEMINI_API_KEY) {
        res.status(503).json({
          error: 'GEMINI_API_KEY is not configured. Add it in Settings > Secrets to transcribe audio.',
        });
        return;
      }

      const response = await getAi().models.generateContent({
        model: 'gemini-3.5-transcribe',
        contents: {
          parts: [
            {
              inlineData: {
                mimeType,
                data: audioBase64,
              },
            },
            {
              text:
                language === 'malayalam'
                  ? 'Transcribe this speech accurately into Malayalam script (മലയാളം).'
                  : 'Transcribe this speech accurately.',
            },
          ],
        },
      });

      res.json({ text: (response.text ?? '').trim() });
    } catch (err) {
      const { status, message } = extractApiError(err);
      res.status(status).json({ error: message });
    }
  });

  if (!isProd) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`CINE FLOW server listening on http://0.0.0.0:${PORT}`);
  });
}

startServer();
