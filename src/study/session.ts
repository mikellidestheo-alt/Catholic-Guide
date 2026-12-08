import type { ChatTurn, Flag, ModeId, ReplyTag } from "../shared/types.ts";

export type EntryKind = "student" | "guide" | "note";

export interface Entry {
  id: number;
  ts: number;
  kind: EntryKind;
  text: string;
  mode?: ModeId;
  topic?: string;
  tag?: ReplyTag;
  flags?: Flag[];
  /** the reply is still arriving */
  streaming?: boolean;
  interrupted?: boolean;
  usage?: { input: number; output: number; cacheRead: number; cacheWrite: number };
}

const KEY = "cguide.session.v1";
/** Keep the conversation Claude sees bounded (the Worker allows 400 messages, 12,000 characters each). */
const HISTORY_SOFT_MAX = 150;
const HISTORY_KEEP = 90;

/**
 * The student's conversation: what they see (entries) and what Claude sees (history).
 * Kept only in this browser (localStorage), never on the server. "New conversation" clears it.
 */
export class Session {
  entries: Entry[] = [];
  history: ChatTurn[] = [];
  private nextId = 1;
  private onChange: () => void;

  constructor(onChange: () => void) { this.onChange = onChange; this.load(); }

  add(e: Omit<Entry, "id" | "ts">): Entry {
    const entry: Entry = { id: this.nextId++, ts: Date.now(), ...e };
    this.entries.push(entry);
    if (this.entries.length > 300) this.entries.splice(0, this.entries.length - 300);
    this.changed();
    return entry;
  }
  update(id: number, patch: Partial<Entry>) {
    const e = this.entries.find((x) => x.id === id);
    if (e) Object.assign(e, patch);
    this.changed();
  }
  remove(id: number) {
    this.entries = this.entries.filter((x) => x.id !== id);
    this.changed();
  }

  /** Adds one finished exchange to what Claude sees, trimming old turns now and then (not every turn, so the cache keeps hitting). */
  commit(turns: ChatTurn[]) {
    this.history.push(...turns);
    if (this.history.length > HISTORY_SOFT_MAX) {
      let cut = this.history.length - HISTORY_KEEP;
      while (cut < this.history.length && this.history[cut].role !== "user") cut++;
      this.history = this.history.slice(cut);
    }
    this.save();
  }

  changed() { this.save(); this.onChange(); }

  save() {
    try {
      const entries = this.entries.map((e) => (e.streaming ? { ...e, streaming: false, interrupted: true } : e));
      localStorage.setItem(KEY, JSON.stringify({ entries, history: this.history, nextId: this.nextId }));
    } catch { /* storage full or private mode: keep running */ }
  }
  private load() {
    try {
      const j = JSON.parse(localStorage.getItem(KEY) ?? "null");
      if (j && Array.isArray(j.entries)) { this.entries = j.entries; this.history = j.history ?? []; this.nextId = j.nextId ?? this.entries.length + 1; }
    } catch { /* ignore corrupt data */ }
  }
  clear() {
    this.entries = []; this.history = []; this.nextId = 1;
    this.changed();
  }
}
