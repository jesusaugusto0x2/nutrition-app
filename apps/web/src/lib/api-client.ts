import { type ApiError, apiErrorSchema } from '@nutri/schemas';
import { z } from 'zod';

const API_PREFIX = '/api';

/**
 * Thrown for any non-2xx response. `body` follows the shared ApiError shape;
 * `retryAfterSeconds` comes from the `Retry-After` header of a 429.
 */
export class ApiClientError extends Error {
  constructor(
    readonly status: number,
    readonly body: ApiError | null,
    readonly retryAfterSeconds: number | null = null,
  ) {
    super(body?.message ?? `Request failed with status ${status}`);
    this.name = 'ApiClientError';
  }
}

/**
 * Typed HTTP client for the API. Every response is validated against a
 * schema from @nutri/schemas, so the UI only sees data matching the shared
 * contract.
 */
export const apiClient = {
  get<TSchema extends z.ZodType>(path: string, schema: TSchema) {
    return request(path, schema, { method: 'GET' });
  },

  post<TSchema extends z.ZodType>(
    path: string,
    body: unknown,
    schema: TSchema,
  ) {
    return request(path, schema, {
      method: 'POST',
      body: JSON.stringify(body),
    });
  },

  /** For endpoints that answer without a body (202, 204). */
  async postEmpty(path: string, body?: unknown): Promise<void> {
    await request(path, z.unknown(), {
      method: 'POST',
      body: JSON.stringify(body),
    });
  },

  /** For endpoints that remove a record and answer 204 without a body. */
  async delete(path: string): Promise<void> {
    await request(path, z.unknown(), { method: 'DELETE' });
  },

  put<TSchema extends z.ZodType>(path: string, body: unknown, schema: TSchema) {
    return request(path, schema, {
      method: 'PUT',
      body: JSON.stringify(body),
    });
  },

  patch<TSchema extends z.ZodType>(
    path: string,
    body: unknown,
    schema: TSchema,
  ) {
    return request(path, schema, {
      method: 'PATCH',
      body: JSON.stringify(body),
    });
  },
};

async function request<TSchema extends z.ZodType>(
  path: string,
  schema: TSchema,
  init: RequestInit,
): Promise<z.output<TSchema>> {
  const response = await fetch(`${API_PREFIX}${path}`, {
    ...init,
    headers: {
      Accept: 'application/json',
      ...(init.body ? { 'Content-Type': 'application/json' } : {}),
    },
  });

  if (!response.ok) {
    const parsed = apiErrorSchema.safeParse(await readJson(response));
    throw new ApiClientError(
      response.status,
      parsed.success ? parsed.data : null,
      readRetryAfter(response),
    );
  }

  return schema.parse(await readJson(response));
}

/** The API sends seconds; the HTTP-date form of the header is not used. */
function readRetryAfter(response: Response): number | null {
  const seconds = Number(response.headers.get('Retry-After') ?? Number.NaN);
  return Number.isInteger(seconds) && seconds > 0 ? seconds : null;
}

async function readJson(response: Response): Promise<unknown> {
  try {
    return await response.json();
  } catch {
    return null;
  }
}
