import { AiSolveResponse, ParsedProblem, ProjectionStandard } from '../types/caed';

export interface SolveQuestionRequest {
  prompt: string;
  standard: ProjectionStandard;
  sides?: number | null;
  overrides?: Partial<ParsedProblem>;
  signal?: AbortSignal;
}

export async function solveQuestionWithApi(
  params: SolveQuestionRequest
): Promise<AiSolveResponse> {
  const payload: Record<string, unknown> = {
    prompt: params.prompt,
    standard: params.standard,
  };
  if (typeof params.sides === 'number' && params.sides >= 3 && params.sides <= 12) {
    payload.sides = params.sides;
  }
  if (params.overrides && Object.keys(params.overrides).length > 0) {
    payload.overrides = params.overrides;
  }

  const response = await fetch('/api/ai/solve', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
    signal: params.signal,
  });

  if (!response.ok) {
    let message = `Backend request failed (${response.status})`;
    try {
      const errBody = (await response.json()) as { error?: { message?: string } };
      if (errBody?.error?.message) {
        message = errBody.error.message;
      }
    } catch {
      // Ignore invalid error JSON
    }
    throw new Error(message);
  }

  return (await response.json()) as AiSolveResponse;
}
