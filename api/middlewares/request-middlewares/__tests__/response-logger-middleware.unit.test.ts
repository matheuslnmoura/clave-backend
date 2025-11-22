import type { Request, Response, NextFunction } from 'express';
import responseLoggerMiddleware from '../response-logger-middleware';
import { CustomRequestError } from '../../../exceptions/exceptions';
import type { Logger } from '../../../config/logger/logger';

type MutableResponse = Response & {
  statusCode: number;
  errorDetails?: unknown;
  getHeaders: jest.Mock;
  send: jest.Mock;
};

const createRequest = (overrides: Partial<Request> = {}): Request => ({
  method: 'GET',
  originalUrl: '/resource',
  context: { className: 'Controller', methodName: 'handler' },
  user: 'user-123',
  ...overrides
} as Request);

const createResponse = (overrides: Partial<MutableResponse> = {}): { res: MutableResponse; originalSend: jest.Mock } => {
  const res = {
    statusCode: 200,
    errorDetails: undefined,
    getHeaders: jest.fn(() => ({ 'content-type': 'application/json' }))
  } as Partial<MutableResponse>;

  const originalSend = jest.fn().mockImplementation(function(this: Response) {
    return this;
  });

  const mutableRes = {
    ...res,
    send: originalSend,
    ...overrides
  } as MutableResponse;

  return { res: mutableRes, originalSend };
};

describe('responseLoggerMiddleware', () => {
  let logger: Logger;
  let next: jest.MockedFunction<NextFunction>;

  beforeEach(() => {
    logger = {
      success: jest.fn(),
      error: jest.fn()
    } as unknown as Logger;
    next = jest.fn();
    jest.clearAllMocks();
  });

  const execute = (req: Request, res: MutableResponse): void => {
    const middleware = responseLoggerMiddleware(logger);
    middleware(req, res, next);
  };

  it('logs successful responses and calls next', () => {
    const req = createRequest();
    const { res, originalSend } = createResponse();

    execute(req, res);
    expect(next).toHaveBeenCalledTimes(1);

    const body = { ok: true };
    res.send(body);

    expect(logger.success).toHaveBeenCalledWith(expect.objectContaining({
      actor: 'user-123',
      className: 'Controller',
      method: 'handler',
      logMessage: 'Outgoing response: 200 for GET /resource',
      metadata: {
        statusCode: 200,
        headers: { 'content-type': 'application/json' },
        body
      }
    }));
    expect(logger.error).not.toHaveBeenCalled();
    expect(originalSend).toHaveBeenCalledWith(body);
  });

  it('logs error responses when errorDetails is present', () => {
    const error = new Error('failure');
    const req = createRequest({ user: undefined, context: undefined });
    const { res, originalSend } = createResponse({
      statusCode: 500,
      errorDetails: error
    });

    execute(req, res);
    res.send({ message: 'fail' });

    expect(logger.error).toHaveBeenCalledWith(expect.objectContaining({
      actor: 'unknown',
      className: 'Middleware',
      method: 'responseLoggerMiddleware',
      metadata: {
        error: {
          customRequestError: false,
          message: 'failure',
          name: 'Error'
        }
      }
    }));
    expect(logger.success).not.toHaveBeenCalled();
    expect(originalSend).toHaveBeenCalledWith({ message: 'fail' });
  });

  it('logs CustomRequestError metadata including status code and code', () => {
    const customError = new CustomRequestError({
      message: 'Forbidden',
      statusCode: 403,
      code: 'FORBIDDEN'
    });
    const req = createRequest();
    const { res } = createResponse({
      statusCode: 403,
      errorDetails: customError
    });

    execute(req, res);
    res.send({ message: 'forbidden' });

    expect(logger.error).toHaveBeenCalledWith(expect.objectContaining({
      metadata: {
        error: {
          customRequestError: true,
          message: 'Forbidden',
          name: customError.name,
          statusCode: 403,
          code: 'FORBIDDEN'
        }
      }
    }));
  });

  it('logs non-Error error details as-is', () => {
    const rawError = { type: 'validation', message: 'Invalid' };
    const req = createRequest();
    const { res } = createResponse({
      statusCode: 422,
      errorDetails: rawError
    });

    execute(req, res);
    res.send({ message: 'invalid' });

    expect(logger.error).toHaveBeenCalledWith(expect.objectContaining({
      metadata: {
        error: rawError
      }
    }));
  });

  it('logs only once even if send is called multiple times', () => {
    const req = createRequest();
    const { res, originalSend } = createResponse();

    execute(req, res);

    res.send({ first: true });
    res.send({ second: true });

    expect(logger.success).toHaveBeenCalledTimes(1);
    expect(originalSend).toHaveBeenCalledTimes(2);
  });
});

