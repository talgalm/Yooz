import express, { type ErrorRequestHandler, type RequestHandler } from 'express';

export const ROUTES_WITH_OWN_JSON_LIMIT = [
  /^\/api\/admin\/knowledge\/documents\/text\/?$/i,
  /^\/api\/admin\/ai-agent\/requests\/[^/]+\/(plan|save)\/?$/i,
];

export function jsonExcept(routes: RegExp[], options?: Parameters<typeof express.json>[0]): RequestHandler {
  const parse = express.json(options);
  return (req, res, next) => {
    if (routes.some((route) => route.test(req.path))) next();
    else parse(req, res, next);
  };
}

function isTooLargeBody(err: unknown): err is { limit?: number } {
  const failure = err as { type?: string; code?: string } | null;
  return failure?.type === 'entity.too.large' || failure?.code === 'LIMIT_FILE_SIZE';
}

export const tooLargeBody: ErrorRequestHandler = (err, _req, res, next) => {
  if (!isTooLargeBody(err)) {
    next(err);
    return;
  }
  if (!res.headersSent) res.status(413).json({ error: 'too_large', limitBytes: err.limit });
};
