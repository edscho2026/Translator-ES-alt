import express, { Request, Response } from 'express';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { GoogleGenAI } from '@google/genai';

const __dirname = path.dirname(fileURLToPath(import.meta.url));

const PORT = Number(process.env.PORT) || 8080;
const API_KEY = process.env.GEMINI_API_KEY;

if (!API_KEY) {
  console.error('FATAL: GEMINI_API_KEY environment variable is not set.');
  process.exit(1);
}

const ai = new GoogleGenAI({ apiKey: API_KEY });

const app = express();

// Sicherheits-/Health-Endpoints
app.get('/healthz', (_req: Request, res: Response) => {
  res.status(200).send('ok');
});

/**
 * Erzeugt einen kurzlebigen (ephemeral) Auth-Token für die Gemini Live API.
 * Der Client verwendet diesen Token anstelle des API-Keys, sodass der echte
 * GEMINI_API_KEY niemals den Server verlässt.
 *
 * Doku: https://ai.google.dev/gemini-api/docs/ephemeral-tokens
 */
app.post('/api/auth-token', async (_req: Request, res: Response) => {
  try {
    const now = Date.now();
    // Token darf für 30 Min. eine neue Live-Session öffnen,
    // bestehende Session läuft danach noch 2 Min. weiter.
    const token = await ai.authTokens.create({
      config: {
        uses: 1,
        expireTime: new Date(now + 30 * 60 * 1000).toISOString(),
        newSessionExpireTime: new Date(now + 2 * 60 * 1000).toISOString(),
        httpOptions: { apiVersion: 'v1alpha' },
      },
    });

    res.json({ token: token.name });
  } catch (err: any) {
    console.error('Failed to create auth token:', err);
    res.status(500).json({ error: 'Failed to create auth token' });
  }
});

// Statische Build-Artefakte ausliefern
const distDir = path.join(__dirname, 'dist');
app.use(
  express.static(distDir, {
    setHeaders: (res, filePath) => {
      if (filePath.endsWith('index.html')) {
        res.setHeader('Cache-Control', 'no-cache, no-store, must-revalidate');
      } else if (filePath.includes(`${path.sep}assets${path.sep}`)) {
        res.setHeader('Cache-Control', 'public, max-age=31536000, immutable');
      }
    },
  }),
);

// SPA-Fallback: alle nicht-API-Routen liefern index.html
app.get(/^(?!\/api\/|\/healthz).*/, (_req: Request, res: Response) => {
  res.sendFile(path.join(distDir, 'index.html'));
});

app.listen(PORT, '0.0.0.0', () => {
  console.log(`Translator ES server listening on :${PORT}`);
});
