import { StatusCodes } from 'http-status-codes';

interface ErrorInfoType {
  statusCode: number
  message: string
  code?: string
}

class CustomRequestError extends Error {
  public statusCode: ErrorInfoType['statusCode'];
  public code?: ErrorInfoType['code'];

  constructor({ message, statusCode, code }: ErrorInfoType) {
    super(message);
    this.statusCode = statusCode;
    this.code = code;
  }
}

class BadRequestError extends CustomRequestError {
  constructor({ message, code }: Omit<ErrorInfoType, 'statusCode'>) {
    super({ code, message, statusCode: StatusCodes.BAD_REQUEST });
  }
}

class UnauthorizedError extends CustomRequestError {
  constructor({ message, code }: Omit<ErrorInfoType, 'statusCode'>) {
    super({ code, message, statusCode: StatusCodes.UNAUTHORIZED });
  }
}

class ForbiddenError extends CustomRequestError {
  constructor({ message, code }: Omit<ErrorInfoType, 'statusCode'>) {
    super({ code, message, statusCode: StatusCodes.FORBIDDEN });
  }
}

class NotFoundError extends CustomRequestError {
  constructor({ message, code }: Omit<ErrorInfoType, 'statusCode'>) {
    super({ code, message, statusCode: StatusCodes.NOT_FOUND });
  }
}

class ConflictError extends CustomRequestError {
  constructor({ message, code }: Omit<ErrorInfoType, 'statusCode'>) {
    super({ code, message, statusCode: StatusCodes.CONFLICT });
  }
}

class TooManyRequestsError extends CustomRequestError {
  constructor({ message, code }: Omit<ErrorInfoType, 'statusCode'>) {
    super({ code, message, statusCode: StatusCodes.TOO_MANY_REQUESTS });
  }
}

class UnexpectedError extends CustomRequestError {
  constructor({ message, code }: Omit<ErrorInfoType, 'statusCode'>) {
    super({ code, message, statusCode: StatusCodes.INTERNAL_SERVER_ERROR });
  }
}

export { CustomRequestError, BadRequestError, NotFoundError, UnexpectedError, TooManyRequestsError, UnauthorizedError, ForbiddenError, ConflictError };
