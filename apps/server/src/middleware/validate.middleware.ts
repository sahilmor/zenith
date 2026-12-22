import type { Request, RequestHandler } from 'express';
import type { ZodType } from 'zod';

type Parsed = Partial<Pick<Request, 'body' | 'params' | 'query'>>;

export const validate =
  (schema: ZodType): RequestHandler =>
  (request, _response, next) => {
    // The schema decides the shapes; Express types only know raw strings.
    const parsed = schema.parse({
      body: request.body,
      cookies: request.cookies,
      params: request.params,
      query: request.query,
    }) as Parsed;
    request.body = parsed.body ?? request.body;
    request.params = parsed.params ?? request.params;
    request.query = parsed.query ?? request.query;
    next();
  };
