import type { Application, Request, Response, NextFunction } from 'express';
import UserRoutes from '../../route';

describe('UserRoutes', () => {
  beforeAll(() => {
    process.env.APPLICATION_ENVIRONMENT = 'testing';
  });

  it('registers the user info route with the expected path', async () => {
    const app = {
      get: jest.fn()
    } as unknown as Pick<Application, 'get'> & { get: jest.Mock };

    const routes = new UserRoutes();
    const getUserInfoSpy = jest.spyOn(routes.controller, 'getUserInfo').mockImplementation(async () => undefined);

    routes.userRoutes(app as unknown as Application);

    expect(app.get).toHaveBeenCalledTimes(1);
    const [ path, handler ] = app.get.mock.calls[0] as [string, (req: Request, res: Response, next: NextFunction) => Promise<void>];

    expect(path).toBe('/api/users/user-info');
    expect(typeof handler).toBe('function');

    const req = {} as Request;
    const res = {} as Response;
    const next = jest.fn() as NextFunction;

    await handler(req, res, next);

    expect(getUserInfoSpy).toHaveBeenCalledWith(req, res, next);
  });
});

