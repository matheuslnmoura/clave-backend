import type { Request, Response, NextFunction } from 'express';
import Joi from 'joi';
import { BadRequestError, CustomRequestError } from '../../../exceptions/exceptions';
import RequestSchemaMiddleware from '../request-schema-middleware';

jest.mock('../../../config/logger/logger', () => ({
  Logger: jest.fn().mockImplementation(() => ({
    info: jest.fn(),
    warn: jest.fn(),
    error: jest.fn(),
    success: jest.fn(),
    fatal: jest.fn(),
    setRequestId: jest.fn(),
    clearRequestId: jest.fn()
  }))
}));

const createRequest = (overrides: Partial<Request> = {}): Request => ({
  body: {},
  headers: {},
  ...overrides
} as Request);

type MutableResponse = Response & {
  statusCode?: number;
  payload?: unknown;
  errorDetails?: unknown;
  status: jest.Mock;
  send: jest.Mock;
};

const createResponse = (): MutableResponse => {
  const res = {
    statusCode: undefined,
    payload: undefined,
    errorDetails: undefined,
    status: jest.fn(function(this: Response, code: number) {
      (res as MutableResponse).statusCode = code;
      return res;
    }),
    send: jest.fn(function(this: Response, payload: unknown) {
      (res as MutableResponse).payload = payload;
      return res;
    })
  } as unknown as MutableResponse;

  return res;
};

describe('RequestSchemaMiddleware', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  const execute = (
    middleware: ReturnType<RequestSchemaMiddleware['validate']>,
    req: Request,
    res: MutableResponse,
    next: NextFunction
  ): void => {
    middleware(req, res, next);
  };

  it('passes through when no schemas are provided', () => {
    const middleware = new RequestSchemaMiddleware({}).validate();
    const req = createRequest();
    const res = createResponse();
    const next = jest.fn();

    execute(middleware, req, res, next);

    expect(next).toHaveBeenCalledTimes(1);
    expect(res.status).not.toHaveBeenCalled();
  });

  it('validates headers when header schema is provided', () => {
    const headerSchema = Joi.object({
      'x-custom-header': Joi.string().required()
    });

    const middleware = new RequestSchemaMiddleware({ headerSchema }).validate();
    const req = createRequest({
      headers: {
        'x-custom-header': 'value'
      }
    });
    const res = createResponse();
    const next = jest.fn();

    execute(middleware, req, res, next);

    expect(next).toHaveBeenCalledTimes(1);
    expect(res.status).not.toHaveBeenCalled();
  });

  it('throws BadRequestError when header validation fails', () => {
    const headerSchema = Joi.object({
      'x-custom-header': Joi.string().required()
    });
    const middleware = new RequestSchemaMiddleware({ headerSchema }).validate();
    const req = createRequest({
      headers: {}
    });
    const res = createResponse();
    const next = jest.fn();

    execute(middleware, req, res, next);

    expect(next).not.toHaveBeenCalled();
    expect(res.status).toHaveBeenCalledWith(400);
    expect(res.payload).toHaveProperty('message', expect.stringContaining('"x-custom-header" is required'));
    expect(res.payload).toHaveProperty('code', 'BAD_REQUEST');
    expect(res.errorDetails).toBeInstanceOf(BadRequestError);
  });

  it('validates body when body schema is provided', () => {
    const bodySchema = Joi.object({
      name: Joi.string().required(),
      age: Joi.number().integer().required()
    });

    const middleware = new RequestSchemaMiddleware({ bodySchema }).validate();
    const req = createRequest({
      body: {
        name: 'John',
        age: 30
      }
    });
    const res = createResponse();
    const next = jest.fn();

    execute(middleware, req, res, next);

    expect(next).toHaveBeenCalledTimes(1);
    expect(res.status).not.toHaveBeenCalled();
  });

  it('throws BadRequestError when body validation fails', () => {
    const bodySchema = Joi.object({
      name: Joi.string().required()
    });

    const middleware = new RequestSchemaMiddleware({ bodySchema }).validate();
    const req = createRequest({
      body: {}
    });
    const res = createResponse();
    const next = jest.fn();

    execute(middleware, req, res, next);

    expect(next).not.toHaveBeenCalled();
    expect(res.status).toHaveBeenCalledWith(400);
    expect(res.payload).toHaveProperty('message', expect.stringContaining('"name" is required'));
    expect(res.payload).toHaveProperty('code', 'BAD_REQUEST');
    expect(res.errorDetails).toBeInstanceOf(BadRequestError);
  });

  it('combines header and body validation', () => {
    const headerSchema = Joi.object({
      'x-custom-header': Joi.string().required()
    });
    const bodySchema = Joi.object({
      name: Joi.string().required()
    });

    const middleware = new RequestSchemaMiddleware({ headerSchema, bodySchema }).validate();
    const req = createRequest({
      headers: { 'x-custom-header': 'value' },
      body: { name: 'John' }
    });
    const res = createResponse();
    const next = jest.fn();

    execute(middleware, req, res, next);

    expect(next).toHaveBeenCalledTimes(1);
  });

  it('returns internal server error when unexpected error occurs', () => {
    const headerSchema = {
      validate: (): { error: unknown } => {
        throw new Error('Unexpected failure');
      }
    } as unknown as Joi.ObjectSchema;

    const middleware = new RequestSchemaMiddleware({ headerSchema }).validate();
    const req = createRequest();
    const res = createResponse();
    const next = jest.fn();

    execute(middleware, req, res, next);

    expect(next).not.toHaveBeenCalled();
    expect(res.status).toHaveBeenCalledWith(500);
    expect(res.payload).toEqual({
      message: 'An unexpected error occurred.',
      code: 'INTERNAL_SERVER_ERROR'
    });
    expect(res.errorDetails).toBeInstanceOf(Error);
  });

  it('propagates CustomRequestError metadata when thrown', () => {
    const customError = new CustomRequestError({
      message: 'Custom schema error',
      statusCode: 422,
      code: 'CUSTOM_SCHEMA'
    });
    const headerSchema = {
      validate: (): { error: BadRequestError } => {
        throw customError;
      }
    } as unknown as Joi.ObjectSchema;

    const middleware = new RequestSchemaMiddleware({ headerSchema }).validate();
    const req = createRequest();
    const res = createResponse();
    const next = jest.fn();

    execute(middleware, req, res, next);

    expect(res.status).toHaveBeenCalledWith(422);
    expect(res.payload).toEqual({
      message: 'Custom schema error',
      code: 'CUSTOM_SCHEMA'
    });
    expect(res.errorDetails).toBe(customError);
  });
});

