import type { NextFunction, Request, Response } from 'express';
import BaseClass from '../../base/base-class/base-class';
import UserService from './service/user-service';
import { CustomRequestError, NotFoundError } from '../../exceptions/exceptions';
import { StatusCodes } from 'http-status-codes';
import AuthorizationMiddleware from '../../middlewares/authorization-middlewares/authorization-middleware';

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
}

export default UsersController;