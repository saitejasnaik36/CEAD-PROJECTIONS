/// <reference types="node" />
import { randomUUID } from 'node:crypto';
import fs from 'node:fs/promises';
import path from 'node:path';
import type { ComputedMetric, ParsedProblem, ProjectionStandard } from '../../src/types/caed';
import { HttpError } from '../middleware/errorHandler';

export interface SavedProjectionRecord {
  id: string;
  title: string;
  prompt: string;
  standard: ProjectionStandard;
  overrides?: Partial<ParsedProblem>;
  problem: ParsedProblem;
  metrics: ComputedMetric[];
  notes: string;
  tags: string[];
  createdAt: string;
  updatedAt: string;
}

export interface CreateSavedProjectionInput {
  title: string;
  prompt: string;
  standard: ProjectionStandard;
  overrides?: Partial<ParsedProblem>;
  problem: ParsedProblem;
  metrics: ComputedMetric[];
  notes: string;
  tags: string[];
}

export interface UpdateSavedProjectionPatch {
  title?: string;
  prompt?: string;
  standard?: ProjectionStandard;
  overrides?: Partial<ParsedProblem>;
  problem?: ParsedProblem;
  metrics?: ComputedMetric[];
  notes?: string;
  tags?: string[];
}

export interface ListProjectionsFilter {
  category?: string;
  q?: string;
}

interface StoreFileShape {
  version: 1;
  items: SavedProjectionRecord[];
}

export class ProjectionStorage {
  private readonly filePath: string;
  private writeQueue: Promise<void> = Promise.resolve();

  constructor(filePath?: string) {
    this.filePath =
      filePath ?? path.resolve(process.cwd(), 'data', 'projections.json');
  }

  private async readStore(): Promise<StoreFileShape> {
    try {
      const raw = await fs.readFile(this.filePath, 'utf8');
      const parsed = JSON.parse(raw) as Partial<StoreFileShape>;
      if (parsed && Array.isArray(parsed.items)) {
        return { version: 1, items: parsed.items };
      }
      return { version: 1, items: [] };
    } catch (err) {
      const code = (err as NodeJS.ErrnoException).code;
      if (code === 'ENOENT') {
        return { version: 1, items: [] };
      }
      throw err;
    }
  }

  private async writeStore(data: StoreFileShape): Promise<void> {
    const dir = path.dirname(this.filePath);
    await fs.mkdir(dir, { recursive: true });
    const tempPath = `${this.filePath}.${randomUUID()}.tmp`;
    await fs.writeFile(tempPath, JSON.stringify(data, null, 2), 'utf8');
    await fs.rename(tempPath, this.filePath);
  }

  private withWriteLock<T>(task: () => Promise<T>): Promise<T> {
    const run = this.writeQueue.then(task, task);
    this.writeQueue = run.then(
      () => undefined,
      () => undefined
    );
    return run;
  }

  async list(filter: ListProjectionsFilter = {}): Promise<SavedProjectionRecord[]> {
    const store = await this.readStore();
    let items = [...store.items].sort((a, b) =>
      b.updatedAt.localeCompare(a.updatedAt)
    );

    if (filter.category) {
      const cat = filter.category.toLowerCase();
      items = items.filter((item) => item.problem.category.toLowerCase() === cat);
    }

    if (filter.q) {
      const q = filter.q.toLowerCase();
      items = items.filter(
        (item) =>
          item.title.toLowerCase().includes(q) ||
          item.prompt.toLowerCase().includes(q) ||
          item.notes.toLowerCase().includes(q) ||
          item.tags.some((t) => t.toLowerCase().includes(q))
      );
    }

    return items;
  }

  async getById(id: string): Promise<SavedProjectionRecord | null> {
    const store = await this.readStore();
    return store.items.find((item) => item.id === id) ?? null;
  }

  async create(input: CreateSavedProjectionInput): Promise<SavedProjectionRecord> {
    return this.withWriteLock(async () => {
      const store = await this.readStore();
      const now = new Date().toISOString();
      const record: SavedProjectionRecord = {
        id: randomUUID(),
        title: input.title,
        prompt: input.prompt,
        standard: input.standard,
        ...(input.overrides && Object.keys(input.overrides).length > 0
          ? { overrides: input.overrides }
          : {}),
        problem: input.problem,
        metrics: input.metrics,
        notes: input.notes,
        tags: input.tags,
        createdAt: now,
        updatedAt: now,
      };
      store.items.push(record);
      await this.writeStore(store);
      return record;
    });
  }

  async update(
    id: string,
    patch: UpdateSavedProjectionPatch
  ): Promise<SavedProjectionRecord> {
    return this.withWriteLock(async () => {
      const store = await this.readStore();
      const index = store.items.findIndex((item) => item.id === id);
      if (index === -1) {
        throw new HttpError(404, 'PROJECTION_NOT_FOUND', `Saved projection "${id}" was not found.`);
      }

      const existing = store.items[index];
      const updated: SavedProjectionRecord = {
        ...existing,
        ...(patch.title !== undefined ? { title: patch.title } : {}),
        ...(patch.prompt !== undefined ? { prompt: patch.prompt } : {}),
        ...(patch.standard !== undefined ? { standard: patch.standard } : {}),
        ...(patch.overrides !== undefined ? { overrides: patch.overrides } : {}),
        ...(patch.problem !== undefined ? { problem: patch.problem } : {}),
        ...(patch.metrics !== undefined ? { metrics: patch.metrics } : {}),
        ...(patch.notes !== undefined ? { notes: patch.notes } : {}),
        ...(patch.tags !== undefined ? { tags: patch.tags } : {}),
        updatedAt: new Date().toISOString(),
      };

      store.items[index] = updated;
      await this.writeStore(store);
      return updated;
    });
  }

  async delete(id: string): Promise<boolean> {
    return this.withWriteLock(async () => {
      const store = await this.readStore();
      const nextItems = store.items.filter((item) => item.id !== id);
      if (nextItems.length === store.items.length) {
        return false;
      }
      await this.writeStore({ version: 1, items: nextItems });
      return true;
    });
  }
}
