import testingConfig from '../../environment-config/testing';
import { Logger } from '../logger';
import type { Request, Response } from 'express';

describe('Logger', () => {
  let logger: Logger;
  beforeEach(() => {
    jest.clearAllMocks();
    logger = new Logger({ env: 'testing', config: testingConfig });
    logger.clearRequestId();
  });

  it('should create a logger instance', () => {
    expect(logger).toBeDefined();
  });

  it('should set and get the request id', () => {
    logger.setRequestId('123');
    expect(logger['requestId']).toBe('123');
  });

  it('should clear the request id', () => {
    logger.setRequestId('123');
    logger.clearRequestId();
    expect(logger['requestId']).toBeUndefined();
  });

  it('should get the log info', () => {
    logger.setRequestId('123');
    const logInfo = logger['getLogInfo']({ actor: 'test', role: 'test', className: 'test', method: 'test' });
    expect(logInfo).toBe('requestId: [123] | env: [testing] | role: [test] | actor: [test] | className: [test] | method: [test]');
  });

  it('should get the log info without request id', () => {
    const logInfo = logger['getLogInfo']({ actor: 'test', role: 'test', className: 'test', method: 'test' });
    expect(logInfo).toBe('env: [testing] | role: [test] | actor: [test] | className: [test] | method: [test]');
  });

  it('should sanitize the body', () => {
    const body = { password: '123456', passwordHash: 'passwordHash' };
    const sanitizedBody = logger['sanitizeBody']({ body });
    expect(sanitizedBody).toEqual({ password: 'redacted', passwordHash: 'redacted' });
  });

  it('should get the request info', () => {
    const req = {
      method: 'GET',
      originalUrl: 'http://localhost:3000/test',
      url: 'http://localhost:3000/test/not-original-url',
      headers: { 'x-api-key': '123456' },
      body: { password: '123456', passwordHash: 'passwordHash' }
    } as unknown as Request;
    const requestInfo = logger['getRequestInfo']({ req });
    expect(requestInfo).toEqual({
      method: 'GET',
      url: 'http://localhost:3000/test',
      headers: { 'x-api-key': '123456' },
      body: { password: 'redacted', passwordHash: 'redacted' },
      params: undefined,
      query: undefined
    });
  });

  it('should get request info without originalUrl', () => {
    const req = {
      method: 'GET',
      url: 'http://localhost:3000/test',
      headers: { 'x-api-key': '123456' },
      body: { password: '123456', passwordHash: 'passwordHash' }
    } as unknown as Request;
    const requestInfo = logger['getRequestInfo']({ req });
    expect(requestInfo).toEqual({
      method: 'GET',
      url: 'http://localhost:3000/test',
      headers: { 'x-api-key': '123456' },
      body: { password: 'redacted', passwordHash: 'redacted' },
      params: undefined,
      query: undefined
    });
  });

  it('should return undefined if the request is not provided', () => {
    const requestInfo = logger['getRequestInfo']({ req: undefined });
    expect(requestInfo).toBeUndefined();
  });

  it('should get the request info if body is not an object', () => {
    const req = {
      method: 'GET',
      originalUrl: 'http://localhost:3000/test',
      url: 'http://localhost:3000/test',
      headers: { 'x-api-key': '123456' },
      body: 'not an object'
    } as unknown as Request;
    const requestInfo = logger['getRequestInfo']({ req });
    expect(requestInfo).toEqual({
      method: 'GET',
      url: 'http://localhost:3000/test',
      headers: { 'x-api-key': '123456' },
      body: undefined,
      params: undefined,
      query: undefined
    });
  });

  it('should get request info if obdy is null', () => {
    const req = {
      method: 'GET',
      originalUrl: 'http://localhost:3000/test',
      url: 'http://localhost:3000/test',
      headers: { 'x-api-key': '123456' },
      body: null
    } as unknown as Request;

    const requestInfo = logger['getRequestInfo']({ req });
    expect(requestInfo).toEqual({
      method: 'GET',
      url: 'http://localhost:3000/test',
      headers: { 'x-api-key': '123456' },
      body: undefined,
      params: undefined,
      query: undefined
    });
  });

  it('should get request info if body is undefined', () => {
    const req = {
      method: 'GET',
      originalUrl: 'http://localhost:3000/test',
      url: 'http://localhost:3000/test',
      headers: { 'x-api-key': '123456' },
      body: undefined
    } as unknown as Request;
    const requestInfo = logger['getRequestInfo']({ req });
    expect(requestInfo).toEqual({
      method: 'GET',
      url: 'http://localhost:3000/test',
      headers: { 'x-api-key': '123456' },
      body: undefined,
      params: undefined,
      query: undefined
    });
  });

  it('should get request info with req params', () => {
    const req = {
      method: 'GET',
      originalUrl: 'http://localhost:3000/test',
      url: 'http://localhost:3000/test',
      headers: { 'x-api-key': '123456' },
      body: undefined,
      params: { id: '123' }
    } as unknown as Request;
    const requestInfo = logger['getRequestInfo']({ req });
    expect(requestInfo).toEqual({
      method: 'GET',
      url: 'http://localhost:3000/test',
      headers: { 'x-api-key': '123456' },
      body: undefined,
      params: { id: '123' },
      query: undefined
    });
  });

  it('should get request info with req query', () => {
    const req = {
      method: 'GET',
      originalUrl: 'http://localhost:3000/test',
      url: 'http://localhost:3000/test',
      headers: { 'x-api-key': '123456' },
      body: undefined,
      params: undefined,
      query: { id: '123' }
    } as unknown as Request;
    const requestInfo = logger['getRequestInfo']({ req });
    expect(requestInfo).toEqual({
      method: 'GET',
      url: 'http://localhost:3000/test',
      headers: { 'x-api-key': '123456' },
      body: undefined,
      params: undefined,
      query: { id: '123' }
    });
  });

  it('should get the response info', () => {
    const resBody = { message: 'Hello, world!' };
    const res = {
      statusCode: 200,
      statusMessage: 'OK',
      headers: { 'x-api-key': '123456' },
      body: resBody,
      getHeaders: () => { return { 'x-api-key': '123456' }; }
    } as unknown as Response;

    const responseInfo = logger['getResponseInfo']({ res, metadata: resBody });
    expect(responseInfo).toEqual({
      statusCode: 200,
      statusMessage: 'OK',
      headers: { 'x-api-key': '123456' },
      body: { message: 'Hello, world!' }
    });
  });

  it('should return undefined if the response is not provided', () => {
    const responseInfo = logger['getResponseInfo']({ res: undefined });
    expect(responseInfo).toBeUndefined();
  });

  it('should write the log on console', () => {
    const metadata = { message: 'Hello, world!' };
    logger.setRequestId('123');
    const logInfo = logger['getLogInfo']({ actor: 'actor-test', role: 'role-test', className: 'className-test', method: 'method-test' });

    const requestInfo = logger['getRequestInfo']({
      req: {
        method: 'GET',
        originalUrl: 'http://localhost:3000/test',
        url: 'http://localhost:3000/test',
        headers: { 'x-api-key': '123456' },
        body: undefined
      } as unknown as Request });

    const responseInfo = logger['getResponseInfo']({
      res: {
        statusCode: 200,
        statusMessage: 'OK',
        headers: { 'x-api-key': '123456' },
        body: { message: 'Hello, world!' },
        getHeaders: () => { return { 'x-api-key': '123456' }; }
      } as unknown as Response,
      metadata
    });

    const consoleLogSpy = jest.spyOn(console, 'log').mockImplementation();

    logger['writeOnConsole']({ type: 'info', logInfo, logMessage: 'test message', metadata, requestInfo, responseInfo });

    expect(consoleLogSpy).toHaveBeenCalledWith('----- \n');
    expect(consoleLogSpy).toHaveBeenCalledWith('INFO => requestId: [123] | env: [testing] | role: [role-test] | actor: [actor-test] | className: [className-test] | method: [method-test]');
    expect(consoleLogSpy).toHaveBeenCalledWith('Log => [test message]');
    expect(consoleLogSpy).toHaveBeenCalledWith('-');
    expect(consoleLogSpy).toHaveBeenCalledWith('Metadata => [{"message":"Hello, world!"}]');
    expect(consoleLogSpy).toHaveBeenCalledWith('Request Info => [{"method":"GET","url":"http://localhost:3000/test","headers":{"x-api-key":"123456"}}]');
    expect(consoleLogSpy).toHaveBeenCalledWith('-');
    expect(consoleLogSpy).toHaveBeenCalledWith('Response Info => [{"statusCode":200,"statusMessage":"OK","headers":{"x-api-key":"123456"},"body":{"message":"Hello, world!"}}]');
  });

  it('should write the log on console without metadata', () => {
    logger.setRequestId('123');
    const logInfo = logger['getLogInfo']({ actor: 'actor-test', role: 'role-test', className: 'className-test', method: 'method-test' });

    const requestInfo = logger['getRequestInfo']({
      req: {
        method: 'GET',
        originalUrl: 'http://localhost:3000/test',
        url: 'http://localhost:3000/test',
        headers: { 'x-api-key': '123456' },
        body: undefined
      } as unknown as Request });

    const responseInfo = logger['getResponseInfo']({
      res: {
        statusCode: 200,
        statusMessage: 'OK',
        headers: { 'x-api-key': '123456' },
        body: { message: 'Hello, world!' },
        getHeaders: () => { return { 'x-api-key': '123456' }; }
      } as unknown as Response,
      metadata: { message: 'Hello, world!' }
    });

    const consoleLogSpy = jest.spyOn(console, 'log').mockImplementation();

    logger['writeOnConsole']({ type: 'info', logInfo, logMessage: 'test message', requestInfo, responseInfo });

    expect(consoleLogSpy).toHaveBeenCalledWith('----- \n');
    expect(consoleLogSpy).toHaveBeenCalledWith('INFO => requestId: [123] | env: [testing] | role: [role-test] | actor: [actor-test] | className: [className-test] | method: [method-test]');
    expect(consoleLogSpy).toHaveBeenCalledWith('Log => [test message]');
    expect(consoleLogSpy).toHaveBeenCalledWith('-');
    expect(consoleLogSpy).toHaveBeenCalledWith('Request Info => [{"method":"GET","url":"http://localhost:3000/test","headers":{"x-api-key":"123456"}}]');
    expect(consoleLogSpy).toHaveBeenCalledWith('-');
    expect(consoleLogSpy).toHaveBeenCalledWith('Response Info => [{"statusCode":200,"statusMessage":"OK","headers":{"x-api-key":"123456"},"body":{"message":"Hello, world!"}}]');
  });

  it('should write the log on console without metadata and requestInfo', () => {
    logger.setRequestId('123');
    const logInfo = logger['getLogInfo']({ actor: 'actor-test', role: 'role-test', className: 'className-test', method: 'method-test' });

    const responseInfo = logger['getResponseInfo']({
      res: {
        statusCode: 200,
        statusMessage: 'OK',
        headers: { 'x-api-key': '123456' },
        body: { message: 'Hello, world!' },
        getHeaders: () => { return { 'x-api-key': '123456' }; }
      } as unknown as Response,
      metadata: { message: 'Hello, world!' }
    });

    const consoleLogSpy = jest.spyOn(console, 'log').mockImplementation();

    logger['writeOnConsole']({ type: 'info', logInfo, logMessage: 'test message', responseInfo });

    expect(consoleLogSpy).toHaveBeenCalledWith('----- \n');
    expect(consoleLogSpy).toHaveBeenCalledWith('INFO => requestId: [123] | env: [testing] | role: [role-test] | actor: [actor-test] | className: [className-test] | method: [method-test]');
    expect(consoleLogSpy).toHaveBeenCalledWith('Log => [test message]');
    expect(consoleLogSpy).toHaveBeenCalledWith('-');
    expect(consoleLogSpy).toHaveBeenCalledWith('Response Info => [{"statusCode":200,"statusMessage":"OK","headers":{"x-api-key":"123456"},"body":{"message":"Hello, world!"}}]');
  });

  it('should write the log on console without metadata, requestInfo and responseInfo', () => {
    logger.setRequestId('123');
    const logInfo = logger['getLogInfo']({ actor: 'actor-test', role: 'role-test', className: 'className-test', method: 'method-test' });

    const consoleLogSpy = jest.spyOn(console, 'log').mockImplementation();

    logger['writeOnConsole']({ type: 'info', logInfo, logMessage: 'test message' });

    expect(consoleLogSpy).toHaveBeenCalledWith('----- \n');
    expect(consoleLogSpy).toHaveBeenCalledWith('INFO => requestId: [123] | env: [testing] | role: [role-test] | actor: [actor-test] | className: [className-test] | method: [method-test]');
    expect(consoleLogSpy).toHaveBeenCalledWith('Log => [test message]');
  });

  it('should call writeOnConsole if config.log.info.console is true', () => {
    const config = {
      ...testingConfig,
      log: {
        ...testingConfig.log,
        info: {
          ...testingConfig.log.info,
          console: true
        }
      }
    };

    const logger = new Logger({ env: 'testing', config });
    const writeOnConsoleSpy = jest.spyOn((logger as unknown) as { writeOnConsole: Logger['writeOnConsole'] }, 'writeOnConsole').mockImplementation();
    logger.setRequestId('123');
    logger['writeLog']({ type: 'info', actor: 'actor-test', role: 'role-test', className: 'className-test', method: 'method-test', logMessage: 'test message' });

    expect(writeOnConsoleSpy).toHaveBeenCalledWith({
      type: 'info',
      logInfo: 'requestId: [123] | env: [testing] | role: [role-test] | actor: [actor-test] | className: [className-test] | method: [method-test]',
      logMessage: 'test message',
      metadata: undefined,
      requestInfo: undefined,
      responseInfo: undefined
    });
  });

  it('should not call writeOnConsole if config.log.info.console is false', () => {
    const config = {
      ...testingConfig,
      log: {
        ...testingConfig.log,
        info: {
          ...testingConfig.log.info,
          console: false
        }
      }
    };

    const logger = new Logger({ env: 'testing', config });
    const writeOnConsoleSpy = jest.spyOn((logger as unknown) as { writeOnConsole: Logger['writeOnConsole'] }, 'writeOnConsole').mockImplementation();
    logger.setRequestId('123');
    logger['writeLog']({ type: 'info', actor: 'actor-test', role: 'role-test', className: 'className-test', method: 'method-test', logMessage: 'test message' });

    expect(writeOnConsoleSpy).not.toHaveBeenCalled();
  });

});

describe('Logger Public Methods', () => {
  let logger: Logger;
  beforeEach(() => {
    jest.clearAllMocks();
    logger = new Logger({ env: 'testing', config: testingConfig });
    logger.clearRequestId();
  });

  it('should logInfo', () => {
    const metadata = { message: 'Hello, world!' };
    logger.setRequestId('123');

    const req = {
      method: 'GET',
      originalUrl: 'http://localhost:3000/test',
      url: 'http://localhost:3000/test',
      headers: { 'x-api-key': '123456' },
      body: undefined
    } as unknown as Request;

    const res ={
      statusCode: 200,
      statusMessage: 'OK',
      headers: { 'x-api-key': '123456' },
      body: { message: 'Hello, world!' },
      getHeaders: () => { return { 'x-api-key': '123456' }; }
    } as unknown as Response;

    const consoleLogSpy = jest.spyOn(console, 'log').mockImplementation();

    logger.info({
      actor: 'actor-test',
      role: 'role-test',
      className: 'className-test',
      method: 'method-test',
      logMessage: 'test message',
      metadata,
      req,
      res
    });

    expect(consoleLogSpy).toHaveBeenCalledWith('----- \n');
    expect(consoleLogSpy).toHaveBeenCalledWith('INFO => requestId: [123] | env: [testing] | role: [role-test] | actor: [actor-test] | className: [className-test] | method: [method-test]');
    expect(consoleLogSpy).toHaveBeenCalledWith('Log => [test message]');
    expect(consoleLogSpy).toHaveBeenCalledWith('-');
    expect(consoleLogSpy).toHaveBeenCalledWith('Metadata => [{"message":"Hello, world!"}]');
    expect(consoleLogSpy).toHaveBeenCalledWith('Request Info => [{"method":"GET","url":"http://localhost:3000/test","headers":{"x-api-key":"123456"}}]');
    expect(consoleLogSpy).toHaveBeenCalledWith('-');
    expect(consoleLogSpy).toHaveBeenCalledWith('Response Info => [{"statusCode":200,"statusMessage":"OK","headers":{"x-api-key":"123456"},"body":{"message":"Hello, world!"}}]');
  });

  it('should logWarn', () => {
    const metadata = { message: 'Hello, world!' };
    logger.setRequestId('123');

    const req = {
      method: 'GET',
      originalUrl: 'http://localhost:3000/test',
      url: 'http://localhost:3000/test',
      headers: { 'x-api-key': '123456' },
      body: undefined
    } as unknown as Request;

    const res ={
      statusCode: 200,
      statusMessage: 'OK',
      headers: { 'x-api-key': '123456' },
      body: { message: 'Hello, world!' },
      getHeaders: () => { return { 'x-api-key': '123456' }; }
    } as unknown as Response;

    const consoleLogSpy = jest.spyOn(console, 'log').mockImplementation();

    logger.warn({
      actor: 'actor-test',
      role: 'role-test',
      className: 'className-test',
      method: 'method-test',
      logMessage: 'test message',
      metadata,
      req,
      res
    });

    expect(consoleLogSpy).toHaveBeenCalledWith('----- \n');
    expect(consoleLogSpy).toHaveBeenCalledWith('WARN => requestId: [123] | env: [testing] | role: [role-test] | actor: [actor-test] | className: [className-test] | method: [method-test]');
    expect(consoleLogSpy).toHaveBeenCalledWith('Log => [test message]');
    expect(consoleLogSpy).toHaveBeenCalledWith('-');
    expect(consoleLogSpy).toHaveBeenCalledWith('Metadata => [{"message":"Hello, world!"}]');
    expect(consoleLogSpy).toHaveBeenCalledWith('Request Info => [{"method":"GET","url":"http://localhost:3000/test","headers":{"x-api-key":"123456"}}]');
    expect(consoleLogSpy).toHaveBeenCalledWith('-');
    expect(consoleLogSpy).toHaveBeenCalledWith('Response Info => [{"statusCode":200,"statusMessage":"OK","headers":{"x-api-key":"123456"},"body":{"message":"Hello, world!"}}]');
  });

  it('should logError', () => {
    const metadata = { message: 'Hello, world!' };
    logger.setRequestId('123');

    const req = {
      method: 'GET',
      originalUrl: 'http://localhost:3000/test',
      url: 'http://localhost:3000/test',
      headers: { 'x-api-key': '123456' },
      body: undefined
    } as unknown as Request;

    const res ={
      statusCode: 200,
      statusMessage: 'OK',
      headers: { 'x-api-key': '123456' },
      body: { message: 'Hello, world!' },
      getHeaders: () => { return { 'x-api-key': '123456' }; }
    } as unknown as Response;

    const consoleLogSpy = jest.spyOn(console, 'log').mockImplementation();

    logger.error({
      actor: 'actor-test',
      role: 'role-test',
      className: 'className-test',
      method: 'method-test',
      logMessage: 'test message',
      metadata,
      req,
      res
    });

    expect(consoleLogSpy).toHaveBeenCalledWith('----- \n');
    expect(consoleLogSpy).toHaveBeenCalledWith('ERROR => requestId: [123] | env: [testing] | role: [role-test] | actor: [actor-test] | className: [className-test] | method: [method-test]');
    expect(consoleLogSpy).toHaveBeenCalledWith('Log => [test message]');
    expect(consoleLogSpy).toHaveBeenCalledWith('-');
    expect(consoleLogSpy).toHaveBeenCalledWith('Metadata => [{"message":"Hello, world!"}]');
    expect(consoleLogSpy).toHaveBeenCalledWith('Request Info => [{"method":"GET","url":"http://localhost:3000/test","headers":{"x-api-key":"123456"}}]');
    expect(consoleLogSpy).toHaveBeenCalledWith('-');
    expect(consoleLogSpy).toHaveBeenCalledWith('Response Info => [{"statusCode":200,"statusMessage":"OK","headers":{"x-api-key":"123456"},"body":{"message":"Hello, world!"}}]');
  });

  it('should logSuccess', () => {
    const metadata = { message: 'Hello, world!' };
    logger.setRequestId('123');

    const req = {
      method: 'GET',
      originalUrl: 'http://localhost:3000/test',
      url: 'http://localhost:3000/test',
      headers: { 'x-api-key': '123456' },
      body: undefined
    } as unknown as Request;

    const res ={
      statusCode: 200,
      statusMessage: 'OK',
      headers: { 'x-api-key': '123456' },
      body: { message: 'Hello, world!' },
      getHeaders: () => { return { 'x-api-key': '123456' }; }
    } as unknown as Response;

    const consoleLogSpy = jest.spyOn(console, 'log').mockImplementation();

    logger.success({
      actor: 'actor-test',
      role: 'role-test',
      className: 'className-test',
      method: 'method-test',
      logMessage: 'test message',
      metadata,
      req,
      res
    });

    expect(consoleLogSpy).toHaveBeenCalledWith('----- \n');
    expect(consoleLogSpy).toHaveBeenCalledWith('SUCCESS => requestId: [123] | env: [testing] | role: [role-test] | actor: [actor-test] | className: [className-test] | method: [method-test]');
    expect(consoleLogSpy).toHaveBeenCalledWith('Log => [test message]');
    expect(consoleLogSpy).toHaveBeenCalledWith('-');
    expect(consoleLogSpy).toHaveBeenCalledWith('Metadata => [{"message":"Hello, world!"}]');
    expect(consoleLogSpy).toHaveBeenCalledWith('Request Info => [{"method":"GET","url":"http://localhost:3000/test","headers":{"x-api-key":"123456"}}]');
    expect(consoleLogSpy).toHaveBeenCalledWith('-');
    expect(consoleLogSpy).toHaveBeenCalledWith('Response Info => [{"statusCode":200,"statusMessage":"OK","headers":{"x-api-key":"123456"},"body":{"message":"Hello, world!"}}]');
  });

  it('should logFatal', () => {
    const metadata = { message: 'Hello, world!' };
    logger.setRequestId('123');

    const req = {
      method: 'GET',
      originalUrl: 'http://localhost:3000/test',
      url: 'http://localhost:3000/test',
      headers: { 'x-api-key': '123456' },
      body: undefined
    } as unknown as Request;

    const res ={
      statusCode: 200,
      statusMessage: 'OK',
      headers: { 'x-api-key': '123456' },
      body: { message: 'Hello, world!' },
      getHeaders: () => { return { 'x-api-key': '123456' }; }
    } as unknown as Response;

    const consoleLogSpy = jest.spyOn(console, 'log').mockImplementation();

    logger.fatal({
      actor: 'actor-test',
      role: 'role-test',
      className: 'className-test',
      method: 'method-test',
      logMessage: 'test message',
      metadata,
      req,
      res
    });

    expect(consoleLogSpy).toHaveBeenCalledWith('----- \n');
    expect(consoleLogSpy).toHaveBeenCalledWith('FATAL => requestId: [123] | env: [testing] | role: [role-test] | actor: [actor-test] | className: [className-test] | method: [method-test]');
    expect(consoleLogSpy).toHaveBeenCalledWith('Log => [test message]');
    expect(consoleLogSpy).toHaveBeenCalledWith('-');
    expect(consoleLogSpy).toHaveBeenCalledWith('Metadata => [{"message":"Hello, world!"}]');
    expect(consoleLogSpy).toHaveBeenCalledWith('Request Info => [{"method":"GET","url":"http://localhost:3000/test","headers":{"x-api-key":"123456"}}]');
    expect(consoleLogSpy).toHaveBeenCalledWith('-');
    expect(consoleLogSpy).toHaveBeenCalledWith('Response Info => [{"statusCode":200,"statusMessage":"OK","headers":{"x-api-key":"123456"},"body":{"message":"Hello, world!"}}]');
  });

});