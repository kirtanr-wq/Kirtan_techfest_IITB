/**
 * Backend-only BharatGen Param 2 Embedding Integration Adapter.
 *
 * STRICT COMPLIANCE RULES:
 * - Never exposes API credentials to the frontend.
 * - Never uses Gemini, OpenAI, Claude, or any other LLM.
 * - Never fakes a successful Param 2 API response when credentials or endpoint fail.
 */

import type { Param2ErrorCode } from '../src/engine/types.ts';

export type { Param2ErrorCode };

export const DEFAULT_PARAM2_API_URL =
  'https://api-3cf4b59f.bharatgen.com/v1/embeddings';
export const DEFAULT_PARAM2_MODEL_ID = 'param2-embedding';

export interface Param2Status {
  configured: boolean;
  credentialsConfigured: boolean;
  liveVerified: boolean;
  liveStatus: 'verified' | 'unreachable' | 'unconfigured';
  httpStatus: number | null;
  dimensions: number | null;
  endpointHost: string | null;
  modelId: string | null;
  status: 'ready' | 'degraded' | 'pending_configuration';
  fallbackActive: boolean;
  errorCode?: Param2ErrorCode;
  notice: string;
  error?: string;
  checkedAt?: string;
}

export interface Param2EmbeddingResult {
  success: boolean;
  provider: 'param2_live' | 'unavailable';
  embeddings: number[][];
  dimensions: number;
  httpStatus?: number | null;
  latencyMs?: number;
  attempts?: number;
  initialError?: string;
  retrySucceeded?: boolean;
  errorCode?: Param2ErrorCode;
  error?: string;
}

function getAdapterConfig(): {
  apiKey: string;
  apiUrl: string;
  modelId: string;
} {
  const apiKey = (process.env.PARAM2_API_KEY ?? '').trim();
  const apiUrl =
    (process.env.PARAM2_API_URL ?? '').trim() || DEFAULT_PARAM2_API_URL;
  const modelId =
    (process.env.PARAM2_MODEL_ID ?? '').trim() || DEFAULT_PARAM2_MODEL_ID;
  return { apiKey, apiUrl, modelId };
}

function validateEndpointUrl(rawUrl: string): URL | null {
  try {
    const parsed = new URL(rawUrl);
    if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') {
      return null;
    }
    return parsed;
  } catch {
    return null;
  }
}

function sanitizeDiagnosticText(raw: string): string {
  return raw
    .replace(/Bearer\s+[A-Za-z0-9._-]+/gi, 'Bearer [REDACTED]')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 220);
}

export function classifyParam2HttpError(
  status: number,
  bodyText: string
): Param2ErrorCode {
  const lower = bodyText.toLowerCase();
  const mentionsExpiry =
    lower.includes('expired') ||
    lower.includes('expir') ||
    lower.includes('window') ||
    lower.includes('deactivated') ||
    lower.includes('revoked') ||
    lower.includes('quota exceeded') ||
    lower.includes('credit') ||
    lower.includes('subscription');

  if (status === 401) {
    return mentionsExpiry ? 'access_expired' : 'auth_failed';
  }
  if (status === 403 || status === 410) {
    return 'access_expired';
  }
  if (status === 429 && mentionsExpiry) {
    return 'access_expired';
  }
  if (status === 504 || status === 408) {
    return 'timeout';
  }
  if (status >= 500) {
    return 'http_5xx';
  }
  if (status >= 400) {
    return 'http_4xx';
  }
  return 'invalid_response';
}

function classifyParam2FetchError(err: unknown): {
  errorCode: Param2ErrorCode;
  message: string;
} {
  if (err instanceof Error) {
    const lowerName = err.name.toLowerCase();
    const lowerMsg = err.message.toLowerCase();
    if (
      lowerName === 'aborterror' ||
      lowerName === 'timeouterror' ||
      lowerMsg.includes('abort') ||
      lowerMsg.includes('timed out') ||
      lowerMsg.includes('timeout')
    ) {
      return {
        errorCode: 'timeout',
        message: 'Param 2 request timed out after waiting for the embedding endpoint.',
      };
    }
    return {
      errorCode: 'network_unreachable',
      message: `Param 2 network request failed: ${sanitizeDiagnosticText(err.message)}`,
    };
  }
  return {
    errorCode: 'network_unreachable',
    message: 'Param 2 network request failed due to an unknown transport error.',
  };
}

export function getParam2Status(): Param2Status {
  const { apiKey, apiUrl, modelId } = getAdapterConfig();

  if (!apiKey) {
    return {
      configured: false,
      credentialsConfigured: false,
      liveVerified: false,
      liveStatus: 'unconfigured',
      httpStatus: null,
      dimensions: null,
      endpointHost: null,
      modelId: modelId || null,
      status: 'pending_configuration',
      fallbackActive: true,
      errorCode: 'unconfigured',
      notice:
        'PARAM2_API_KEY is not configured on the server. Deterministic cross-lingual lexical baseline remains active.',
    };
  }

  const parsed = validateEndpointUrl(apiUrl);
  if (!parsed) {
    return {
      configured: false,
      credentialsConfigured: true,
      liveVerified: false,
      liveStatus: 'unconfigured',
      httpStatus: null,
      dimensions: null,
      endpointHost: null,
      modelId: modelId || null,
      status: 'pending_configuration',
      fallbackActive: true,
      errorCode: 'unconfigured',
      notice:
        'PARAM2_API_URL is invalid (must be http:// or https://). Live Param 2 adapter disabled; offline lexical baseline active.',
    };
  }

  return {
    configured: true,
    credentialsConfigured: true,
    liveVerified: false,
    liveStatus: 'unreachable',
    httpStatus: null,
    dimensions: null,
    endpointHost: parsed.host,
    modelId: modelId || null,
    status: 'ready',
    fallbackActive: false,
    notice: `Param 2 Embedding adapter configured for host ${parsed.host} (model ${modelId}).`,
  };
}

/**
 * Calls the configured BharatGen Param 2 Embedding endpoint on the backend.
 * Does NOT invent an endpoint or fabricate vectors when unconfigured or failing.
 */
export async function generateParam2Embeddings(
  texts: string[]
): Promise<Param2EmbeddingResult> {
  if (texts.length === 0) {
    return {
      success: false,
      provider: 'unavailable',
      embeddings: [],
      dimensions: 0,
      httpStatus: null,
      errorCode: 'http_4xx',
      error: 'At least one input text is required for Param 2 embeddings.',
    };
  }

  const { apiKey, apiUrl, modelId } = getAdapterConfig();

  if (!apiKey || !apiUrl) {
    console.warn(
      `[param2Adapter] Skipping embedding call (batch=${texts.length}): PARAM2_API_KEY is not configured.`
    );
    return {
      success: false,
      provider: 'unavailable',
      embeddings: [],
      dimensions: 0,
      httpStatus: null,
      errorCode: 'unconfigured',
      error: 'PARAM2_API_KEY and PARAM2_API_URL are not configured on the server.',
    };
  }

  const parsed = validateEndpointUrl(apiUrl);
  if (!parsed) {
    console.warn(
      `[param2Adapter] Invalid PARAM2_API_URL configured; disabling live call.`
    );
    return {
      success: false,
      provider: 'unavailable',
      embeddings: [],
      dimensions: 0,
      httpStatus: null,
      errorCode: 'unconfigured',
      error: 'Configured PARAM2_API_URL is not a valid HTTP/HTTPS URL.',
    };
  }

  const MAX_ATTEMPTS = 2;
  const REQUEST_TIMEOUT_MS = 20000;
  let lastError = 'Unknown network failure';
  let lastErrorCode: Param2ErrorCode = 'network_unreachable';
  let initialError: string | undefined;
  let lastHttpStatus: number | null = null;
  let attemptsUsed = 0;
  const startedAt = performance.now();

  for (let attempt = 1; attempt <= MAX_ATTEMPTS; attempt++) {
    attemptsUsed = attempt;
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);

    try {
      const payload: Record<string, unknown> = {
        input: texts,
        model: modelId,
      };

      const response = await fetch(parsed.toString(), {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${apiKey}`,
        },
        body: JSON.stringify(payload),
        signal: controller.signal,
      });

      lastHttpStatus = response.status;

      if (!response.ok) {
        const errBody = await response.text().catch(() => '');
        const cleanBody = sanitizeDiagnosticText(errBody);
        lastErrorCode = classifyParam2HttpError(response.status, cleanBody);
        lastError = `Param 2 endpoint returned HTTP ${response.status}: ${cleanBody || response.statusText}`;
        if (attempt === 1) initialError = lastError;
        console.warn(
          `[param2Adapter] Upstream HTTP ${response.status} (${lastErrorCode}) host=${parsed.host} model=${modelId} batch=${texts.length} attempt=${attempt}/${MAX_ATTEMPTS}: ${cleanBody || response.statusText}`
        );
        const retryable =
          response.status === 429 ||
          response.status === 502 ||
          response.status === 503 ||
          response.status === 504;
        if (retryable && attempt < MAX_ATTEMPTS) {
          await new Promise((resolve) => setTimeout(resolve, 350));
          continue;
        }
        return {
          success: false,
          provider: 'unavailable',
          embeddings: [],
          dimensions: 0,
          httpStatus: response.status,
          latencyMs: Math.round(performance.now() - startedAt),
          attempts: attemptsUsed,
          initialError,
          retrySucceeded: false,
          errorCode: lastErrorCode,
          error: lastError,
        };
      }

      let json: Record<string, unknown>;
      try {
        const parsedJson = (await response.json()) as unknown;
        if (!parsedJson || typeof parsedJson !== 'object' || Array.isArray(parsedJson)) {
          throw new Error('Top-level JSON payload is not an object.');
        }
        json = parsedJson as Record<string, unknown>;
      } catch (parseErr) {
        const schemaErr = `Param 2 endpoint returned HTTP ${response.status} with invalid JSON response (${parseErr instanceof Error ? sanitizeDiagnosticText(parseErr.message) : 'parse error'}).`;
        console.error(
          `[param2Adapter] Invalid JSON response host=${parsed.host} model=${modelId} status=${response.status}: ${schemaErr}`
        );
        return {
          success: false,
          provider: 'unavailable',
          embeddings: [],
          dimensions: 0,
          httpStatus: response.status,
          latencyMs: Math.round(performance.now() - startedAt),
          attempts: attemptsUsed,
          initialError: initialError ?? schemaErr,
          retrySucceeded: false,
          errorCode: 'invalid_response',
          error: schemaErr,
        };
      }

      let vectors: number[][] = [];

      const isNumericVector = (v: unknown): v is number[] =>
        Array.isArray(v) &&
        v.length > 0 &&
        v.every((n) => typeof n === 'number' && Number.isFinite(n));

      // Support OpenAI-compatible ({ data: [{ index, embedding }] }) or flat vector payloads without fabricating
      if (Array.isArray(json.data)) {
        const sortedData = [...json.data].sort((a, b) => {
          const ai =
            typeof (a as { index?: unknown }).index === 'number'
              ? (a as { index: number }).index
              : 0;
          const bi =
            typeof (b as { index?: unknown }).index === 'number'
              ? (b as { index: number }).index
              : 0;
          return ai - bi;
        });
        vectors = sortedData
          .map((item) => (item as { embedding?: unknown }).embedding)
          .filter(isNumericVector);
      } else if (Array.isArray(json.embeddings)) {
        vectors = json.embeddings.filter(isNumericVector);
      } else if (isNumericVector(json.embedding)) {
        vectors = [json.embedding];
      }

      const expectedDim = vectors[0]?.length ?? 0;
      if (
        vectors.length !== texts.length ||
        expectedDim === 0 ||
        vectors.some((v) => v.length !== expectedDim)
      ) {
        const schemaErr = `Param 2 endpoint response did not match expected embedding vector array schema (expected ${texts.length} vectors, got ${vectors.length}, dim=${expectedDim}).`;
        console.error(
          `[param2Adapter] Schema mismatch host=${parsed.host} model=${modelId}: ${schemaErr}`
        );
        return {
          success: false,
          provider: 'unavailable',
          embeddings: [],
          dimensions: 0,
          httpStatus: response.status,
          latencyMs: Math.round(performance.now() - startedAt),
          attempts: attemptsUsed,
          initialError: initialError ?? schemaErr,
          retrySucceeded: false,
          errorCode: 'invalid_response',
          error: schemaErr,
        };
      }

      const latencyMs = Math.round(performance.now() - startedAt);
      console.info(
        `[param2Adapter] Embedding success host=${parsed.host} model=${modelId} batch=${texts.length} dim=${expectedDim} status=${response.status} latency=${latencyMs}ms`
      );

      return {
        success: true,
        provider: 'param2_live',
        embeddings: vectors,
        dimensions: expectedDim,
        httpStatus: response.status,
        latencyMs,
        attempts: attemptsUsed,
        initialError,
        retrySucceeded: attemptsUsed > 1,
      };
    } catch (err) {
      const classified = classifyParam2FetchError(err);
      lastErrorCode = classified.errorCode;
      lastError = classified.message;
      if (attempt === 1) initialError = lastError;
      lastHttpStatus = null;
      console.warn(
        `[param2Adapter] Transport failure (${lastErrorCode}) host=${parsed.host} model=${modelId} batch=${texts.length} attempt=${attempt}/${MAX_ATTEMPTS}: ${lastError}`
      );
      if (attempt < MAX_ATTEMPTS) {
        await new Promise((resolve) => setTimeout(resolve, 350));
        continue;
      }
    } finally {
      clearTimeout(timeout);
    }
  }

  return {
    success: false,
    provider: 'unavailable',
    embeddings: [],
    dimensions: 0,
    httpStatus: lastHttpStatus,
    latencyMs: Math.round(performance.now() - startedAt),
    attempts: attemptsUsed,
    initialError,
    retrySucceeded: false,
    errorCode: lastErrorCode,
    error: lastError,
  };
}

/**
 * Verifies both server-side Param 2 configuration and live API reachability.
 * Never reports offline lexical fallback as a live API success.
 */
export async function checkParam2LiveStatus(): Promise<Param2Status> {
  const base = getParam2Status();
  const checkedAt = new Date().toISOString();

  if (!base.configured) {
    return { ...base, checkedAt };
  }

  const probe = await generateParam2Embeddings([
    'Navapur infrastructure health check',
  ]);

  if (probe.success) {
    return {
      ...base,
      credentialsConfigured: true,
      liveVerified: true,
      liveStatus: 'verified',
      httpStatus: probe.httpStatus ?? 200,
      dimensions: probe.dimensions,
      status: 'ready',
      fallbackActive: false,
      errorCode: undefined,
      checkedAt,
      notice: `Param 2 live API verified (HTTP ${probe.httpStatus ?? 200}, ${probe.dimensions}d vectors, model ${base.modelId}) on ${base.endpointHost}.`,
    };
  }

  return {
    ...base,
    credentialsConfigured: true,
    liveVerified: false,
    liveStatus: 'unreachable',
    httpStatus: probe.httpStatus ?? null,
    dimensions: null,
    status: 'degraded',
    fallbackActive: true,
    errorCode: probe.errorCode ?? 'network_unreachable',
    error: probe.error,
    checkedAt,
    notice: `Credentials configured for ${base.endpointHost}, but live Param 2 request failed (${probe.error ?? 'Unknown error'}). Offline lexical baseline fallback remains active.`,
  };
}
