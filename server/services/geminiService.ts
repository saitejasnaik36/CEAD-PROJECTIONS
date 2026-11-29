/// <reference types="node" />
import fs from 'node:fs';
import path from 'node:path';
import { GoogleGenAI, Type } from '@google/genai';
import dotenv from 'dotenv';
import { solveProjection } from '../../src/engine/geometrySolver';
import { parseEngineeringPrompt } from '../../src/engine/parser';
import type {
  AiAnswerPayload,
  AiSolveResponse,
  OrthographicViewFilter,
  ParsedProblem,
  PositionStageFilter,
  ProjectionStandard,
  SolvedProjection,
} from '../../src/types/caed';
import {
  mergeProblemWithOverrides,
  normalizeOverrides,
} from './projectionService';

const DEFAULT_GEMINI_MODEL = process.env.GEMINI_MODEL || 'gemini-2.5-flash';

function readEnvFileApiKey(): string | null {
  if (process.env.CEAD_DISABLE_ENV_FILE === 'true') {
    return null;
  }
  try {
    const envPath = path.resolve(process.cwd(), '.env');
    if (!fs.existsSync(envPath)) {
      return null;
    }
    const parsed = dotenv.parse(fs.readFileSync(envPath, 'utf8'));
    const key = parsed.GEMINI_API_KEY?.trim();
    if (!key || key === 'MY_GEMINI_API_KEY') {
      return null;
    }
    return key;
  } catch {
    return null;
  }
}

export function getGeminiApiKey(apiKeyOverride?: string | null): string | null {
  if (apiKeyOverride === null) {
    return null;
  }
  if (typeof apiKeyOverride === 'string') {
    const trimmed = apiKeyOverride.trim();
    return trimmed && trimmed !== 'MY_GEMINI_API_KEY' ? trimmed : null;
  }

  const envKey = process.env.GEMINI_API_KEY?.trim();
  if (envKey && envKey !== 'MY_GEMINI_API_KEY') {
    return envKey;
  }
  return readEnvFileApiKey();
}

export function isGeminiConfigured(apiKeyOverride?: string | null): boolean {
  return getGeminiApiKey(apiKeyOverride) !== null;
}

export interface AiParseResult {
  problem: ParsedProblem;
  source: 'gemini' | 'deterministic-fallback';
  model?: string;
  warning?: string;
}

export interface AiExplainResult {
  summary: string;
  draftingChecklist: string[];
  steps: SolvedProjection['steps'];
  metrics: SolvedProjection['metrics'];
  source: 'gemini' | 'deterministic-fallback';
  model?: string;
  warning?: string;
}

function normalizePositionStage(value: unknown): PositionStageFilter {
  if (value === 1 || value === '1') return 1;
  if (value === 2 || value === '2') return 2;
  if (value === 3 || value === '3') return 3;
  return 'all';
}

function normalizeViewFilter(value: unknown): OrthographicViewFilter {
  if (value === 'fv' || value === 'tv' || value === 'sv' || value === 'all') {
    return value;
  }
  return 'all';
}

function buildDeterministicAnswer(solved: SolvedProjection): AiAnswerPayload {
  const { problem, steps, metrics } = solved;
  const quadrant =
    problem.standard === 'third-angle'
      ? 'Third Quadrant (Top View above XY, Front View below XY)'
      : 'First Quadrant (Front View above XY, Top View below XY)';

  if (problem.category === 'isometric') {
    return {
      answer: `${problem.title} (${problem.subtitle}) is projected in 3D isometric orientation along 30° receding axes with ${problem.baseSize} mm base and ${problem.height} mm vertical height.`,
      positionAnalysis: {
        quadrant: 'Isometric 30° / 30° / 90° Projection Space',
        position1:
          steps[0]?.description ||
          'Establish horizontal reference and two 30° receding isometric axes.',
        position2:
          steps[1]?.description ||
          `Construct the ${problem.baseSize} mm enclosing isometric box with ${problem.height} mm vertical height.`,
        position3:
          steps[2]?.description ||
          'Plot true-length isometric edges along the three principal axes and complete visible/hidden faces.',
      },
      draftingChecklist: steps.map(
        (s) => `Step ${s.stepNumber} (${s.title}): ${s.description}`
      ),
      recommendedPositionStage: 'all',
      recommendedViewFilter: 'all',
    };
  }

  if (problem.category === 'line') {
    const apparentNote = metrics
      .map((m) => `${m.label}: ${m.value}${m.unit ? ` ${m.unit}` : ''}`)
      .join(' · ');
    return {
      answer: `Line AB (${problem.baseSize} mm true length) has end A ${problem.hA} mm above HP and ${problem.dA} mm in front of VP, inclined at θ = ${problem.thetaHP}° to HP and φ = ${problem.phiVP}° to VP. ${apparentNote}.`,
      positionAnalysis: {
        quadrant,
        position1: `Locate end A (${problem.hA} mm above XY in FV, ${problem.dA} mm below XY in TV) and draw true length ${problem.baseSize} mm at θ = ${problem.thetaHP}° to HP.`,
        position2: `Draw true length ${problem.baseSize} mm at φ = ${problem.phiVP}° to VP in TV to obtain loci of end B.`,
        position3:
          'Rotate plan/elevation lengths onto the opposite loci to project the final foreshortened Front View (a′b′) and Top View (ab).',
      },
      draftingChecklist: steps.map(
        (s) => `Step ${s.stepNumber} (${s.title}): ${s.description}`
      ),
      recommendedPositionStage: 3,
      recommendedViewFilter: 'all',
    };
  }

  const restingDesc =
    problem.restingOn === 'corner'
      ? 'resting on one corner on HP'
      : problem.restingOn === 'edge'
        ? 'resting on one edge on HP'
        : 'resting on its base on HP';
  const tiltLabel =
    problem.category === 'plane'
      ? `surface inclined at θ = ${problem.thetaHP}° to HP`
      : `axis inclined at θ = ${problem.thetaHP}° to HP`;
  const vpLabel =
    problem.phiVP > 0
      ? `and inclined at φ = ${problem.phiVP}° to VP`
      : 'with VP inclination φ = 0° (parallel to VP)';

  return {
    answer: `${problem.title} (${problem.subtitle}) is positioned in ${problem.standard === 'third-angle' ? 'Third-Angle' : 'First-Angle'} projection, ${restingDesc} with ${tiltLabel} ${vpLabel}.`,
    positionAnalysis: {
      quadrant,
      position1:
        steps[0]?.description ||
        `Place the true shape on HP (${restingDesc}) so the Top View shows true geometry.`,
      position2:
        steps[1]?.description ||
        `Tilt in Front View to θ = ${problem.thetaHP}° to HP and project down to obtain the foreshortened Position 2 Top View.`,
      position3:
        steps.find((s) => s.title.includes('Position 3'))?.description ||
        `Rotate Position 2 Top View to φ = ${problem.phiVP}° to VP and project upward for the final Front View and Side View.`,
    },
    draftingChecklist: steps.map(
      (s) => `Step ${s.stepNumber} (${s.title}): ${s.description}`
    ),
    recommendedPositionStage: problem.phiVP > 0 ? 3 : 2,
    recommendedViewFilter: 'all',
  };
}

const GEMINI_SOLVE_SCHEMA = {
  type: Type.OBJECT,
  properties: {
    category: {
      type: Type.STRING,
      enum: ['line', 'plane', 'solid', 'isometric'],
    },
    shape: {
      type: Type.STRING,
      enum: ['polygon', 'triangle', 'square', 'pentagon', 'hexagon', 'circle'],
    },
    sides: { type: Type.INTEGER },
    solidKind: {
      type: Type.STRING,
      enum: ['prism', 'pyramid', 'cylinder', 'cone', 'cube', 'tetrahedron', 'frustum'],
    },
    baseSize: { type: Type.NUMBER },
    topSize: { type: Type.NUMBER },
    height: { type: Type.NUMBER },
    hA: { type: Type.NUMBER },
    dA: { type: Type.NUMBER },
    thetaHP: { type: Type.NUMBER },
    phiVP: { type: Type.NUMBER },
    restingOn: {
      type: Type.STRING,
      enum: ['base', 'edge', 'corner'],
    },
    recommendedPositionStage: {
      type: Type.STRING,
      enum: ['all', '1', '2', '3'],
    },
    recommendedViewFilter: {
      type: Type.STRING,
      enum: ['all', 'fv', 'tv', 'sv'],
    },
    answer: { type: Type.STRING },
    quadrant: { type: Type.STRING },
    position1: { type: Type.STRING },
    position2: { type: Type.STRING },
    position3: { type: Type.STRING },
    draftingChecklist: {
      type: Type.ARRAY,
      items: { type: Type.STRING },
    },
  },
  required: [
    'category',
    'shape',
    'sides',
    'solidKind',
    'baseSize',
    'thetaHP',
    'phiVP',
    'answer',
    'quadrant',
    'position1',
    'position2',
    'position3',
    'draftingChecklist',
  ],
};

export async function solveQuestionWithGemini(
  rawPrompt: string,
  standard: ProjectionStandard,
  options: {
    overrides?: Partial<ParsedProblem>;
    apiKey?: string | null;
  } = {}
): Promise<AiSolveResponse> {
  const deterministicParsed = parseEngineeringPrompt(rawPrompt, standard);
  const manualOverrides = options.overrides ?? {};
  const apiKey = getGeminiApiKey(options.apiKey);

  if (!apiKey) {
    const problem = mergeProblemWithOverrides(deterministicParsed, manualOverrides);
    const solved = solveProjection(problem);
    return {
      problem,
      solved,
      aiAnswer: buildDeterministicAnswer(solved),
      source: 'deterministic-fallback',
      warning: 'GEMINI_API_KEY is not configured in .env; using deterministic solver.',
    };
  }

  try {
    const ai = new GoogleGenAI({ apiKey });
    const response = await ai.models.generateContent({
      model: DEFAULT_GEMINI_MODEL,
      contents: [
        'You are an Engineering Graphics / CAED (Computer-Aided Engineering Drawing) expert.',
        'Analyze the user question, extract exact geometric parameters to project the 2D orthographic / 3D isometric views, and answer the question clearly including the 3-stage projection positions.',
        'Rules:',
        '- For circular solids (cylinder, cone), set shape="circle" and sides=0.',
        '- For polygonal solids/planes, set sides between 3 and 12 and matching shape ("triangle", "square", "pentagon", "hexagon", or "polygon").',
        '- Dimensions are in millimeters; inclinations thetaHP (to HP) and phiVP (to VP) are in degrees.',
        '- If the question only mentions HP inclination (no VP inclination), set phiVP=0 and recommendedPositionStage="2" or "all"; if both HP and VP inclinations are present, set recommendedPositionStage="3".',
        '- Keep answer and position1/position2/position3 crisp, accurate, and directly tied to the question asked.',
        `Projection standard: ${standard}`,
        `Question: "${rawPrompt}"`,
      ].join('\n'),
      config: {
        temperature: 0.15,
        responseMimeType: 'application/json',
        responseSchema: GEMINI_SOLVE_SCHEMA,
      },
    });

    const text = response.text?.trim();
    if (!text) {
      throw new Error('Gemini returned an empty response.');
    }

    const parsedJson = JSON.parse(text) as Record<string, unknown>;
    const geminiOverrides = normalizeOverrides(parsedJson);
    const problem = mergeProblemWithOverrides(deterministicParsed, {
      ...geminiOverrides,
      ...manualOverrides,
      standard,
    });
    const solved = solveProjection(problem);
    const fallbackAnswer = buildDeterministicAnswer(solved);

    const checklist = Array.isArray(parsedJson.draftingChecklist)
      ? parsedJson.draftingChecklist.filter(
          (item): item is string => typeof item === 'string' && item.trim().length > 0
        )
      : fallbackAnswer.draftingChecklist;

    const aiAnswer: AiAnswerPayload = {
      answer:
        typeof parsedJson.answer === 'string' && parsedJson.answer.trim()
          ? parsedJson.answer.trim()
          : fallbackAnswer.answer,
      positionAnalysis: {
        quadrant:
          typeof parsedJson.quadrant === 'string' && parsedJson.quadrant.trim()
            ? parsedJson.quadrant.trim()
            : fallbackAnswer.positionAnalysis.quadrant,
        position1:
          typeof parsedJson.position1 === 'string' && parsedJson.position1.trim()
            ? parsedJson.position1.trim()
            : fallbackAnswer.positionAnalysis.position1,
        position2:
          typeof parsedJson.position2 === 'string' && parsedJson.position2.trim()
            ? parsedJson.position2.trim()
            : fallbackAnswer.positionAnalysis.position2,
        position3:
          typeof parsedJson.position3 === 'string' && parsedJson.position3.trim()
            ? parsedJson.position3.trim()
            : fallbackAnswer.positionAnalysis.position3,
      },
      draftingChecklist: checklist.length > 0 ? checklist : fallbackAnswer.draftingChecklist,
      recommendedPositionStage: normalizePositionStage(parsedJson.recommendedPositionStage),
      recommendedViewFilter: normalizeViewFilter(parsedJson.recommendedViewFilter),
    };

    return {
      problem,
      solved,
      aiAnswer,
      source: 'gemini',
      model: DEFAULT_GEMINI_MODEL,
    };
  } catch (err) {
    const problem = mergeProblemWithOverrides(deterministicParsed, manualOverrides);
    const solved = solveProjection(problem);
    return {
      problem,
      solved,
      aiAnswer: buildDeterministicAnswer(solved),
      source: 'deterministic-fallback',
      warning: `Gemini request failed (${err instanceof Error ? err.message : 'unknown error'}); used deterministic fallback.`,
    };
  }
}

export async function parsePromptWithGemini(
  rawPrompt: string,
  standard: ProjectionStandard,
  options: { apiKey?: string | null } = {}
): Promise<AiParseResult> {
  const result = await solveQuestionWithGemini(rawPrompt, standard, options);
  return {
    problem: result.problem,
    source: result.source,
    ...(result.model ? { model: result.model } : {}),
    ...(result.warning ? { warning: result.warning } : {}),
  };
}

export async function explainProjectionWithGemini(
  solved: SolvedProjection,
  options: { apiKey?: string | null } = {}
): Promise<AiExplainResult> {
  const apiKey = getGeminiApiKey(options.apiKey);
  const fallback = buildDeterministicAnswer(solved);

  if (!apiKey) {
    return {
      summary: fallback.answer,
      draftingChecklist: fallback.draftingChecklist,
      steps: solved.steps,
      metrics: solved.metrics,
      source: 'deterministic-fallback',
      warning: 'GEMINI_API_KEY is not configured; returned deterministic construction steps.',
    };
  }

  try {
    const ai = new GoogleGenAI({ apiKey });
    const response = await ai.models.generateContent({
      model: DEFAULT_GEMINI_MODEL,
      contents: [
        'Provide a concise engineering graphics drafting guide for this solved projection.',
        `Problem: ${solved.problem.rawPrompt}`,
        `Title: ${solved.problem.title} (${solved.problem.subtitle})`,
        `Standard: ${solved.problem.standard}`,
        `Metrics: ${solved.metrics.map((m) => `${m.label}=${m.value}${m.unit ? ` ${m.unit}` : ''}`).join(', ')}`,
        `Steps: ${solved.steps.map((s) => `${s.stepNumber}. ${s.title}: ${s.description}`).join(' | ')}`,
      ].join('\n'),
      config: {
        temperature: 0.2,
        responseMimeType: 'application/json',
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            summary: { type: Type.STRING },
            draftingChecklist: {
              type: Type.ARRAY,
              items: { type: Type.STRING },
            },
          },
          required: ['summary', 'draftingChecklist'],
        },
      },
    });

    const text = response.text?.trim();
    if (!text) {
      return {
        summary: fallback.answer,
        draftingChecklist: fallback.draftingChecklist,
        steps: solved.steps,
        metrics: solved.metrics,
        source: 'deterministic-fallback',
        warning: 'Gemini returned an empty explanation; returned deterministic steps.',
      };
    }

    const parsed = JSON.parse(text) as {
      summary?: unknown;
      draftingChecklist?: unknown;
    };

    return {
      summary:
        typeof parsed.summary === 'string' && parsed.summary.trim()
          ? parsed.summary.trim()
          : fallback.answer,
      draftingChecklist: Array.isArray(parsed.draftingChecklist)
        ? parsed.draftingChecklist.filter(
            (item): item is string => typeof item === 'string' && item.trim().length > 0
          )
        : fallback.draftingChecklist,
      steps: solved.steps,
      metrics: solved.metrics,
      source: 'gemini',
      model: DEFAULT_GEMINI_MODEL,
    };
  } catch (err) {
    return {
      summary: fallback.answer,
      draftingChecklist: fallback.draftingChecklist,
      steps: solved.steps,
      metrics: solved.metrics,
      source: 'deterministic-fallback',
      warning: `Gemini explain failed (${err instanceof Error ? err.message : 'unknown error'}); returned deterministic steps.`,
    };
  }
}
