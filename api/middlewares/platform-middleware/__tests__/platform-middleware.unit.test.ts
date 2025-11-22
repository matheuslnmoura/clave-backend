import type { Request, Response, NextFunction } from 'express';
import PlatformMiddleware from '../platform-middleware';

const createRequest = (overrides: Partial<Request> = {}): Request => ({
  headers: {},
  ...overrides
} as Request);

type MutableResponse = Response & {
  statusCode?: number;
};

const createResponse = (): MutableResponse => ({
  statusCode: undefined
} as MutableResponse);

describe('PlatformMiddleware', () => {
  let middleware: PlatformMiddleware;
  let next: jest.MockedFunction<NextFunction>;

  beforeEach(() => {
    middleware = new PlatformMiddleware();
    next = jest.fn();
  });

  const executeMiddleware = (req: Request, res: Response): void => {
    const handler = middleware.middleware();
    handler(req, res, next);
  };

  it('defaults to web/unknown when user-agent is missing', () => {
    const req = createRequest();
    const res = createResponse();

    executeMiddleware(req, res);

    expect(req.platformType).toBe('web');
    expect(req.platform).toBe('unknown');
    expect(next).toHaveBeenCalledTimes(1);
  });

  it('detects Android mobile platform', () => {
    const req = createRequest({
      headers: { 'user-agent': 'Mozilla/5.0 (Linux; Android 10; Pixel 3 XL)' }
    });
    const res = createResponse();

    executeMiddleware(req, res);

    expect(req.platformType).toBe('mobile');
    expect(req.platform).toBe('android');
  });

  it('detects iOS mobile platform', () => {
    const req = createRequest({
      headers: { 'user-agent': 'Mozilla/5.0 (iPhone; CPU iPhone OS 14_0 like Mac OS X)' }
    });
    const res = createResponse();

    executeMiddleware(req, res);

    expect(req.platformType).toBe('mobile');
    expect(req.platform).toBe('ios');
  });

  it('detects Windows desktop platform', () => {
    const req = createRequest({
      headers: { 'user-agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64)' }
    });
    const res = createResponse();

    executeMiddleware(req, res);

    expect(req.platformType).toBe('web');
    expect(req.platform).toBe('windows');
  });

  it('detects macOS desktop platform', () => {
    const req = createRequest({
      headers: { 'user-agent': 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7)' }
    });
    const res = createResponse();

    executeMiddleware(req, res);

    expect(req.platformType).toBe('web');
    expect(req.platform).toBe('macos');
  });

  it('detects Linux desktop platform', () => {
    const req = createRequest({
      headers: { 'user-agent': 'Mozilla/5.0 (X11; Linux x86_64)' }
    });
    const res = createResponse();

    executeMiddleware(req, res);

    expect(req.platformType).toBe('web');
    expect(req.platform).toBe('linux');
  });

  it('retains defaults when user-agent does not match any pattern', () => {
    const req = createRequest({
      headers: { 'user-agent': 'CustomAgent/1.0' }
    });
    const res = createResponse();

    executeMiddleware(req, res);

    expect(req.platformType).toBe('web');
    expect(req.platform).toBe('unknown');
  });
});
