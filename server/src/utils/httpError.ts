import { z } from 'zod';

export type HttpErrorCode =
  | 'VALIDATION_ERROR'
  | 'NOT_FOUND'
  | 'UNAUTHORIZED'
  | 'FORBIDDEN'
  | 'CONFLICT'
  | 'RATE_LIMITED'
  | 'DATABASE_UNAVAILABLE'
  /** Auth cannot operate because server configuration is missing/invalid. */
  | 'AUTH_NOT_CONFIGURED'
  | 'AI_PIPELINE_ERROR'
  | 'INTERNAL_ERROR';

const STATUS_BY_CODE: Record<HttpErrorCode, number> = {
  VALIDATION_ERROR: 422,
  NOT_FOUND: 404,
  UNAUTHORIZED: 401,
  FORBIDDEN: 403,
  CONFLICT: 409,
  RATE_LIMITED: 429,
  DATABASE_UNAVAILABLE: 503,
  AUTH_NOT_CONFIGURED: 503,
  AI_PIPELINE_ERROR: 502,
  INTERNAL_ERROR: 500,
};

/**
 * Error type shared by every layer. `details` is a zod-style issue list that the
 * client can render field-by-field (the landing page never shows it, but the
 * authoring tools and future admin surface do).
 */
export class HttpError extends Error {
  public readonly status: number;
  public readonly code: HttpErrorCode;
  public readonly details: ReadonlyArray<{ path: string; message: string }> | undefined;

  constructor(
    code: HttpErrorCode,
    message: string,
    options: { status?: number; details?: ReadonlyArray<{ path: string; message: string }> } = {},
  ) {
    super(message);
    this.name = 'HttpError';
    this.code = code;
    this.status = options.status ?? STATUS_BY_CODE[code];
    this.details = options.details;
    Error.captureStackTrace?.(this, HttpError);
  }

  static notFound(resource: string, id?: string): HttpError {
    return new HttpError('NOT_FOUND', id ? `${resource} "${id}" was not found.` : `${resource} was not found.`);
  }

  static fromZod(error: z.ZodError): HttpError {
    return new HttpError('VALIDATION_ERROR', 'The request payload failed schema validation.', {
      details: error.issues.map((issue) => ({
        path: issue.path.join('.') || '(root)',
        message: issue.message,
      })),
    });
  }
}

/** Normalises anything thrown in an async handler into an HttpError. */
export const toHttpError = (error: unknown): HttpError => {
  if (error instanceof HttpError) return error;
  if (error instanceof z.ZodError) return HttpError.fromZod(error);

  /* body-parser errors carry a 4xx status and a `type`; map them to clean,
     non-leaky client errors instead of a 500 that echoes parser internals. */
  const parserError = error as { status?: number; type?: string };
  if (parserError.type === 'entity.too.large') {
    return new HttpError('VALIDATION_ERROR', 'The request body is too large.', { status: 413 });
  }
  if (parserError.type === 'entity.parse.failed') {
    return new HttpError('VALIDATION_ERROR', 'The request body is not valid JSON.', { status: 400 });
  }
  if (typeof parserError.status === 'number' && parserError.status >= 400 && parserError.status < 500) {
    return new HttpError('VALIDATION_ERROR', 'The request could not be processed.', { status: parserError.status });
  }

  /* MongoDB unreachable mid-request (dropped connection, server selection
     timeout, buffering while disconnected) is a clear, retryable 503 — not a
     500. The auth/history store guards catch the not-connected case up front;
     this covers the race where the database drops during an operation. */
  const errorName = error instanceof Error ? error.name : '';
  const errorMessage = error instanceof Error ? error.message : '';
  if (
    errorName.startsWith('Mongo') ||
    /buffering timed out|connection.*(closed|timed out)|server selection/i.test(errorMessage)
  ) {
    return new HttpError(
      'DATABASE_UNAVAILABLE',
      'The server database is temporarily unreachable. Please try again in a few minutes.',
    );
  }

  const message = error instanceof Error ? error.message : 'Unexpected server error.';
  return new HttpError('INTERNAL_ERROR', message, { status: 500 });
};
