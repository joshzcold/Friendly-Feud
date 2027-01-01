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

type StorageName = "sessionStorage" | "localStorage";

// Merely reading window.localStorage throws when the browser blocks site data, so every access is guarded.
// The seat is then kept here, which lasts from the home page to the party page but not through a reload.
const unsaved: Partial<Record<StorageName, PartySession | null>> = {};

function readSession(storage: StorageName): PartySession | null {
  try {
    return JSON.parse(window[storage].getItem(SESSION_KEY) ?? "null");
  } catch {
    return unsaved[storage] ?? null;
  }
}

function writeSession(storage: StorageName, session: PartySession | null) {
  try {
    if (session) window[storage].setItem(SESSION_KEY, JSON.stringify(session));
    else window[storage].removeItem(SESSION_KEY);
  } catch {
    unsaved[storage] = session;
  }
}

// Each tab keeps its own seat, so one browser can host and play. One seat is also kept for returning in a new tab.
function saveSession(session: PartySession) {
  writeSession("sessionStorage", session);
  const kept = readSession("localStorage");
  const wouldReplaceHost = kept?.role === "host" && kept.room === session.room && session.role !== "host";
  if (!wouldReplaceHost) writeSession("localStorage", session);
}

function forgetSession(token: unknown) {
  for (const storage of ["sessionStorage", "localStorage"] as const) {
    if (readSession(storage)?.token === token) writeSession(storage, null);
  }
}

/** Adds the seat this browser already has in the room, so that joining again does not take a second one. */
function withSeat(message: Message): Message {
  const kept = readSession("localStorage");
  if (message.action !== "join_room" || kept?.role !== "player" || kept.room !== message.room) return message;
  return { ...message, id: kept.id, token: kept.token };
}

const lastRoom = () => readSession("localStorage")?.room ?? "";

export function useParty() {
  const { t } = useTranslation();
  const [state, setState] = useState<PartyState | null>(null);
  const [connected, setConnected] = useState(true);
  const [previousRoom, setPreviousRoom] = useState("");
  const socket = useRef<WebSocket | null>(null);
  const rejoin = useRef<Message | null>(null);
  const retry = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const translate = useRef(t);

  // Pages are prerendered without storage, so the room can only show up after the first render.
  useEffect(() => setPreviousRoom(lastRoom()), []);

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
      ws.send(JSON.stringify(withSeat(message)));
    };
    ws.onmessage = (event: MessageEvent<string>) => {
      const data = JSON.parse(event.data);
      if (data.action === "state") {
        setState(data.state);
      } else if (data.action === "session") {
        const session: PartySession = { room: data.room, id: data.id, token: data.token, role: data.role };
        saveSession(session);
        rejoin.current = { action: "get_back_in", room: session.room, id: session.id, token: session.token };
      } else if (data.action === "quit") {
        // A player who quits with points keeps their seat, so the lobby can offer the way back.
        if (data.keep) writeSession("sessionStorage", null);
        else if (rejoin.current?.action === "get_back_in") forgetSession(rejoin.current.token);
        setPreviousRoom(lastRoom());
        rejoin.current = null;
        setState(null);
      } else if (data.action === "error") {
        toast.error(translate.current(data.code));
        if (LOST_ROOM_CODES.includes(data.code) && ["get_back_in", "watch_room"].includes(message.action)) {
          if (message.token) forgetSession(message.token);
          setPreviousRoom(lastRoom());
          rejoin.current = null;
          setState(null);
        }
        if (!rejoin.current) {
          // Nobody got into a room, so there is nothing to keep the connection open for.
          socket.current = null;
          ws.close();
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

  const resume = useCallback(
    (fromOtherTab = false) => {
      const session = readSession(fromOtherTab ? "localStorage" : "sessionStorage");
      setPreviousRoom(lastRoom());
      if (!session?.token) return;
      rejoin.current = { action: "get_back_in", room: session.room, id: session.id, token: session.token };
      enter(rejoin.current);
    },
    [enter]
  );

  useEffect(
    () => () => {
      clearTimeout(retry.current);
      const ws = socket.current;
      socket.current = null;
      ws?.close();
    },
    []
  );

  return { state, connected, previousRoom, enter, send, resume };
}
