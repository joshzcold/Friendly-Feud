import { ERROR_CODES } from "@/i18n/errorCodes";
import { getWebSocketUrl } from "@/lib/utils";
import { PartySession, PartyState } from "@/types/party";
import { useCallback, useEffect, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { toast } from "sonner";

const SESSION_KEY = "party-session";
const RETRY_MS = 1500;
const LOST_ROOM_CODES: string[] = [ERROR_CODES.ROOM_NOT_FOUND, ERROR_CODES.PLAYER_NOT_FOUND];

type Message = Record<string, unknown> & { action: string };

function readSession(): PartySession | null {
  try {
    return JSON.parse(localStorage.getItem(SESSION_KEY) ?? "null");
  } catch {
    return null;
  }
}

export function useParty() {
  const { t } = useTranslation();
  const [state, setState] = useState<PartyState | null>(null);
  const [connected, setConnected] = useState(true);
  const socket = useRef<WebSocket | null>(null);
  const rejoin = useRef<Message | null>(null);
  const retry = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const translate = useRef(t);

  useEffect(() => {
    translate.current = t;
  }, [t]);

  const enter = useCallback(function connect(message: Message) {
    clearTimeout(retry.current);
    const previous = socket.current;
    const ws = new WebSocket(getWebSocketUrl("/api/party/ws"));
    socket.current = ws;
    previous?.close();
    if (message.action === "watch_room") rejoin.current = message;

    ws.onopen = () => {
      setConnected(true);
      ws.send(JSON.stringify(message));
    };
    ws.onmessage = (event: MessageEvent<string>) => {
      const data = JSON.parse(event.data);
      if (data.action === "state") {
        setState(data.state);
      } else if (data.action === "session") {
        const session: PartySession = { room: data.room, id: data.id, token: data.token };
        localStorage.setItem(SESSION_KEY, JSON.stringify(session));
        rejoin.current = { action: "get_back_in", ...session };
      } else if (data.action === "quit") {
        if (rejoin.current?.action === "get_back_in") localStorage.removeItem(SESSION_KEY);
        rejoin.current = null;
        setState(null);
      } else if (data.action === "error") {
        toast.error(translate.current(data.code));
        if (LOST_ROOM_CODES.includes(data.code) && message.action === "get_back_in") {
          localStorage.removeItem(SESSION_KEY);
          rejoin.current = null;
          setState(null);
        }
      }
    };
    ws.onclose = () => {
      if (socket.current !== ws) return;
      socket.current = null;
      if (!rejoin.current) {
        if (message.action !== "get_back_in") toast.error(translate.current(ERROR_CODES.UNABLE_TO_CONNECT));
        return;
      }
      setConnected(false);
      retry.current = setTimeout(() => rejoin.current && connect(rejoin.current), RETRY_MS);
    };
  }, []);

  const send = useCallback((message: Message) => {
    if (socket.current?.readyState === WebSocket.OPEN) {
      socket.current.send(JSON.stringify(message));
    } else {
      toast.error(translate.current(ERROR_CODES.UNABLE_TO_CONNECT));
    }
  }, []);

  const resume = useCallback(() => {
    const session = readSession();
    if (!session?.token) return;
    rejoin.current = { action: "get_back_in", ...session };
    enter(rejoin.current);
  }, [enter]);

  useEffect(
    () => () => {
      clearTimeout(retry.current);
      const ws = socket.current;
      socket.current = null;
      ws?.close();
    },
    []
  );

  return { state, connected, enter, send, resume };
}
