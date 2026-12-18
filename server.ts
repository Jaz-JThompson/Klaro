import 'dotenv/config';
import express from 'express';
import fs from 'fs';
import http from 'http';
import path from 'path';
import { fileURLToPath } from 'url';
import { WebSocket, WebSocketServer } from 'ws';
import { GoogleGenAI, LiveServerMessage, Modality } from '@google/genai';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT) || 3000;

// Shared Gemini client for fast Interactions API text/JSON tasks (gemini-4-hydrogen)
const ai = new GoogleGenAI({
  apiKey: process.env.GEMINI_API_KEY,
  httpOptions: {
    headers: {
      'User-Agent': 'aistudio-build',
    },
  },
});

// Dedicated v1beta client for TTS (gemini-3.8-flash-lite-tts) & transcription
const audioAi = new GoogleGenAI({
  apiKey: process.env.GEMINI_API_KEY,
  apiVersion: 'v1beta',
  httpOptions: {
    headers: {
      'User-Agent': 'aistudio-build',
    },
  },
});

// Dedicated v1beta client for Live API (gemini-4-live-translate)
const liveAi = new GoogleGenAI({
  apiKey: process.env.GEMINI_API_KEY,
  apiVersion: 'v1beta',
  httpOptions: {
    headers: {
      'User-Agent': 'aistudio-build',
    },
  },
});

const ALLOWED_VOICES = new Set(['Kore', 'Puck', 'Charon', 'Fenrir', 'Zephyr']);

function sanitizeVoice(voice?: unknown): string {
  if (typeof voice === 'string' && ALLOWED_VOICES.has(voice)) {
    return voice;
  }
  return 'Kore';
}

function getApiErrorMessage(err: unknown): { status: number; message: string } {
  const raw = err instanceof Error ? err.message : String(err);
  if (raw.includes('API_KEY_INVALID') || raw.includes('PERMISSION_DENIED') || raw.includes('403')) {
    return {
      status: 403,
      message: 'Gemini API key is missing or invalid. Please check Settings > Secrets.',
    };
  }
  if (raw.includes('RESOURCE_EXHAUSTED') || raw.includes('429')) {
    return {
      status: 429,
      message: 'Rate limit reached. Please pause a moment and try again.',
    };
  }
  return {
    status: 500,
    message: raw || 'Translation service error.',
  };
}

async function startServer() {
  const app = express();
  app.use(express.json({ limit: '4mb' }));

  app.get('/api/health', (_req, res) => {
    res.json({ ok: true, hasApiKey: Boolean(process.env.GEMINI_API_KEY) });
  });

  /**
   * POST /api/translate
   * Bidirectional text translation + phonetic guide + contextual Polish reply suggestions.
   */
  app.post('/api/translate', async (req, res) => {
    try {
      const { text, direction, history = [], tonePreference = 'natural' } = req.body ?? {};
      if (typeof text !== 'string' || !text.trim()) {
        return res.status(400).json({ error: 'Text is required.' });
      }
      const trimmedText = text.trim().slice(0, 800);
      const dir = direction === 'en-to-pl' ? 'en-to-pl' : 'pl-to-en';
      const tone =
        tonePreference === 'polite' || tonePreference === 'casual' ? tonePreference : 'natural';

      const recentContext = Array.isArray(history)
        ? history
            .slice(-6)
            .map((h: { role?: string; polish?: string; english?: string }) =>
              `${h.role === 'me' ? 'User (EN->PL)' : 'Speaker (PL)'}: "${h.polish || ''}" (${h.english || ''})`
            )
            .join('\n')
        : '';

      if (dir === 'en-to-pl') {
        const interaction = await ai.interactions.create({
          model: 'gemini-4-hydrogen',
          system_instruction: `You are an expert live English-to-Polish interpreter for someone wearing AR glasses in Poland.
Translate the user's English sentence into natural, spoken Polish matching a ${tone} tone.
Also provide a clean, easy-to-read English phonetic pronunciation guide (syllable breakdown) so the user can read it if they want.
Keep translations concise and natural for real-life spoken conversation.`,
          input: recentContext
            ? `Recent conversation:\n${recentContext}\n\nTranslate this English utterance into spoken Polish:\n"${trimmedText}"`
            : `Translate this English utterance into spoken Polish:\n"${trimmedText}"`,
          generation_config: { thinking_level: 'low' },
          store: false,
          response_format: {
            type: 'text',
            mime_type: 'application/json',
            schema: {
              type: 'object',
              properties: {
                polish: { type: 'string', description: 'Natural spoken Polish translation.' },
                english: { type: 'string', description: 'Clean English text.' },
                phonetic: {
                  type: 'string',
                  description: 'Simple English-speaker phonetic hint for the Polish phrase.',
                },
              },
              required: ['polish', 'english', 'phonetic'],
            },
          },
        });

        const parsed = JSON.parse(interaction.output_text?.trim() || '{}');
        return res.json({
          polish: parsed.polish || trimmedText,
          english: parsed.english || trimmedText,
          phonetic: parsed.phonetic || '',
          suggestions: [],
        });
      }

      // pl-to-en: translate Polish to crisp English subtitle + suggest 3 contextual Polish replies
      const interaction = await ai.interactions.create({
        model: 'gemini-4-hydrogen',
        system_instruction: `You are an expert real-time Polish-to-English interpreter for Xreal Air Pro AR glasses.
1. Translate the Polish input into crisp, natural English suitable for instant AR subtitles.
2. Generate exactly 3 short, immediately useful spoken Polish replies the user could say back right now, matching a ${tone} tone.
Each reply must include the natural Polish phrase, a clear English translation next to it, a brief phonetic hint, and a 1-word tone label (e.g., "Friendly", "Direct", "Polite", "Follow-up").
Keep every reply concise (2–10 words) so it fits cleanly on AR glasses.`,
        input: recentContext
          ? `Recent conversation:\n${recentContext}\n\nLatest Polish utterance heard:\n"${trimmedText}"`
          : `Latest Polish utterance heard:\n"${trimmedText}"`,
        generation_config: { thinking_level: 'low' },
        store: false,
        response_format: {
          type: 'text',
          mime_type: 'application/json',
          schema: {
            type: 'object',
            properties: {
              polish: { type: 'string', description: 'Cleaned Polish utterance.' },
              english: { type: 'string', description: 'Natural English subtitle translation.' },
              suggestions: {
                type: 'array',
                items: {
                  type: 'object',
                  properties: {
                    polish: { type: 'string' },
                    english: { type: 'string' },
                    phonetic: { type: 'string' },
                    tone: { type: 'string' },
                  },
                  required: ['polish', 'english', 'phonetic', 'tone'],
                },
              },
            },
            required: ['polish', 'english', 'suggestions'],
          },
        },
      });

      const parsed = JSON.parse(interaction.output_text?.trim() || '{}');
      const suggestions = Array.isArray(parsed.suggestions)
        ? parsed.suggestions.slice(0, 3).map(
            (
              s: { polish?: string; english?: string; phonetic?: string; tone?: string },
              idx: number
            ) => ({
              id: `sug-${Date.now()}-${idx}`,
              polish: s.polish || '',
              english: s.english || '',
              phonetic: s.phonetic || '',
              tone: s.tone || 'Natural',
            })
          )
        : [];

      return res.json({
        polish: parsed.polish || trimmedText,
        english: parsed.english || '',
        phonetic: '',
        suggestions,
      });
    } catch (err) {
      console.error('[/api/translate] error:', err);
      const { status, message } = getApiErrorMessage(err);
      return res.status(status).json({ error: message });
    }
  });

  /**
   * POST /api/suggestions
   * Generates 3 contextual Polish reply suggestions with English translations after a live Polish utterance.
   */
  app.post('/api/suggestions', async (req, res) => {
    try {
      const { latestPolish = '', latestEnglish = '', history = [], tonePreference = 'natural' } =
        req.body ?? {};

      if (!String(latestPolish).trim() && !String(latestEnglish).trim()) {
        return res.status(400).json({ error: 'Latest utterance is required.' });
      }

      const tone =
        tonePreference === 'polite' || tonePreference === 'casual' ? tonePreference : 'natural';

      const recentContext = Array.isArray(history)
        ? history
            .slice(-6)
            .map((h: { role?: string; polish?: string; english?: string }) =>
              `${h.role === 'me' ? 'User' : 'Other person'}: "${h.polish || ''}" -> "${h.english || ''}"`
            )
            .join('\n')
        : '';

      const interaction = await ai.interactions.create({
        model: 'gemini-4-hydrogen',
        system_instruction: `You are a real-time Polish conversation assistant for an English speaker wearing AR glasses.
Based on what the Polish speaker just said, suggest exactly 3 concise, natural Polish replies the user can tap to speak aloud immediately.
Tone preference: ${tone}.
Vary the 3 options practically (e.g., affirmative/warm, clarifying/follow-up, polite alternative/decline).
Each reply should be 2–10 words in natural Polish, paired with an exact English translation and a short English phonetic guide.`,
        input: `${recentContext ? `Recent turns:\n${recentContext}\n\n` : ''}They just said:\nPolish: "${String(latestPolish).slice(0, 500)}"\nEnglish: "${String(latestEnglish).slice(0, 500)}"`,
        generation_config: { thinking_level: 'low' },
        store: false,
        response_format: {
          type: 'text',
          mime_type: 'application/json',
          schema: {
            type: 'object',
            properties: {
              suggestions: {
                type: 'array',
                items: {
                  type: 'object',
                  properties: {
                    polish: { type: 'string' },
                    english: { type: 'string' },
                    phonetic: { type: 'string' },
                    tone: { type: 'string' },
                  },
                  required: ['polish', 'english', 'phonetic', 'tone'],
                },
              },
            },
            required: ['suggestions'],
          },
        },
      });

      const parsed = JSON.parse(interaction.output_text?.trim() || '{}');
      const suggestions = Array.isArray(parsed.suggestions)
        ? parsed.suggestions.slice(0, 3).map(
            (
              s: { polish?: string; english?: string; phonetic?: string; tone?: string },
              idx: number
            ) => ({
              id: `sug-${Date.now()}-${idx}`,
              polish: s.polish || '',
              english: s.english || '',
              phonetic: s.phonetic || '',
              tone: s.tone || 'Natural',
            })
          )
        : [];

      return res.json({ suggestions });
    } catch (err) {
      console.error('[/api/suggestions] error:', err);
      const { status, message } = getApiErrorMessage(err);
      return res.status(status).json({ error: message });
    }
  });

  /**
   * POST /api/tts
   * Speaks Polish (or English) text aloud via Gemini 3.8 Flash Lite TTS (returns WAV base64).
   */
  app.post('/api/tts', async (req, res) => {
    try {
      const { text, voice, language = 'pl-PL', style } = req.body ?? {};
      if (typeof text !== 'string' || !text.trim()) {
        return res.status(400).json({ error: 'Text is required for speech generation.' });
      }
      const cleanText = text.trim().slice(0, 600);
      const selectedVoice = sanitizeVoice(voice);
      const lang = language === 'en-US' ? 'en-US' : 'pl-PL';
      const voiceStyle =
        typeof style === 'string' && style.trim()
          ? style.trim().slice(0, 120)
          : lang === 'pl-PL'
            ? 'Clear, natural native Polish conversational tone'
            : 'Clear, calm conversational English';

      const interaction = await audioAi.interactions.create({
        model: 'gemini-3.8-flash-lite-tts',
        input: [
          {
            type: 'text',
            text: cleanText,
            annotations: [
              {
                type: 'speech_metadata',
                style: voiceStyle,
              },
            ],
          },
        ],
        response_format: { type: 'audio' },
        generation_config: {
          speech_config: [
            {
              language: lang,
              voice: selectedVoice,
            },
          ],
        },
        store: false,
      });

      const audio = interaction.output_audio;
      if (!audio?.data) {
        return res.status(502).json({ error: 'No audio was returned by the TTS engine.' });
      }

      return res.json({
        audioBase64: audio.data,
        mimeType: audio.mime_type || 'audio/wav',
      });
    } catch (err) {
      console.error('[/api/tts] error:', err);
      const { status, message } = getApiErrorMessage(err);
      return res.status(status).json({ error: message });
    }
  });

  // HTTP server + dual WebSocket upgrade router
  const server = http.createServer(app);
  const liveWss = new WebSocketServer({ noServer: true });
  const syncWss = new WebSocketServer({ noServer: true });

  // In-memory HUD sync rooms: roomCode -> Set<WebSocket> & latest payload
  const syncRooms = new Map<string, { clients: Set<WebSocket>; lastState: string | null }>();

  server.on('upgrade', (request, socket, head) => {
    const host = request.headers.host || 'localhost';
    let pathname = '/';
    try {
      pathname = new URL(request.url || '/', `http://${host}`).pathname;
    } catch {
      socket.destroy();
      return;
    }

    if (pathname === '/ws/live-translate') {
      liveWss.handleUpgrade(request, socket, head, (ws) => {
        liveWss.emit('connection', ws, request);
      });
    } else if (pathname === '/ws/hud-sync') {
      syncWss.handleUpgrade(request, socket, head, (ws) => {
        syncWss.emit('connection', ws, request);
      });
    }
    // Leave other upgrade paths unhandled so Vite or platform upgrades are unaffected
  });

  // 1) Real-Time Gemini Live Translate WebSocket Bridge
  liveWss.on('connection', async (clientWs, request) => {
    const host = request.headers.host || 'localhost';
    const url = new URL(request.url || '/ws/live-translate', `http://${host}`);
    const target = url.searchParams.get('target') === 'pl' ? 'pl' : 'en';
    const voice = sanitizeVoice(url.searchParams.get('voice'));

    let closed = false;
    let session: Awaited<ReturnType<typeof liveAi.live.connect>> | null = null;

    const sendSafe = (payload: Record<string, unknown>) => {
      if (!closed && clientWs.readyState === WebSocket.OPEN) {
        clientWs.send(JSON.stringify(payload));
      }
    };

    try {
      session = await liveAi.live.connect({
        model: 'gemini-4-live-translate',
        config: {
          responseModalities: [Modality.AUDIO],
          inputAudioTranscription: {},
          outputAudioTranscription: {},
          translationConfig: {
            targetLanguageCode: target,
            echoTargetLanguage: false,
          },
          speechConfig: {
            voiceConfig: {
              prebuiltVoiceConfig: {
                voiceName: voice,
              },
            },
          },
        },
        callbacks: {
          onopen: () => {
            sendSafe({ type: 'ready', target, voice });
          },
          onmessage: (message: LiveServerMessage) => {
            const content = message.serverContent;
            if (!content) return;

            if (content.inputTranscription?.text) {
              sendSafe({
                type: 'inputTranscript',
                text: content.inputTranscription.text,
              });
            }

            if (content.outputTranscription?.text) {
              sendSafe({
                type: 'outputTranscript',
                text: content.outputTranscription.text,
              });
            }

            for (const part of content.modelTurn?.parts ?? []) {
              if (part.inlineData?.data) {
                sendSafe({
                  type: 'audio',
                  data: part.inlineData.data,
                });
              }
            }

            if (content.interrupted) {
              sendSafe({ type: 'interrupted' });
            }

            if (content.turnComplete) {
              sendSafe({ type: 'turnComplete' });
            }
          },
          onerror: (err) => {
            console.error('[live-translate] session error:', err);
            sendSafe({
              type: 'error',
              message: err?.message || 'Live translation connection error.',
            });
          },
          onclose: () => {
            sendSafe({ type: 'closed' });
          },
        },
      });
    } catch (err) {
      console.error('[live-translate] connect error:', err);
      const { message } = getApiErrorMessage(err);
      sendSafe({ type: 'error', message });
      clientWs.close();
      return;
    }

    clientWs.on('message', (raw) => {
      if (closed || !session) return;
      try {
        const msg = JSON.parse(raw.toString());
        if (msg.type === 'audio' && typeof msg.data === 'string') {
          session.sendRealtimeInput({
            audio: {
              data: msg.data,
              mimeType: 'audio/pcm;rate=16000',
            },
          });
        }
      } catch {
        // Ignore malformed packets
      }
    });

    clientWs.on('close', () => {
      closed = true;
      try {
        session?.close();
      } catch {
        // ignore
      }
      session = null;
    });
  });

  // 2) Real-Time Phone <-> Xreal Glasses HUD Sync WebSocket Relay
  syncWss.on('connection', (ws, request) => {
    const host = request.headers.host || 'localhost';
    const url = new URL(request.url || '/ws/hud-sync', `http://${host}`);
    const rawRoom = (url.searchParams.get('room') || '').toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 6);
    if (!rawRoom || rawRoom.length < 4) {
      ws.close(1008, 'Invalid room code');
      return;
    }

    let room = syncRooms.get(rawRoom);
    if (!room) {
      room = { clients: new Set(), lastState: null };
      syncRooms.set(rawRoom, room);
    }
    room.clients.add(ws);

    const broadcastPeers = () => {
      if (!room) return;
      const peerPayload = JSON.stringify({
        type: 'peers',
        count: room.clients.size,
        room: rawRoom,
      });
      for (const client of room.clients) {
        if (client.readyState === WebSocket.OPEN) {
          client.send(peerPayload);
        }
      }
    };

    // Send latest state immediately to newly joined glasses display
    if (room.lastState && ws.readyState === WebSocket.OPEN) {
      ws.send(room.lastState);
    }
    broadcastPeers();

    ws.on('message', (raw) => {
      const text = raw.toString();
      try {
        const parsed = JSON.parse(text);
        if (parsed.type === 'hudState') {
          room!.lastState = text;
        }
        // Relay to all other clients in this room
        for (const client of room!.clients) {
          if (client !== ws && client.readyState === WebSocket.OPEN) {
            client.send(text);
          }
        }
      } catch {
        // Ignore invalid JSON
      }
    });

    ws.on('close', () => {
      room?.clients.delete(ws);
      if (room && room.clients.size === 0) {
        syncRooms.delete(rawRoom);
      } else {
        broadcastPeers();
      }
    });
  });

  // Mount Vite middleware in development or static dist in production
  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(__dirname, 'dist');
    app.use(express.static(distPath));
    app.get('*', (_req, res) => {
      const indexFile = path.join(distPath, 'index.html');
      if (fs.existsSync(indexFile)) {
        res.sendFile(indexFile);
      } else {
        res.status(404).send('Build not found.');
      }
    });
  }

  server.listen(PORT, '0.0.0.0', () => {
    console.log(`Klaro server listening on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start Klaro server:', err);
  process.exit(1);
});
