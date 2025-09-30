import type { NextFunction, Request, Response } from 'express';
import BaseClass from '../../base/base-class/base-class';
import UserService from './service/user-service';
import { CustomRequestError, ForbiddenError, NotFoundError } from '../../exceptions/exceptions';
import { StatusCodes } from 'http-status-codes';
import AuthorizationMiddleware from '../../middlewares/authorization-middlewares/authorization-middleware';
import type { SignUpBodyInterface } from './schema/schema';

class UsersController extends BaseClass {
  private readonly service: UserService;
  private readonly authorizationMiddleware: AuthorizationMiddleware;
  constructor() {
    super();
    this.service = new UserService();
    this.authorizationMiddleware = new AuthorizationMiddleware();
    this.context = { className: 'UsersController' };
  }

  private handleError(error: unknown, res: Response, next: NextFunction): void {
    res.errorDetails = error;
    let statusCode = StatusCodes.INTERNAL_SERVER_ERROR;
    let message = 'An unexpected error occurred.';
    let code: string | undefined = 'INTERNAL_SERVER_ERROR';

    if (error instanceof CustomRequestError) {
      statusCode = error.statusCode;
      message = error.message;
      code = error.code;
    }

    res.status(statusCode).send({ message, code });
    next();
  }

  async getUserInfo(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      req.context = { ...this.context, methodName: 'getUserInfo' };
      const userId = this.authorizationMiddleware.handleUserId(req);
      const response = await this.service.findUserById({ userId });

      if (response === null) throw new NotFoundError({ message: 'User information not found', code: 'USER_INFO_NOT_FOUND' });

      res.status(StatusCodes.OK).send(response);
      next();
    } catch (error: unknown) {
      this.handleError(error, res, next);
    }
  }

  async signUp(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      req.context = { ...this.context, methodName: 'signUp' };
      const { name, email, password, phone } = req.body as SignUpBodyInterface;

      const user = await this.service.createUser({ name, email, password, phone });

      res.status(StatusCodes.OK).send({ userId: user.userId, name: user.name, email: user.contacts.email, phone: user.contacts.phone });
      next();
    } catch (error: unknown) {
      this.handleError(error, res, next);
    }
  }
  async login(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      req.context = { ...this.context, methodName: 'login' };
      const email = req.body.email as string;
      const password = req.body.password as string;

      const { accessToken, refreshToken, userId } = await this.service.authenticateUser({  email, password  });
      req.user = userId;

      if (req.platformType !== 'mobile') {
        res.cookie('refreshToken', refreshToken, {
          httpOnly: true,
          secure: true,
          sameSite: 'strict'
        });
        res.status(StatusCodes.OK).send({ accessToken });
        return next();
      }
      res.status(StatusCodes.OK).send({ accessToken, refreshToken });
      next();
    } catch (error: unknown) {
      this.handleError(error, res, next);
    }
  }

  async refreshToken(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      req.context = { ...this.context, methodName: 'refreshToken' };

      const currentRefreshToken = this.authorizationMiddleware.handleGetRefreshToken(req);

      if (currentRefreshToken === undefined) throw new ForbiddenError({ code: 'NO_REFRESH_TOKEN', message: 'refreshToken not found' });

      const { accessToken, refreshToken, userId } = await this.service.refreshToken({  refreshToken: currentRefreshToken });
      req.user = userId;

      if (req.platformType !== 'mobile') {
        res.cookie('refreshToken', refreshToken, {
          httpOnly: true,
          secure: true,
          sameSite: 'strict'
        });
        res.status(StatusCodes.OK).send({ accessToken });
        return next();
      }
      res.status(StatusCodes.OK).send({ accessToken, refreshToken });
      next();
    } catch (error: unknown) {
      this.handleError(error, res, next);
    }
  }

  async logout(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      req.context = { ...this.context, methodName: 'logout' };
      const userId = this.authorizationMiddleware.handleUserId(req);

      const refreshToken = this.authorizationMiddleware.handleGetRefreshToken(req);

      await this.service.logout({ userId, refreshToken });

      if (req.platformType !== 'mobile') {
        res.cookie('refreshToken', '', {
          httpOnly: true,
          expires: new Date(0),
          path: '/'
        });
      }
      // TODO: Redirecionar para tela de login do front-end (Esta tela deverá remover tanto o accessToken quanto refreshToken)

      res.sendStatus(StatusCodes.NO_CONTENT);

    } catch (error) {
      this.handleError(error, res, next);
    }
  }

  async logoutFromAllDevices(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      req.context = { ...this.context, methodName: 'logoutFromAllDevices' };
      const userId = this.authorizationMiddleware.handleUserId(req);

      await this.service.logoutFromAllDevices({ userId });

      if (req.platformType !== 'mobile') {
        res.cookie('refreshToken', '', {
          httpOnly: true,
          expires: new Date(0),
          path: '/'
        });
      }
      // TODO: Redirecionar para tela de login do front-end (Esta tela deverá remover tanto o accessToken quanto refreshToken)

      res.sendStatus(StatusCodes.NO_CONTENT);

    } catch (error) {
      this.handleError(error, res, next);
    }
  }
}

export default UsersController;