import type { Request, Response, NextFunction } from 'express';
import { StatusCodes } from 'http-status-codes';
import AuthorizationMiddleware from '../authorization-middleware';
import { CustomRequestError, UnauthorizedError } from '../../../exceptions/exceptions';

const verifyAccessTokenMock = jest.fn();

jest.mock('../../../utils/token-manager/token-manager', () => ({
  TokenManager: jest.fn().mockImplementation(() => ({
    verifyAccessToken: (...args: unknown[]): unknown => verifyAccessTokenMock(...args)
  }))
}));

type MutableResponse = Response & {
  statusCode?: number;
  body?: unknown;
  errorDetails?: unknown;
};

const createResponse = (): MutableResponse => {
  const res = {
    statusCode: undefined,
    body: undefined,
    errorDetails: undefined,
    status: jest.fn(function(this: Response, code: number) {
      (res as MutableResponse).statusCode = code;
      return res as MutableResponse;
    }),
    send: jest.fn(function(this: Response, payload: unknown) {
      (res as MutableResponse).body = payload;
      return res as MutableResponse;
    })
  } as unknown as MutableResponse;

  return res;
};

const createRequest = (overrides: Partial<Request> = {}): Request => ({
  path: '/private',
  headers: {},
  cookies: {},
  ...overrides
} as Request);

describe('AuthorizationMiddleware', () => {
  let middleware: AuthorizationMiddleware;

  beforeEach(() => {
    jest.clearAllMocks();
    verifyAccessTokenMock.mockReset();
    middleware = new AuthorizationMiddleware();
    middleware['config'].application.publicRoutes = [];
  });

  describe('verifyAccessToken', () => {
    const execute = (req: Request, res: MutableResponse, next: NextFunction): void => {
      const handler = middleware.verifyAccessToken();
      handler(req, res, next);
    };

    it('allows public routes without checking tokens', () => {
      middleware['config'].application.publicRoutes = [ '/public' ];
      const req = createRequest({ path: '/public' });
      const res = createResponse();
      const next = jest.fn();

      execute(req, res, next);

      expect(next).toHaveBeenCalledTimes(1);
      expect(verifyAccessTokenMock).not.toHaveBeenCalled();
      expect(res.status).not.toHaveBeenCalled();
    });

    it('returns precondition failed when authorization header is missing', () => {
      const req = createRequest();
      const res = createResponse();
      const next = jest.fn();

      execute(req, res, next);

      expect(next).not.toHaveBeenCalled();
      expect(res.status).toHaveBeenCalledWith(StatusCodes.PRECONDITION_FAILED);
      expect(res.send).toHaveBeenCalledWith({
        message: 'Authorization header missing',
        code: 'NO_AUTH_HEADER'
      });
    });

    it('returns precondition failed when token type is not bearer', () => {
      const req = createRequest({
        headers: {
          authorization: 'Basic abc'
        } as Request['headers']
      });
      const res = createResponse();
      const next = jest.fn();

      execute(req, res, next);

      expect(next).not.toHaveBeenCalled();
      expect(res.status).toHaveBeenCalledWith(StatusCodes.PRECONDITION_FAILED);
      expect(res.send).toHaveBeenCalledWith({
        message: 'Invalid token type',
        code: 'INVALID_AUTH_HEADER_TYPE'
      });
    });

    it('verifies access token and attaches user id on success', () => {
      const req = createRequest({
        headers: {
          authorization: 'Bearer valid-token'
        } as Request['headers']
      });
      const res = createResponse();
      const next = jest.fn();
      verifyAccessTokenMock.mockReturnValue({ userId: 'user-123' });

      execute(req, res, next);

      expect(verifyAccessTokenMock).toHaveBeenCalledWith({ accessToken: 'valid-token' });
      expect(req.user).toBe('user-123');
      expect(next).toHaveBeenCalledTimes(1);
      expect(res.status).not.toHaveBeenCalled();
    });

    it('returns unauthorized when token has no user id', () => {
      const req = createRequest({
        headers: {
          authorization: 'Bearer invalid-token'
        } as Request['headers']
      });
      const res = createResponse();
      const next = jest.fn();
      verifyAccessTokenMock.mockReturnValue({ userId: undefined });

      execute(req, res, next);

      expect(next).not.toHaveBeenCalled();
      expect(res.status).toHaveBeenCalledWith(StatusCodes.UNAUTHORIZED);
      expect(res.send).toHaveBeenCalledWith({
        message: 'Invalid or expired token',
        code: 'INVALID_TOKEN'
      });
      expect(res.errorDetails).toBeInstanceOf(UnauthorizedError);
    });

    it('handles CustomRequestError thrown by token manager', () => {
      const req = createRequest({
        headers: {
          authorization: 'Bearer some-token'
        } as Request['headers']
      });
      const res = createResponse();
      const next = jest.fn();
      const customError = new CustomRequestError({
        message: 'Custom failure',
        statusCode: StatusCodes.FORBIDDEN,
        code: 'CUSTOM'
      });
      verifyAccessTokenMock.mockImplementation(() => {
        throw customError;
      });

      execute(req, res, next);

      expect(next).not.toHaveBeenCalled();
      expect(res.status).toHaveBeenCalledWith(StatusCodes.FORBIDDEN);
      expect(res.send).toHaveBeenCalledWith({
        message: 'Custom failure',
        code: 'CUSTOM'
      });
      expect(res.errorDetails).toBe(customError);
    });

    it('falls back to internal server error for unexpected errors', () => {
      const req = createRequest({
        headers: {
          authorization: 'Bearer some-token'
        } as Request['headers']
      });
      const res = createResponse();
      const next = jest.fn();
      const unexpectedError = new Error('boom');
      verifyAccessTokenMock.mockImplementation(() => {
        throw unexpectedError;
      });

      execute(req, res, next);

      expect(res.status).toHaveBeenCalledWith(StatusCodes.INTERNAL_SERVER_ERROR);
      expect(res.send).toHaveBeenCalledWith({
        message: 'Error verifying accessToken',
        code: 'INTERNAL_SERVER_ERROR'
      });
      expect(res.errorDetails).toBe(unexpectedError);
      expect(next).not.toHaveBeenCalled();
    });
  });

  describe('handleUserId', () => {
    it('returns the user id when present', () => {
      const req = createRequest({ user: 'user-123' });

      const result = middleware.handleUserId(req);

      expect(result).toBe('user-123');
    });

    it('throws UnauthorizedError when user id is missing', () => {
      const req = createRequest({ user: undefined });

      expect(() => middleware.handleUserId(req)).toThrow(UnauthorizedError);
    });
  });

  describe('handleGetRefreshToken', () => {
    it('reads refresh token from cookies for non-mobile platforms', () => {
      const req = createRequest({
        platformType: 'web',
        cookies: { refreshToken: 'cookie-token' }
      });

      const token = middleware.handleGetRefreshToken(req);

      expect(token).toBe('cookie-token');
    });

    it('reads refresh token from headers for mobile platforms', () => {
      const req = createRequest({
        platformType: 'mobile',
        headers: {
          'refresh-token': 'header-token'
        } as Request['headers']
      });

      const token = middleware.handleGetRefreshToken(req);

      expect(token).toBe('header-token');
    });
  });
});

