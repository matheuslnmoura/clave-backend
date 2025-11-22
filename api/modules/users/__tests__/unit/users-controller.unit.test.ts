import type { Request, Response, NextFunction } from 'express';
import UsersController from '../../controller';
import { NotFoundError } from '../../../../exceptions/exceptions';

const createMocks = (): { req: Request, res: Response, next: NextFunction } => {
  const req = {
    context: {},
    user: 'user-123'
  } as unknown as Request;

  const res = {
    status: jest.fn(),
    send: jest.fn(),
    errorDetails: undefined as unknown
  } as unknown as Response;

  res.status = jest.fn().mockReturnValue(res);

  const next = jest.fn() as NextFunction;

  return { req, res, next };
};

describe('UsersController', () => {
  let controller: UsersController;
  let serviceMock: {
    findUserById: jest.Mock;
  };
  let authorizationMiddlewareMock: {
    handleUserId: jest.Mock;
  };

  beforeAll(() => {
    process.env.APPLICATION_ENVIRONMENT = 'testing';
    controller = new UsersController();
  });

  beforeEach(() => {
    serviceMock = {
      findUserById: jest.fn()
    };
    authorizationMiddlewareMock = {
      handleUserId: jest.fn().mockReturnValue('user-123')
    };

    (controller as unknown as { service: typeof serviceMock }).service = serviceMock;
    (controller as unknown as { authorizationMiddleware: typeof authorizationMiddlewareMock }).authorizationMiddleware = authorizationMiddlewareMock;
  });

  it('returns the user info successfully', async () => {
    const { req, res, next } = createMocks();
    const userInfo = { name: 'John Doe', contacts: { email: 'john.doe@example.com', phone: '1234567890' } };
    serviceMock.findUserById.mockResolvedValueOnce(userInfo);

    await controller.getUserInfo(req, res, next);

    expect(authorizationMiddlewareMock.handleUserId).toHaveBeenCalledWith(req);
    expect(serviceMock.findUserById).toHaveBeenCalledWith({ userId: 'user-123' });
    expect(res.status).toHaveBeenCalledWith(200);
    expect(res.send).toHaveBeenCalledWith(userInfo);
    expect(next).toHaveBeenCalled();
    expect(req.context).toEqual(expect.objectContaining({ className: 'UsersController', methodName: 'getUserInfo' }));
  });

  it('handles not found errors returned by the service', async () => {
    const { req, res, next } = createMocks();
    serviceMock.findUserById.mockResolvedValueOnce(null);

    await controller.getUserInfo(req, res, next);

    expect(res.status).toHaveBeenCalledWith(404);
    expect(res.send).toHaveBeenCalledWith({ message: 'User information not found', code: 'USER_INFO_NOT_FOUND' });
    expect(res.errorDetails).toBeInstanceOf(NotFoundError);
    expect(next).toHaveBeenCalled();
  });

  it('handles unexpected errors from the service', async () => {
    const { req, res, next } = createMocks();
    const error = new Error('boom');
    serviceMock.findUserById.mockRejectedValueOnce(error);

    await controller.getUserInfo(req, res, next);

    expect(res.status).toHaveBeenCalledWith(500);
    expect(res.send).toHaveBeenCalledWith({ message: 'An unexpected error occurred.', code: 'INTERNAL_SERVER_ERROR' });
    expect(res.errorDetails).toBe(error);
    expect(next).toHaveBeenCalled();
  });
});

