import { nanoid } from 'nanoid';
import type { Request, Response } from 'express';
import requestIdMiddleware from '../request-id-middleware';
import type { Logger } from '../../../config/logger/logger';

jest.mock('nanoid', () => ({
  nanoid: jest.fn()
}));

describe('requestIdMiddleware', () => {
  const logger = {
    setRequestId: jest.fn()
  } as unknown as { setRequestId: jest.Mock };

  const createRequest = (): Request => ({ } as Request);
  const createResponse = (): Response => ({ } as Response);

  beforeEach(() => {
    jest.clearAllMocks();
  });

  it('assigns a generated request id to the request and logger', () => {
    (nanoid as jest.Mock).mockReturnValue('generated-id');
    const req = createRequest();
    const res = createResponse();
    const next = jest.fn();

    const middleware = requestIdMiddleware(logger as unknown as Logger);
    middleware(req, res, next);

    expect(nanoid).toHaveBeenCalledTimes(1);
    expect(req.requestId).toBe('generated-id');
    expect(logger.setRequestId).toHaveBeenCalledWith('generated-id');
    expect(next).toHaveBeenCalledTimes(1);
  });

  it('generates a unique id for each request', () => {
    (nanoid as jest.Mock).mockReturnValueOnce('id-1').mockReturnValueOnce('id-2');
    const req1 = createRequest();
    const req2 = createRequest();
    const res = createResponse();
    const next = jest.fn();

    const middleware = requestIdMiddleware(logger as unknown as Logger);
    middleware(req1, res, next);
    middleware(req2, res, next);

    expect(req1.requestId).toBe('id-1');
    expect(req2.requestId).toBe('id-2');
    expect(logger.setRequestId).toHaveBeenNthCalledWith(1, 'id-1');
    expect(logger.setRequestId).toHaveBeenNthCalledWith(2, 'id-2');
    expect(next).toHaveBeenCalledTimes(2);
  });
});

