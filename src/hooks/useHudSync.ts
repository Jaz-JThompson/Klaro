import { useCallback, useEffect, useRef, useState } from 'react';
import { LiveSubtitleState, SuggestedReply } from '../types/interpreter';

function generateRoomCode(): string {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let code = '';
  for (let i = 0; i < 4; i++) {
    code += chars[Math.floor(Math.random() * chars.length)];
  }
  return code;
}

interface UseHudSyncOptions {
  initialRoomCode?: string;
  onRemoteHudState?: (state: LiveSubtitleState) => void;
  onRemoteSpeakReply?: (reply: SuggestedReply) => void;
}

export function useHudSync({
  initialRoomCode,
  onRemoteHudState,
  onRemoteSpeakReply,
}: UseHudSyncOptions) {
  const [roomCode, setRoomCode] = useState<string>(() => {
    if (initialRoomCode && initialRoomCode.length >= 4) {
      return initialRoomCode.toUpperCase();
    }
    const saved = localStorage.getItem('klaro_room_code');
    if (saved && saved.length >= 4) return saved;
    const fresh = generateRoomCode();
    localStorage.setItem('klaro_room_code', fresh);
    return fresh;
  });

  const [peerCount, setPeerCount] = useState(1);
  const [isSyncConnected, setIsSyncConnected] = useState(false);

  const wsRef = useRef<WebSocket | null>(null);
  const onRemoteHudStateRef = useRef(onRemoteHudState);
  const onRemoteSpeakReplyRef = useRef(onRemoteSpeakReply);

  onRemoteHudStateRef.current = onRemoteHudState;
  onRemoteSpeakReplyRef.current = onRemoteSpeakReply;

  useEffect(() => {
    localStorage.setItem('klaro_room_code', roomCode);
    const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
    const wsUrl = `${protocol}//${window.location.host}/ws/hud-sync?room=${encodeURIComponent(roomCode)}`;

    let cancelled = false;
    let reconnectTimer: number | null = null;

    const connect = () => {
      if (cancelled) return;
      const ws = new WebSocket(wsUrl);
      wsRef.current = ws;

      ws.onopen = () => {
        if (!cancelled) setIsSyncConnected(true);
      };

      ws.onmessage = (event) => {
        try {
          const msg = JSON.parse(event.data);
          if (msg.type === 'peers' && typeof msg.count === 'number') {
            setPeerCount(msg.count);
          } else if (msg.type === 'hudState' && msg.state) {
            onRemoteHudStateRef.current?.(msg.state as LiveSubtitleState);
          } else if (msg.type === 'speakReply' && msg.reply) {
            onRemoteSpeakReplyRef.current?.(msg.reply as SuggestedReply);
          }
        } catch {
          // ignore malformed frames
        }
      };

      ws.onclose = () => {
        if (!cancelled) {
          setIsSyncConnected(false);
          setPeerCount(1);
          reconnectTimer = window.setTimeout(connect, 2500);
        }
      };

      ws.onerror = () => {
        ws.close();
      };
    };

    connect();

    return () => {
      cancelled = true;
      if (reconnectTimer) window.clearTimeout(reconnectTimer);
      wsRef.current?.close();
      wsRef.current = null;
    };
  }, [roomCode]);

  const broadcastHudState = useCallback((state: LiveSubtitleState) => {
    const ws = wsRef.current;
    if (ws && ws.readyState === WebSocket.OPEN) {
      ws.send(JSON.stringify({ type: 'hudState', state }));
    }
  }, []);

  const requestSpeakReply = useCallback((reply: SuggestedReply) => {
    const ws = wsRef.current;
    if (ws && ws.readyState === WebSocket.OPEN) {
      ws.send(JSON.stringify({ type: 'speakReply', reply }));
    }
  }, []);

  const joinRoom = useCallback((code: string) => {
    const clean = code.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 6);
    if (clean.length >= 4) {
      setRoomCode(clean);
    }
  }, []);

  const regenerateRoom = useCallback(() => {
    setRoomCode(generateRoomCode());
  }, []);

  return {
    roomCode,
    peerCount,
    isSyncConnected,
    broadcastHudState,
    requestSpeakReply,
    joinRoom,
    regenerateRoom,
  };
}
