// src/utils/qrSessionStore.ts

interface QRSession {
  state: string;
  status: "pending" | "authenticated" | "failed";
  token?: string;
  createdAt: number;
}

const sessions = new Map<string, QRSession>();

// Auto-cleanup sessions older than 5 minutes
setInterval(() => {
  const now = Date.now();
  for (const [id, session] of sessions.entries()) {
    if (now - session.createdAt > 5 * 60 * 1000) {
      sessions.delete(id);
    }
  }
}, 60 * 1000);

export const createSession = (state: string): string => {
  const sessionId = crypto.randomUUID();
  sessions.set(sessionId, {
    state,
    status: "pending",
    createdAt: Date.now(),
  });
  return sessionId;
};

export const getSession = (sessionId: string): QRSession | undefined => {
  return sessions.get(sessionId);
};

export const updateSession = (
  sessionId: string,
  update: Partial<QRSession>,
): void => {
  const session = sessions.get(sessionId);
  if (session) {
    sessions.set(sessionId, { ...session, ...update });
  }
};

export const findSessionByState = (
  state: string,
): [string, QRSession] | undefined => {
  for (const [id, session] of sessions.entries()) {
    if (session.state === state) return [id, session];
  }
  return undefined;
};
