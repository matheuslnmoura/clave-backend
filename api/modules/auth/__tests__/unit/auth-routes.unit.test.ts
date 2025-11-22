import type { Application, Request, Response, NextFunction } from 'express';
import AuthRoutes from '../../route';
import type AuthController from '../../controller';
import RequestSchemaMiddleware from '../../../../middlewares/request-middlewares/request-schema-middleware';
import { loginBodySchema, signUpBodySchema } from '../../schema/schema';

jest.mock('../../controller', () => ({
  __esModule: true,
  default: class AuthControllerMock {
    public signUp = jest.fn();
    public login = jest.fn();
    public refreshToken = jest.fn();
    public logout = jest.fn();
    public logoutFromAllDevices = jest.fn();
  }
}));

jest.mock('../../../../middlewares/request-middlewares/request-schema-middleware', () => ({
  __esModule: true,
  default: jest.fn().mockImplementation(() => ({
    validate: jest.fn().mockReturnValue('schema-middleware')
  }))
}));

describe('AuthRoutes', () => {
  beforeAll(() => {
    process.env.APPLICATION_ENVIRONMENT = 'testing';
  });

  afterEach(() => {
    jest.clearAllMocks();
  });

  const buildApp = (): Pick<Application, 'post' | 'get'> & {
    post: jest.Mock;
    get: jest.Mock;
  } => {
    const app = {
      post: jest.fn(),
      get: jest.fn()
    };

    return app as unknown as Pick<Application, 'post' | 'get'> & {
      post: jest.Mock;
      get: jest.Mock;
    };
  };

  const invokeHandler = async (handler: unknown, req: Request, res: Response, next: NextFunction): Promise<void> => {
    if (typeof handler === 'function') {
      await handler(req, res, next);
    } else {
      throw new Error('Expected handler to be a function');
    }
  };

  it('registers all auth routes with expected handlers and middlewares', async () => {
    const app = buildApp();
    const routes = new AuthRoutes();
    const controller = routes.controller as unknown as AuthController;

    const signUpSpy = jest.spyOn(controller, 'signUp').mockResolvedValue(undefined);
    const loginSpy = jest.spyOn(controller, 'login').mockResolvedValue(undefined);
    const refreshSpy = jest.spyOn(controller, 'refreshToken').mockResolvedValue(undefined);
    const logoutSpy = jest.spyOn(controller, 'logout').mockResolvedValue(undefined);
    const logoutAllSpy = jest.spyOn(controller, 'logoutFromAllDevices').mockResolvedValue(undefined);

    routes.authRoutes(app as unknown as Application);

    expect(RequestSchemaMiddleware).toHaveBeenNthCalledWith(1, { bodySchema: signUpBodySchema });
    expect(RequestSchemaMiddleware).toHaveBeenNthCalledWith(2, { bodySchema: loginBodySchema });

    expect(app.post).toHaveBeenCalledWith(
      '/api/auth/signup',
      'schema-middleware',
      expect.any(Function)
    );
    expect(app.post).toHaveBeenCalledWith(
      '/api/auth/login',
      'schema-middleware',
      expect.any(Function)
    );
    expect(app.get).toHaveBeenCalledWith('/api/auth/refresh', expect.any(Function));
    expect(app.get).toHaveBeenCalledWith('/api/auth/logout', expect.any(Function));
    expect(app.get).toHaveBeenCalledWith('/api/auth/logout-all', expect.any(Function));

    const [ , , signUpHandler ] = app.post.mock.calls[0] as [string, unknown, (req: Request, res: Response, next: NextFunction) => Promise<void>];
    const [ , , loginHandler ] = app.post.mock.calls[1] as [string, unknown, (req: Request, res: Response, next: NextFunction) => Promise<void>];
    const [ , refreshHandler ] = app.get.mock.calls[0] as [string, unknown, (req: Request, res: Response, next: NextFunction) => Promise<void>];
    const [ , logoutHandler ] = app.get.mock.calls[1] as [string, unknown, (req: Request, res: Response, next: NextFunction) => Promise<void>];
    const [ , logoutAllHandler ] = app.get.mock.calls[2] as [string, unknown, (req: Request, res: Response, next: NextFunction) => Promise<void>];

    const req = {} as Request;
    const res = {} as Response;
    const next = jest.fn() as NextFunction;

    await invokeHandler(signUpHandler, req, res, next);
    expect(signUpSpy).toHaveBeenCalledWith(req, res, next);

    await invokeHandler(loginHandler, req, res, next);
    expect(loginSpy).toHaveBeenCalledWith(req, res, next);

    await invokeHandler(refreshHandler, req, res, next);
    expect(refreshSpy).toHaveBeenCalledWith(req, res, next);

    await invokeHandler(logoutHandler, req, res, next);
    expect(logoutSpy).toHaveBeenCalledWith(req, res, next);

    await invokeHandler(logoutAllHandler, req, res, next);
    expect(logoutAllSpy).toHaveBeenCalledWith(req, res, next);
  });
});

