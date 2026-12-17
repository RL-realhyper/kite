import { t } from './words.ts';
import { Vault } from './vault';

export interface Note { [field: string]: unknown; id: string; text: string; updated: number }

export function noteTitle(note: Note): string {
  return note.text.split('\n').find((line) => line.trim())?.trim().replace(/^#+\s*/, '').slice(0, 60) || t('Empty note');
}

export class Scratchpad {
  private vault = new Vault();
  private queue: Promise<void> = Promise.resolve();
  notes: Note[] = [];

  constructor(private readonly keep = true) {}

  async load(): Promise<Note[]> {
    const saved = this.keep ? await this.vault.open<Note>('notes') : null;
    this.notes = (saved ?? []).sort((a, b) => b.updated - a.updated);
    if (!this.notes.length) this.create();
    return this.notes;
  }

  create(): Note {
    const note: Note = { id: crypto.randomUUID(), text: '', updated: Date.now() };
    this.notes = [note, ...this.notes];
    return note;
  }

  write(id: string, text: string): Promise<void> {
    const note = this.notes.find((item) => item.id === id);
    if (!note) return this.queue;
    note.text = text;
    note.updated = Date.now();
    return this.save();
  }

  remove(id: string): Promise<void> {
    this.notes = this.notes.filter((note) => note.id !== id);
    if (!this.notes.length) this.create();
    return this.save();
  }

  private save(): Promise<void> {
    if (!this.keep) return Promise.resolve();
    const snapshot = this.notes.filter((note) => note.text.trim()).map((note) => ({ ...note }));
    this.queue = this.queue.then(() => this.vault.seal('notes', snapshot));
    return this.queue;
  }
}
