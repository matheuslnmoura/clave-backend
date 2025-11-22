import type { Request, Response, NextFunction } from 'express';
import { StatusCodes } from 'http-status-codes';
import AuthController from '../../controller';
import { CustomRequestError, ForbiddenError } from '../../../../exceptions/exceptions';
jest.mock('../../../../utils/token-manager/token-manager', () => ({
  TokenManager: jest.fn().mockImplementation(() => ({
    verifyAccessToken: jest.fn(),
    signAccessToken: jest.fn(),
    signRefreshToken: jest.fn()
  }))
}));

jest.mock('nanoid', () => ({
  nanoid: jest.fn(() => 'mock-nanoid')
}));

interface ServiceMock {
  createUser: jest.Mock;
  authenticateUser: jest.Mock;
  refreshToken: jest.Mock;
  logout: jest.Mock;
  logoutFromAllDevices: jest.Mock;
};

interface AuthorizationMock {
  handleUserId: jest.Mock;
  handleGetRefreshToken: jest.Mock;
};

type MutableResponse = Response & {
  status: jest.Mock;
  send: jest.Mock;
  cookie: jest.Mock;
  sendStatus: jest.Mock;
  errorDetails?: unknown;
};

const createResponse = (): MutableResponse => {
  const res = {
    status: jest.fn(),
    send: jest.fn(),
    cookie: jest.fn(),
    sendStatus: jest.fn()
  } as unknown as MutableResponse;

  res.status.mockReturnValue(res);
  res.send.mockReturnValue(res);
  res.cookie.mockReturnValue(res);
  res.sendStatus.mockReturnValue(res);

  return res;
};

const createNext = (): NextFunction => jest.fn() as NextFunction;

const createController = (): {
  controller: AuthController;
  serviceMock: ServiceMock;
  authorizationMock: AuthorizationMock;
} => {
  const controller = new AuthController();
  const serviceMock: ServiceMock = {
    createUser: jest.fn(),
    authenticateUser: jest.fn(),
    refreshToken: jest.fn(),
    logout: jest.fn(),
    logoutFromAllDevices: jest.fn()
  };
  const authorizationMock: AuthorizationMock = {
    handleUserId: jest.fn(),
    handleGetRefreshToken: jest.fn()
  };

  (controller as unknown as { service: ServiceMock }).service = serviceMock;
  (controller as unknown as { authorizationMiddleware: AuthorizationMock }).authorizationMiddleware = authorizationMock;

  return { controller, serviceMock, authorizationMock };
};

describe('AuthController', () => {
  beforeAll(() => {
    process.env.APPLICATION_ENVIRONMENT = 'testing';
  });

  beforeEach(() => {
    jest.clearAllMocks();
  });

  describe('signUp', () => {
    it('creates a user and returns basic information', async () => {
      const { controller, serviceMock } = createController();
      const req = {
        context: {},
        body: {
          name: 'John',
          email: 'john@example.com',
          password: 'secret',
          phone: '1234567890',
          birthdate: new Date('1990-01-01')
        }
      } as unknown as Request;
      const res = createResponse();
      const next = createNext();

      serviceMock.createUser.mockResolvedValue({
        userId: 'user-123',
        name: 'John',
        contacts: {
          email: 'john@example.com',
          phone: '1234567890'
        }
      });

      await controller.signUp(req, res, next);

      expect(serviceMock.createUser).toHaveBeenCalledWith({
        name: 'John',
        email: 'john@example.com',
        password: 'secret',
        phone: '1234567890',
        birthdate: new Date('1990-01-01')
      });
      expect(res.status).toHaveBeenCalledWith(StatusCodes.OK);
      expect(res.send).toHaveBeenCalledWith({
        userId: 'user-123',
        name: 'John',
        email: 'john@example.com',
        phone: '1234567890'
      });
      expect(next).toHaveBeenCalledTimes(1);
      expect(req.context).toEqual(expect.objectContaining({ className: 'AuthController', methodName: 'signUp' }));
    });

    it('handles service errors via handleError', async () => {
      const { controller, serviceMock } = createController();
      const error = new CustomRequestError({
        message: 'Email exists',
        statusCode: StatusCodes.CONFLICT,
        code: 'EMAIL_EXISTS'
      });
      serviceMock.createUser.mockRejectedValue(error);

      const req = { context: {}, body: {} } as Request;
      const res = createResponse();
      const next = createNext();

      await controller.signUp(req, res, next);

      expect(res.status).toHaveBeenCalledWith(StatusCodes.CONFLICT);
      expect(res.send).toHaveBeenCalledWith({ message: 'Email exists', code: 'EMAIL_EXISTS' });
      expect(res.errorDetails).toBe(error);
      expect(next).toHaveBeenCalled();
    });
  });

  describe('login', () => {
    it('authenticates user for non-mobile platforms and sets cookie', async () => {
      const { controller, serviceMock } = createController();
      const req = {
        context: {},
        body: { email: 'john@example.com', password: 'secret' },
        platformType: 'web'
      } as unknown as Request;
      const res = createResponse();
      const next = createNext();

      serviceMock.authenticateUser.mockResolvedValue({
        accessToken: 'access',
        refreshToken: 'refresh',
        userId: 'user-123'
      });

      await controller.login(req, res, next);

      expect(serviceMock.authenticateUser).toHaveBeenCalledWith({ email: 'john@example.com', password: 'secret' });
      expect(req.user).toBe('user-123');
      expect(res.cookie).toHaveBeenCalledWith('refreshToken', 'refresh', expect.objectContaining({
        httpOnly: true,
        secure: true,
        sameSite: 'strict'
      }));
      expect(res.status).toHaveBeenCalledWith(StatusCodes.OK);
      expect(res.send).toHaveBeenCalledWith({ accessToken: 'access' });
      expect(next).toHaveBeenCalledTimes(1);
    });

    it('returns refresh token in body for mobile platforms', async () => {
      const { controller, serviceMock } = createController();
      const req = {
        context: {},
        body: { email: 'john@example.com', password: 'secret' },
        platformType: 'mobile'
      } as unknown as Request;
      const res = createResponse();
      const next = createNext();

      serviceMock.authenticateUser.mockResolvedValue({
        accessToken: 'access',
        refreshToken: 'refresh',
        userId: 'user-123'
      });

      await controller.login(req, res, next);

      expect(res.cookie).not.toHaveBeenCalled();
      expect(res.status).toHaveBeenCalledWith(StatusCodes.OK);
      expect(res.send).toHaveBeenCalledWith({ accessToken: 'access', refreshToken: 'refresh' });
      expect(next).toHaveBeenCalledTimes(1);
    });

    it('handles unexpected authentication errors', async () => {
      const { controller, serviceMock } = createController();
      const error = new Error('boom');
      serviceMock.authenticateUser.mockRejectedValue(error);

      const req = { context: {}, body: {}, platformType: 'web' } as Request;
      const res = createResponse();
      const next = createNext();

      await controller.login(req, res, next);

      expect(res.status).toHaveBeenCalledWith(StatusCodes.INTERNAL_SERVER_ERROR);
      expect(res.send).toHaveBeenCalledWith({ message: 'An unexpected error occurred.', code: 'INTERNAL_SERVER_ERROR' });
      expect(res.errorDetails).toBe(error);
      expect(next).toHaveBeenCalled();
    });
  });

  describe('refreshToken', () => {
    it('refreshes tokens for non-mobile platforms and sets cookie', async () => {
      const { controller, serviceMock, authorizationMock } = createController();
      authorizationMock.handleGetRefreshToken.mockReturnValue('current-refresh');
      serviceMock.refreshToken.mockResolvedValue({
        accessToken: 'new-access',
        refreshToken: 'new-refresh',
        userId: 'user-123'
      });

      const req = { context: {}, platformType: 'web' } as Request;
      const res = createResponse();
      const next = createNext();

      await controller.refreshToken(req, res, next);

      expect(serviceMock.refreshToken).toHaveBeenCalledWith({ refreshToken: 'current-refresh' });
      expect(req.user).toBe('user-123');
      expect(res.cookie).toHaveBeenCalledWith('refreshToken', 'new-refresh', expect.any(Object));
      expect(res.status).toHaveBeenCalledWith(StatusCodes.OK);
      expect(res.send).toHaveBeenCalledWith({ accessToken: 'new-access' });
      expect(next).toHaveBeenCalledTimes(1);
    });

    it('returns refresh token in body for mobile platforms', async () => {
      const { controller, serviceMock, authorizationMock } = createController();
      authorizationMock.handleGetRefreshToken.mockReturnValue('current-refresh');
      serviceMock.refreshToken.mockResolvedValue({
        accessToken: 'new-access',
        refreshToken: 'new-refresh',
        userId: 'user-123'
      });

      const req = { context: {}, platformType: 'mobile' } as Request;
      const res = createResponse();
      const next = createNext();

      await controller.refreshToken(req, res, next);

      expect(res.cookie).not.toHaveBeenCalled();
      expect(res.status).toHaveBeenCalledWith(StatusCodes.OK);
      expect(res.send).toHaveBeenCalledWith({ accessToken: 'new-access', refreshToken: 'new-refresh' });
      expect(next).toHaveBeenCalledTimes(1);
    });

    it('returns forbidden when no refresh token is provided', async () => {
      const { controller, authorizationMock } = createController();
      authorizationMock.handleGetRefreshToken.mockReturnValue(undefined);

      const req = { context: {}, platformType: 'web' } as Request;
      const res = createResponse();
      const next = createNext();

      await controller.refreshToken(req, res, next);

      expect(res.status).toHaveBeenCalledWith(StatusCodes.FORBIDDEN);
      expect(res.send).toHaveBeenCalledWith({ message: 'refreshToken not found', code: 'NO_REFRESH_TOKEN' });
      expect(res.errorDetails).toBeInstanceOf(ForbiddenError);
      expect(next).toHaveBeenCalled();
    });
  });

  describe('logout', () => {
    it('logs out user and clears cookie for non-mobile platforms', async () => {
      const { controller, serviceMock, authorizationMock } = createController();
      authorizationMock.handleUserId.mockReturnValue('user-123');
      authorizationMock.handleGetRefreshToken.mockReturnValue('refresh');
      const req = { context: {}, platformType: 'web' } as Request;
      const res = createResponse();
      const next = createNext();

      await controller.logout(req, res, next);

      expect(serviceMock.logout).toHaveBeenCalledWith({ userId: 'user-123', refreshToken: 'refresh' });
      expect(res.cookie).toHaveBeenCalledWith('refreshToken', '', expect.objectContaining({
        httpOnly: true,
        expires: expect.any(Date) as unknown as Date,
        path: '/'
      }));
      expect(res.sendStatus).toHaveBeenCalledWith(StatusCodes.NO_CONTENT);
      expect(next).not.toHaveBeenCalled();
    });

    it('logs out user on mobile without touching cookies', async () => {
      const { controller, serviceMock, authorizationMock } = createController();
      authorizationMock.handleUserId.mockReturnValue('user-123');
      authorizationMock.handleGetRefreshToken.mockReturnValue('refresh');
      const req = { context: {}, platformType: 'mobile' } as Request;
      const res = createResponse();
      const next = createNext();

      await controller.logout(req, res, next);

      expect(res.cookie).not.toHaveBeenCalled();
      expect(serviceMock.logout).toHaveBeenCalled();
      expect(res.sendStatus).toHaveBeenCalledWith(StatusCodes.NO_CONTENT);
    });

    it('handles unexpected errors during logout', async () => {
      const { controller, serviceMock, authorizationMock } = createController();
      const error = new Error('boom');
      authorizationMock.handleUserId.mockReturnValue('user-123');
      serviceMock.logout.mockRejectedValue(error);

      const req = { context: {}, platformType: 'web' } as Request;
      const res = createResponse();
      const next = createNext();

      await controller.logout(req, res, next);

      expect(res.status).toHaveBeenCalledWith(StatusCodes.INTERNAL_SERVER_ERROR);
      expect(res.send).toHaveBeenCalledWith({ message: 'An unexpected error occurred.', code: 'INTERNAL_SERVER_ERROR' });
      expect(res.errorDetails).toBe(error);
      expect(next).toHaveBeenCalled();
    });
  });

  describe('logoutFromAllDevices', () => {
    it('logs out from all devices and clears cookie for non-mobile platforms', async () => {
      const { controller, serviceMock, authorizationMock } = createController();
      authorizationMock.handleUserId.mockReturnValue('user-123');
      const req = { context: {}, platformType: 'web' } as Request;
      const res = createResponse();
      const next = createNext();

      await controller.logoutFromAllDevices(req, res, next);

      expect(serviceMock.logoutFromAllDevices).toHaveBeenCalledWith({ userId: 'user-123' });
      expect(res.cookie).toHaveBeenCalledWith('refreshToken', '', expect.objectContaining({
        httpOnly: true,
        expires: expect.any(Date) as unknown as Date,
        path: '/'
      }));
      expect(res.sendStatus).toHaveBeenCalledWith(StatusCodes.NO_CONTENT);
    });

    it('handles errors when logging out from all devices', async () => {
      const { controller, serviceMock, authorizationMock } = createController();
      const error = new CustomRequestError({
        message: 'Unauthorized',
        statusCode: StatusCodes.UNAUTHORIZED,
        code: 'UNAUTHORIZED'
      });
      authorizationMock.handleUserId.mockReturnValue('user-123');
      serviceMock.logoutFromAllDevices.mockRejectedValue(error);

      const req = { context: {}, platformType: 'web' } as Request;
      const res = createResponse();
      const next = createNext();

      await controller.logoutFromAllDevices(req, res, next);

      expect(res.status).toHaveBeenCalledWith(StatusCodes.UNAUTHORIZED);
      expect(res.send).toHaveBeenCalledWith({ message: 'Unauthorized', code: 'UNAUTHORIZED' });
      expect(res.errorDetails).toBe(error);
      expect(next).toHaveBeenCalled();
    });
  });
});

