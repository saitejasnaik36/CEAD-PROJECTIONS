/// <reference types="node" />
import { Router, type Request, type Response } from 'express';
import { ALL_SAMPLE_PROBLEMS, HERO_SAMPLE_CHIPS } from '../../src/data/sampleProblems';
import { asyncHandler, HttpError } from '../middleware/errorHandler';
import { renderProjectionDXF, renderProjectionSVG } from '../services/exportRenderer';
import {
  normalizeActiveStep,
  normalizeLayerVisibility,
  parseProblemInput,
  sanitizeFilenameSlug,
  solveFromBody,
} from '../services/projectionService';

function handleExport(format: 'svg' | 'dxf') {
  return (req: Request, res: Response): void => {
    const body = (req.body ?? {}) as Record<string, unknown>;
    const { problem, solved } = solveFromBody(body);
    const layers = normalizeLayerVisibility(body.layers);
    const activeStep = normalizeActiveStep(body.step, solved.steps.length);
    const slug = sanitizeFilenameSlug(problem.title);
    const filename = `caed-${slug}.${format}`;

    const content =
      format === 'svg'
        ? renderProjectionSVG(solved, activeStep, layers)
        : renderProjectionDXF(solved, activeStep, layers);
    const mimeType =
      format === 'svg' ? 'image/svg+xml; charset=utf-8' : 'application/dxf; charset=utf-8';

    if (req.query.format === 'json') {
      res.json({
        filename,
        mimeType,
        step: activeStep,
        layers,
        content,
      });
      return;
    }

    res.setHeader('Content-Type', mimeType);
    res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);
    res.send(content);
  };
}

export function createProjectionsRouter(): Router {
  const router = Router();

  router.get('/samples', (req, res) => {
    const category =
      typeof req.query.category === 'string' ? req.query.category.trim().toLowerCase() : '';
    const difficulty =
      typeof req.query.difficulty === 'string' ? req.query.difficulty.trim().toLowerCase() : '';
    const query = typeof req.query.q === 'string' ? req.query.q.trim().toLowerCase() : '';
    const featuredOnly = req.query.featured === 'true';

    let items = featuredOnly ? [...HERO_SAMPLE_CHIPS] : [...ALL_SAMPLE_PROBLEMS];

    if (category) {
      items = items.filter((item) => item.category.toLowerCase() === category);
    }
    if (difficulty) {
      items = items.filter((item) => item.difficulty.toLowerCase() === difficulty);
    }
    if (query) {
      items = items.filter(
        (item) =>
          item.shortTitle.toLowerCase().includes(query) ||
          item.prompt.toLowerCase().includes(query) ||
          item.keySpecs.toLowerCase().includes(query)
      );
    }

    res.json({
      count: items.length,
      items,
    });
  });

  router.get('/samples/:id', (req, res) => {
    const item = ALL_SAMPLE_PROBLEMS.find((sample) => sample.id === req.params.id);
    if (!item) {
      throw new HttpError(404, 'SAMPLE_NOT_FOUND', `Sample problem "${req.params.id}" was not found.`);
    }
    res.json({ item });
  });

  router.post(
    '/parse',
    asyncHandler((req, res) => {
      const problem = parseProblemInput(req.body);
      res.json({ problem });
    })
  );

  router.post(
    '/solve',
    asyncHandler((req, res) => {
      const result = solveFromBody(req.body);
      res.json(result);
    })
  );

  router.post('/export/svg', asyncHandler(handleExport('svg')));
  router.post('/export/dxf', asyncHandler(handleExport('dxf')));

  return router;
}
