import type { Request, Response, NextFunction } from 'express';
import type { Logger } from '../../config/logger/logger';
import { CustomRequestError } from '../../exceptions/exceptions';

interface ErrorObjectInterface {
  customRequestError: boolean;
  message: string;
  name: string;
  statusCode?: number;
  code?: string
}

const responseLoggerMiddleware = (logger: Logger) => {
  return (req: Request, res: Response, next: NextFunction): void => {
    const originalSend = res.send;

    let responseLogged = false;

    res.send = function<T>(body?: T): Response<T, Record<string, unknown>> {
      if (!responseLogged) {
        responseLogged = true;

        const loggerParams = {
          actor: req.user ?? 'unknown',
          className: req.context?.className ?? 'Middleware',
          method: req.context?.methodName ?? 'responseLoggerMiddleware',
          logMessage: `Outgoing response: ${res.statusCode} for ${req.method} ${req.originalUrl}`,
          res
        };

        const error = res.errorDetails;

        if (error !== undefined && error !== null) {
          const errorObj = handleErrorTypes(error);
          logger.error({
            ...loggerParams,
            metadata: {
              error: errorObj
            }
          });
        } else {
          logger.success({
            ...loggerParams,
            metadata: {
              statusCode: res.statusCode,
              headers: res.getHeaders(),
              body: body as T
            }
          });
        }

      }

      return originalSend.call(this, body);
    };
    next();
  };
};

const handleErrorTypes = (error: {}): {} => {
  if (error instanceof Error) {
    const errorObject: ErrorObjectInterface = {
      customRequestError: false,
      message: error.message,
      name: error.name
    };

    if (error instanceof CustomRequestError) {
      errorObject.customRequestError = true;
      errorObject.statusCode = error.statusCode;
      errorObject.code = error.code;
    }

    return errorObject;
  }

  return error;

};

export default responseLoggerMiddleware;
