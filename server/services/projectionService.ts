/// <reference types="node" />
import { solveProjection } from '../../src/engine/geometrySolver';
import {
  buildProblemTitleAndSubtitle,
  parseEngineeringPrompt,
  updatePromptTextForSides,
} from '../../src/engine/parser';
import type {
  LayerVisibility,
  ParsedProblem,
  PolygonKind,
  ProblemCategory,
  ProjectionStandard,
  RestingCondition,
  SolidKind,
  SolvedProjection,
} from '../../src/types/caed';
import { HttpError } from '../middleware/errorHandler';

const VALID_CATEGORIES = new Set<ProblemCategory>(['line', 'plane', 'solid', 'isometric']);
const VALID_STANDARDS = new Set<ProjectionStandard>(['first-angle', 'third-angle']);
const VALID_SHAPES = new Set<PolygonKind>([
  'polygon',
  'triangle',
  'square',
  'pentagon',
  'hexagon',
  'circle',
]);
const VALID_SOLIDS = new Set<SolidKind>([
  'prism',
  'pyramid',
  'cylinder',
  'cone',
  'cube',
  'tetrahedron',
  'frustum',
]);
const VALID_RESTING = new Set<RestingCondition>(['base', 'edge', 'corner']);

const MAX_PROMPT_LENGTH = 2000;

export const DEFAULT_LAYERS: LayerVisibility = {
  construction: true,
  projectors: true,
  hidden: true,
  dimensions: true,
  labels: true,
  rays3D: true,
  sideView: true,
};

function isPlainObject(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function clampFinite(value: unknown, min: number, max: number, fieldName: string): number {
  if (typeof value !== 'number' || !Number.isFinite(value)) {
    throw new HttpError(400, 'INVALID_INPUT', `"${fieldName}" must be a finite number.`);
  }
  return Math.min(max, Math.max(min, value));
}

export function validatePromptString(prompt: unknown): string {
  if (typeof prompt !== 'string') {
    throw new HttpError(400, 'INVALID_PROMPT', '"prompt" must be a non-empty string.');
  }
  const trimmed = prompt.trim();
  if (!trimmed) {
    throw new HttpError(400, 'EMPTY_PROMPT', '"prompt" cannot be empty.');
  }
  if (trimmed.length > MAX_PROMPT_LENGTH) {
    throw new HttpError(
      400,
      'PROMPT_TOO_LONG',
      `"prompt" must not exceed ${MAX_PROMPT_LENGTH} characters.`
    );
  }
  return trimmed;
}

export function parseStandard(standard: unknown): ProjectionStandard {
  if (standard === undefined) {
    return 'first-angle';
  }
  if (typeof standard !== 'string' || !VALID_STANDARDS.has(standard as ProjectionStandard)) {
    throw new HttpError(
      400,
      'INVALID_STANDARD',
      '"standard" must be either "first-angle" or "third-angle".'
    );
  }
  return standard as ProjectionStandard;
}

export function normalizeOverrides(overrides: unknown): Partial<ParsedProblem> {
  if (overrides === undefined) {
    return {};
  }
  if (!isPlainObject(overrides)) {
    throw new HttpError(400, 'INVALID_OVERRIDES', '"overrides" must be an object.');
  }

  const normalized: Partial<ParsedProblem> = {};

  if (overrides.category !== undefined) {
    if (
      typeof overrides.category !== 'string' ||
      !VALID_CATEGORIES.has(overrides.category as ProblemCategory)
    ) {
      throw new HttpError(400, 'INVALID_OVERRIDES', 'Invalid problem category.');
    }
    normalized.category = overrides.category as ProblemCategory;
  }

  if (overrides.shape !== undefined) {
    if (
      typeof overrides.shape !== 'string' ||
      !VALID_SHAPES.has(overrides.shape as PolygonKind)
    ) {
      throw new HttpError(400, 'INVALID_OVERRIDES', 'Invalid polygon shape.');
    }
    normalized.shape = overrides.shape as PolygonKind;
  }

  if (overrides.sides !== undefined) {
    const s = Math.round(clampFinite(overrides.sides, 0, 12, 'overrides.sides'));
    if (s !== 0 && s < 3) {
      throw new HttpError(400, 'INVALID_OVERRIDES', '"overrides.sides" must be 0 (circle) or 3..12.');
    }
    normalized.sides = s;
  }

  if (overrides.solidKind !== undefined) {
    if (
      typeof overrides.solidKind !== 'string' ||
      !VALID_SOLIDS.has(overrides.solidKind as SolidKind)
    ) {
      throw new HttpError(400, 'INVALID_OVERRIDES', 'Invalid solid kind.');
    }
    normalized.solidKind = overrides.solidKind as SolidKind;
  }

  if (overrides.restingOn !== undefined) {
    if (
      typeof overrides.restingOn !== 'string' ||
      !VALID_RESTING.has(overrides.restingOn as RestingCondition)
    ) {
      throw new HttpError(400, 'INVALID_OVERRIDES', 'Invalid resting condition.');
    }
    normalized.restingOn = overrides.restingOn as RestingCondition;
  }

  if (overrides.standard !== undefined) {
    normalized.standard = parseStandard(overrides.standard);
  }

  if (overrides.baseSize !== undefined) {
    normalized.baseSize = clampFinite(overrides.baseSize, 5, 500, 'overrides.baseSize');
  }
  if (overrides.topSize !== undefined) {
    normalized.topSize = clampFinite(overrides.topSize, 0, 500, 'overrides.topSize');
  }
  if (overrides.height !== undefined) {
    normalized.height = clampFinite(overrides.height, 0, 500, 'overrides.height');
  }
  if (overrides.hA !== undefined) {
    normalized.hA = clampFinite(overrides.hA, 0, 300, 'overrides.hA');
  }
  if (overrides.dA !== undefined) {
    normalized.dA = clampFinite(overrides.dA, 0, 300, 'overrides.dA');
  }
  if (overrides.thetaHP !== undefined) {
    normalized.thetaHP = clampFinite(overrides.thetaHP, 0, 90, 'overrides.thetaHP');
  }
  if (overrides.phiVP !== undefined) {
    normalized.phiVP = clampFinite(overrides.phiVP, 0, 90, 'overrides.phiVP');
  }

  return normalized;
}

export function mergeProblemWithOverrides(
  baseProblem: ParsedProblem,
  overrides: Partial<ParsedProblem>
): ParsedProblem {
  const merged: ParsedProblem = {
    ...baseProblem,
    ...overrides,
  };

  if (typeof overrides.sides === 'number' && overrides.sides >= 3) {
    const named: Record<number, PolygonKind> = {
      3: 'triangle',
      4: 'square',
      5: 'pentagon',
      6: 'hexagon',
    };
    if (!overrides.shape) {
      merged.shape = named[overrides.sides] || 'polygon';
    }
    if (merged.category === 'line') {
      merged.category = 'solid';
    }
  }

  const meta = buildProblemTitleAndSubtitle(merged);
  return {
    ...merged,
    title: overrides.title ?? meta.title,
    subtitle: overrides.subtitle ?? meta.subtitle,
  };
}

export function parseProblemInput(body: unknown): ParsedProblem {
  if (!isPlainObject(body)) {
    throw new HttpError(400, 'INVALID_BODY', 'Request body must be a JSON object.');
  }

  let prompt = validatePromptString(body.prompt);
  const standard = parseStandard(body.standard);

  if (body.sides !== undefined) {
    const sides = Math.round(clampFinite(body.sides, 3, 12, 'sides'));
    prompt = updatePromptTextForSides(prompt, sides);
  }

  const parsed = parseEngineeringPrompt(prompt, standard);
  const overrides = normalizeOverrides(body.overrides);
  return mergeProblemWithOverrides(parsed, overrides);
}

export function resolveProblemFromBody(body: unknown): ParsedProblem {
  if (!isPlainObject(body)) {
    throw new HttpError(400, 'INVALID_BODY', 'Request body must be a JSON object.');
  }

  if (body.problem !== undefined) {
    if (!isPlainObject(body.problem)) {
      throw new HttpError(400, 'INVALID_PROBLEM', '"problem" must be an object.');
    }
    const rawPrompt =
      typeof body.problem.rawPrompt === 'string' && body.problem.rawPrompt.trim()
        ? body.problem.rawPrompt.trim()
        : 'Custom problem parameters';
    const standard = parseStandard(body.problem.standard);
    const baseline = parseEngineeringPrompt(rawPrompt, standard);
    const overrides = normalizeOverrides(body.problem);
    const merged = mergeProblemWithOverrides(baseline, overrides);
    return {
      ...merged,
      rawPrompt,
      title:
        typeof body.problem.title === 'string' && body.problem.title.trim()
          ? body.problem.title.trim()
          : merged.title,
      subtitle:
        typeof body.problem.subtitle === 'string' && body.problem.subtitle.trim()
          ? body.problem.subtitle.trim()
          : merged.subtitle,
    };
  }

  return parseProblemInput(body);
}

export function solveFromBody(body: unknown): {
  problem: ParsedProblem;
  solved: SolvedProjection;
} {
  const problem = resolveProblemFromBody(body);
  const solved = solveProjection(problem);
  return { problem, solved };
}

export function normalizeLayerVisibility(input: unknown): LayerVisibility {
  if (input === undefined) {
    return { ...DEFAULT_LAYERS };
  }
  if (!isPlainObject(input)) {
    throw new HttpError(400, 'INVALID_LAYERS', '"layers" must be an object.');
  }

  return {
    construction:
      typeof input.construction === 'boolean' ? input.construction : DEFAULT_LAYERS.construction,
    projectors:
      typeof input.projectors === 'boolean' ? input.projectors : DEFAULT_LAYERS.projectors,
    hidden: typeof input.hidden === 'boolean' ? input.hidden : DEFAULT_LAYERS.hidden,
    dimensions:
      typeof input.dimensions === 'boolean' ? input.dimensions : DEFAULT_LAYERS.dimensions,
    labels: typeof input.labels === 'boolean' ? input.labels : DEFAULT_LAYERS.labels,
    rays3D: typeof input.rays3D === 'boolean' ? input.rays3D : DEFAULT_LAYERS.rays3D,
    sideView: typeof input.sideView === 'boolean' ? input.sideView : DEFAULT_LAYERS.sideView,
  };
}

export function normalizeActiveStep(step: unknown, maxSteps: number): number {
  if (step === undefined) {
    return Math.max(1, maxSteps);
  }
  const value = Math.round(clampFinite(step, 1, 20, 'step'));
  return Math.min(Math.max(1, maxSteps), value);
}

export function sanitizeFilenameSlug(title: string): string {
  const slug = title
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
  return slug || 'projection';
}
