import type { Request, Response } from 'express';
import requestLoggerMiddleware from '../request-logger-middleware';
import type { Logger } from '../../../config/logger/logger';

describe('requestLoggerMiddleware', () => {
  const logger = {
    info: jest.fn()
  } as unknown as Logger;

  const createRequest = (overrides: Partial<Request> = {}): Request => ({
    method: 'GET',
    originalUrl: '/test',
    ...overrides
  } as Request);

  const createResponse = (): Response => ({ } as Response);

  beforeEach(() => {
    jest.clearAllMocks();
  });

  it('logs the incoming request and calls next', () => {
    const req = createRequest();
    const res = createResponse();
    const next = jest.fn();

    const middleware = requestLoggerMiddleware(logger);
    middleware(req, res, next);

    expect(logger.info).toHaveBeenCalledWith(expect.objectContaining({
      actor: 'unknown',
      className: 'Middleware',
      method: 'requestLoggerMiddleware',
      logMessage: 'Incoming request: GET /test',
      req
    }));
    expect(next).toHaveBeenCalledTimes(1);
  });

  it('uses originalUrl when available, falling back to url otherwise', () => {
    const req = createRequest({ originalUrl: undefined, url: '/fallback' });
    const res = createResponse();
    const next = jest.fn();

    const middleware = requestLoggerMiddleware(logger);
    middleware(req, res, next);

    expect(logger.info).toHaveBeenCalledWith(expect.objectContaining({
      logMessage: 'Incoming request: GET /fallback'
    }));
  });
});

