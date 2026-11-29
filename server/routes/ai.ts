/// <reference types="node" />
import { Router } from 'express';
import { solveProjection } from '../../src/engine/geometrySolver';
import { updatePromptTextForSides } from '../../src/engine/parser';
import { asyncHandler, HttpError } from '../middleware/errorHandler';
import {
  explainProjectionWithGemini,
  parsePromptWithGemini,
  solveQuestionWithGemini,
} from '../services/geminiService';
import {
  normalizeOverrides,
  parseStandard,
  solveFromBody,
  validatePromptString,
} from '../services/projectionService';

export function createAiRouter(): Router {
  const router = Router();

  router.post(
    '/ai/solve',
    asyncHandler(async (req, res) => {
      if (!req.body || typeof req.body !== 'object' || Array.isArray(req.body)) {
        throw new HttpError(400, 'INVALID_BODY', 'Request body must be a JSON object.');
      }

      const body = req.body as Record<string, unknown>;
      let prompt = validatePromptString(body.prompt);
      const standard = parseStandard(body.standard);
      const overrides = normalizeOverrides(body.overrides);

      if (body.sides !== undefined) {
        if (typeof body.sides !== 'number' || !Number.isFinite(body.sides)) {
          throw new HttpError(400, 'INVALID_INPUT', '"sides" must be a finite number.');
        }
        const clamped = Math.max(3, Math.min(12, Math.round(body.sides)));
        prompt = updatePromptTextForSides(prompt, clamped);
      }

      const result = await solveQuestionWithGemini(prompt, standard, { overrides });
      res.json(result);
    })
  );

  router.post(
    '/ai/parse',
    asyncHandler(async (req, res) => {
      if (!req.body || typeof req.body !== 'object' || Array.isArray(req.body)) {
        throw new HttpError(400, 'INVALID_BODY', 'Request body must be a JSON object.');
      }

      const body = req.body as Record<string, unknown>;
      const prompt = validatePromptString(body.prompt);
      const standard = parseStandard(body.standard);
      const includeSolve = body.solve === true;

      const result = await parsePromptWithGemini(prompt, standard);
      if (includeSolve) {
        const solved = solveProjection(result.problem);
        res.json({ ...result, solved });
        return;
      }

      res.json(result);
    })
  );

  router.post(
    '/ai/explain',
    asyncHandler(async (req, res) => {
      const { problem, solved } = solveFromBody(req.body);
      const explanation = await explainProjectionWithGemini(solved);
      res.json({
        problem,
        ...explanation,
      });
    })
  );

  return router;
}
