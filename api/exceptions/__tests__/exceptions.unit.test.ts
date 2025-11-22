import { StatusCodes } from 'http-status-codes';
import {
  CustomRequestError,
  BadRequestError,
  UnauthorizedError,
  ForbiddenError,
  NotFoundError,
  ConflictError,
  TooManyRequestsError,
  UnexpectedError,
  RefreshTokenNotFoundError,
  RefreshTokenOwnershipError,
  RefreshTokenRevokedError,
  RefreshTokenExpiredError,
  type ErrorInfoType
} from '../exceptions';

const buildErrorPayload = (overrides: Partial<{ message: string; code: string; statusCode: number }> = {}): ErrorInfoType => ({
  message: 'Test message',
  statusCode: StatusCodes.IM_A_TEAPOT,
  code: 'TEST_CODE',
  ...overrides
});

describe('CustomRequestError', () => {
  it('extends the base Error and exposes status and optional code', () => {
    const error = new CustomRequestError(buildErrorPayload());

    expect(error).toBeInstanceOf(Error);
    expect(error.statusCode).toBe(StatusCodes.IM_A_TEAPOT);
    expect(error.code).toBe('TEST_CODE');
    expect(error.message).toBe('Test message');
  });

  it('allows omitting the error code', () => {
    const error = new CustomRequestError(buildErrorPayload({ code: undefined }));

    expect(error.code).toBeUndefined();
    expect(error.statusCode).toBe(StatusCodes.IM_A_TEAPOT);
  });
});

describe('HTTP request errors', () => {
  const cases = [
    [ 'BadRequestError', BadRequestError, StatusCodes.BAD_REQUEST ],
    [ 'UnauthorizedError', UnauthorizedError, StatusCodes.UNAUTHORIZED ],
    [ 'ForbiddenError', ForbiddenError, StatusCodes.FORBIDDEN ],
    [ 'NotFoundError', NotFoundError, StatusCodes.NOT_FOUND ],
    [ 'ConflictError', ConflictError, StatusCodes.CONFLICT ],
    [ 'TooManyRequestsError', TooManyRequestsError, StatusCodes.TOO_MANY_REQUESTS ],
    [ 'UnexpectedError', UnexpectedError, StatusCodes.INTERNAL_SERVER_ERROR ]
  ] as const;

  it.each(cases)('%s inherits CustomRequestError and sets status code', (_label, ErrorClass, expectedStatus) => {
    const message = 'Specific message';
    const code = 'SPECIFIC_CODE';

    const error = new ErrorClass({ message, code });

    expect(error).toBeInstanceOf(CustomRequestError);
    expect(error.statusCode).toBe(expectedStatus);
    expect(error.code).toBe(code);
    expect(error.message).toBe(message);
  });
});

describe('Refresh token errors', () => {
  it('RefreshTokenNotFoundError exposes default message and name', () => {
    const error = new RefreshTokenNotFoundError();

    expect(error).toBeInstanceOf(Error);
    expect(error.name).toBe('RefreshTokenNotFoundError');
    expect(error.message).toBe('Refresh token not found.');
  });

  it('RefreshTokenOwnershipError exposes default message and name', () => {
    const error = new RefreshTokenOwnershipError();

    expect(error.name).toBe('RefreshTokenOwnershipError');
    expect(error.message).toBe('Refresh token does not belong to the provided user.');
  });

  it('RefreshTokenRevokedError exposes default message and name', () => {
    const error = new RefreshTokenRevokedError();

    expect(error.name).toBe('RefreshTokenRevokedError');
    expect(error.message).toBe('Refresh token has been revoked.');
  });

  it('RefreshTokenExpiredError exposes default message and name', () => {
    const error = new RefreshTokenExpiredError();

    expect(error.name).toBe('RefreshTokenExpiredError');
    expect(error.message).toBe('Refresh token has expired.');
  });

  it('allows overriding the default refresh token error message', () => {
    const customMessage = 'Custom refresh token error';
    const error = new RefreshTokenRevokedError(customMessage);

    expect(error.message).toBe(customMessage);
  });
});

