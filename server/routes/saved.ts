/// <reference types="node" />
import { Router } from 'express';
import { solveProjection } from '../../src/engine/geometrySolver';
import { parseEngineeringPrompt } from '../../src/engine/parser';
import { asyncHandler, HttpError } from '../middleware/errorHandler';
import {
  mergeProblemWithOverrides,
  normalizeOverrides,
  parseStandard,
  validatePromptString,
} from '../services/projectionService';
import type { ProjectionStorage } from '../services/storage';

function validateOptionalTitle(title: unknown): string | undefined {
  if (title === undefined) return undefined;
  if (typeof title !== 'string') {
    throw new HttpError(400, 'INVALID_TITLE', '"title" must be a string.');
  }
  const trimmed = title.trim();
  if (!trimmed) {
    throw new HttpError(400, 'EMPTY_TITLE', '"title" cannot be empty.');
  }
  if (trimmed.length > 160) {
    throw new HttpError(400, 'TITLE_TOO_LONG', '"title" must not exceed 160 characters.');
  }
  return trimmed;
}

function validateNotes(notes: unknown): string {
  if (notes === undefined) return '';
  if (typeof notes !== 'string') {
    throw new HttpError(400, 'INVALID_NOTES', '"notes" must be a string.');
  }
  if (notes.length > 5000) {
    throw new HttpError(400, 'NOTES_TOO_LONG', '"notes" must not exceed 5000 characters.');
  }
  return notes;
}

function validateTags(tags: unknown): string[] {
  if (tags === undefined) return [];
  if (!Array.isArray(tags) || tags.some((t) => typeof t !== 'string')) {
    throw new HttpError(400, 'INVALID_TAGS', '"tags" must be an array of strings.');
  }
  return Array.from(
    new Set(
      tags
        .map((t) => t.trim())
        .filter((t) => t.length > 0 && t.length <= 40)
    )
  ).slice(0, 20);
}

export function createSavedRouter(storage: ProjectionStorage): Router {
  const router = Router();

  router.get(
    '/projections',
    asyncHandler(async (req, res) => {
      const category =
        typeof req.query.category === 'string' ? req.query.category.trim() : undefined;
      const q = typeof req.query.q === 'string' ? req.query.q.trim() : undefined;
      const items = await storage.list({ category, q });
      res.json({ count: items.length, items });
    })
  );

  router.post(
    '/projections',
    asyncHandler(async (req, res) => {
      if (!req.body || typeof req.body !== 'object' || Array.isArray(req.body)) {
        throw new HttpError(400, 'INVALID_BODY', 'Request body must be a JSON object.');
      }

      const body = req.body as Record<string, unknown>;
      const prompt = validatePromptString(body.prompt);
      const standard = parseStandard(body.standard);
      const overrides = normalizeOverrides(body.overrides);
      const parsed = parseEngineeringPrompt(prompt, standard);
      const problem = mergeProblemWithOverrides(parsed, overrides);
      const solved = solveProjection(problem);

      const title = validateOptionalTitle(body.title) ?? problem.title;
      const notes = validateNotes(body.notes);
      const tags = validateTags(body.tags);

      const created = await storage.create({
        title,
        prompt,
        standard,
        overrides,
        problem,
        metrics: solved.metrics,
        notes,
        tags,
      });

      res.status(201).json({ item: created });
    })
  );

  router.get(
    '/projections/:id',
    asyncHandler(async (req, res) => {
      const id = String(req.params.id);
      const record = await storage.getById(id);
      if (!record) {
        throw new HttpError(
          404,
          'PROJECTION_NOT_FOUND',
          `Saved projection "${id}" was not found.`
        );
      }

      const includeSolved = req.query.includeSolved === 'true';
      if (includeSolved) {
        const solved = solveProjection(record.problem);
        res.json({ item: record, solved });
        return;
      }

      res.json({ item: record });
    })
  );

  router.patch(
    '/projections/:id',
    asyncHandler(async (req, res) => {
      if (!req.body || typeof req.body !== 'object' || Array.isArray(req.body)) {
        throw new HttpError(400, 'INVALID_BODY', 'Request body must be a JSON object.');
      }

      const id = String(req.params.id);
      const existing = await storage.getById(id);
      if (!existing) {
        throw new HttpError(
          404,
          'PROJECTION_NOT_FOUND',
          `Saved projection "${id}" was not found.`
        );
      }

      const body = req.body as Record<string, unknown>;
      const nextPrompt =
        body.prompt !== undefined ? validatePromptString(body.prompt) : existing.prompt;
      const nextStandard =
        body.standard !== undefined ? parseStandard(body.standard) : existing.standard;
      const nextOverrides =
        body.overrides !== undefined
          ? normalizeOverrides(body.overrides)
          : (existing.overrides ?? {});

      const recomputeNeeded =
        body.prompt !== undefined || body.standard !== undefined || body.overrides !== undefined;

      let nextProblem = existing.problem;
      let nextMetrics = existing.metrics;
      if (recomputeNeeded) {
        const parsed = parseEngineeringPrompt(nextPrompt, nextStandard);
        nextProblem = mergeProblemWithOverrides(parsed, nextOverrides);
        nextMetrics = solveProjection(nextProblem).metrics;
      }

      const updated = await storage.update(id, {
        title: validateOptionalTitle(body.title),
        prompt: body.prompt !== undefined ? nextPrompt : undefined,
        standard: body.standard !== undefined ? nextStandard : undefined,
        overrides: body.overrides !== undefined ? nextOverrides : undefined,
        problem: recomputeNeeded ? nextProblem : undefined,
        metrics: recomputeNeeded ? nextMetrics : undefined,
        notes: body.notes !== undefined ? validateNotes(body.notes) : undefined,
        tags: body.tags !== undefined ? validateTags(body.tags) : undefined,
      });

      res.json({ item: updated });
    })
  );

  router.delete(
    '/projections/:id',
    asyncHandler(async (req, res) => {
      const id = String(req.params.id);
      const deleted = await storage.delete(id);
      if (!deleted) {
        throw new HttpError(
          404,
          'PROJECTION_NOT_FOUND',
          `Saved projection "${id}" was not found.`
        );
      }
      res.status(204).end();
    })
  );

  return router;
}
