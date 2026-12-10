import { Service } from '@angular/core';
import { DEMO_CHANNEL, STORAGE_KEYS } from '../config/app-config';
import { createSeedState } from '../../data/mocks/seed';
import type { AppState } from '../models/domain';

export interface DemoSession {
  userId: string;
  remember: boolean;
  issuedAt: string;
  expiresAt: string;
}

interface LoadResult {
  state: AppState;
  reseeded: boolean;
}

@Service()
export class DemoPersistence {
  private readonly channel = typeof BroadcastChannel === 'undefined' ? null : new BroadcastChannel(DEMO_CHANNEL);
  private onState: ((state: AppState) => void) | null = null;
  private onSession: ((session: DemoSession | null) => void) | null = null;

  constructor() {
    this.channel?.addEventListener('message', (event: MessageEvent) => {
      const data = event.data as { kind?: string; state?: AppState; session?: DemoSession | null };
      if (data?.kind === 'state' && data.state) {
        this.onState?.(data.state);
      }
      if (data?.kind === 'session') {
        this.onSession?.(data.session ?? null);
      }
    });
    window.addEventListener('storage', (event) => {
      if (event.key === STORAGE_KEYS.state && event.newValue) {
        const parsed = parseState(event.newValue);
        if (parsed) {
          this.onState?.(parsed);
        }
      }
    });
  }

  watchState(handler: (state: AppState) => void): void {
    this.onState = handler;
  }

  watchSession(handler: (session: DemoSession | null) => void): void {
    this.onSession = handler;
  }

  load(): LoadResult {
    const raw = this.read(STORAGE_KEYS.state);
    const parsed = raw ? parseState(raw) : null;
    if (parsed) {
      return { state: parsed, reseeded: false };
    }
    const state = createSeedState();
    this.write(STORAGE_KEYS.state, JSON.stringify(state));
    return { state, reseeded: Boolean(raw) };
  }

  save(state: AppState): void {
    this.write(STORAGE_KEYS.state, JSON.stringify(state));
    this.channel?.postMessage({ kind: 'state', state });
  }

  loadSession(): DemoSession | null {
    const raw = this.read(STORAGE_KEYS.sessionLocal) ?? sessionStorage.getItem(STORAGE_KEYS.sessionTab);
    if (!raw) {
      return null;
    }
    try {
      const session = JSON.parse(raw) as DemoSession;
      if (!session.userId || !session.expiresAt) {
        return null;
      }
      if (new Date(session.expiresAt).getTime() <= Date.now()) {
        this.saveSession(null);
        return null;
      }
      return session;
    } catch {
      return null;
    }
  }

  saveSession(session: DemoSession | null): void {
    localStorage.removeItem(STORAGE_KEYS.sessionLocal);
    sessionStorage.removeItem(STORAGE_KEYS.sessionTab);
    if (session) {
      const raw = JSON.stringify(session);
      if (session.remember) {
        localStorage.setItem(STORAGE_KEYS.sessionLocal, raw);
      } else {
        sessionStorage.setItem(STORAGE_KEYS.sessionTab, raw);
      }
    }
    this.channel?.postMessage({ kind: 'session', session });
  }

  private read(key: string): string | null {
    try {
      return localStorage.getItem(key);
    } catch {
      return null;
    }
  }

  private write(key: string, value: string): void {
    localStorage.setItem(key, value);
  }
}

function parseState(raw: string): AppState | null {
  try {
    const value = JSON.parse(raw) as AppState;
    if (
      value.version !== 1 ||
      !Array.isArray(value.users) ||
      !Array.isArray(value.products) ||
      !Array.isArray(value.sales) ||
      !Array.isArray(value.expenses) ||
      !Array.isArray(value.cashSessions)
    ) {
      return null;
    }
    return value;
  } catch {
    return null;
  }
}
