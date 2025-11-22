import jwt from 'jsonwebtoken';
import ms from 'ms';
import crypto from 'crypto';
import { UnexpectedError } from '../../../exceptions/exceptions';
import { TokenManager } from '../token-manager';

jest.mock('jsonwebtoken', () => ({
  sign: jest.fn(),
  verify: jest.fn()
}));

jest.mock('ms', () => jest.fn());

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

describe('TokenManager', () => {
  const originalEnv = { ...process.env };

  beforeAll(() => {
    process.env.APPLICATION_ENVIRONMENT = 'testing';
  });

  beforeEach(() => {
    jest.clearAllMocks();
    process.env = {
      ...originalEnv,
      APPLICATION_ENVIRONMENT: 'testing',
      JWT_ACCESS_SECRET: 'access-secret',
      JWT_REFRESH_SECRET: 'refresh-secret',
      REFRESH_TOKEN_HASH_SECRET: 'hash-secret',
      JWT_ACCESS_EXPIRY: '60s',
      JWT_REFRESH_EXPIRY: '120s'
    };
  });

  afterAll(() => {
    process.env = originalEnv;
  });

  describe('generateAccessToken', () => {
    it('signs payload with access secret and expiry', () => {
      const manager = new TokenManager();
      (jwt.sign as jest.Mock).mockReturnValue('access-token');

      const result = manager.generateAccessToken({ payload: { userId: 'user-123' } });

      expect(jwt.sign).toHaveBeenCalledWith(
        { userId: 'user-123' },
        'access-secret',
        { algorithm: 'HS256', expiresIn: process.env.JWT_ACCESS_EXPIRY }
      );
      expect(result).toBe('access-token');
    });

    it('signs payload with access secret and default expiry', () => {
      delete process.env.JWT_ACCESS_EXPIRY;
      const manager = new TokenManager();
      (jwt.sign as jest.Mock).mockReturnValue('access-token');

      const result = manager.generateAccessToken({ payload: { userId: 'user-123' } });

      expect(jwt.sign).toHaveBeenCalledWith(
        { userId: 'user-123' },
        'access-secret',
        { algorithm: 'HS256', expiresIn: '60s' }
      );
      expect(result).toBe('access-token');
    });

    it('throws UnexpectedError when access secret is missing', () => {
      delete process.env.JWT_ACCESS_SECRET;
      const manager = new TokenManager();

      expect(() => manager.generateAccessToken({ payload: { userId: 'user-123' } })).toThrow(UnexpectedError);
    });
  });

  describe('generateRefreshToken', () => {
    it('signs payload with refresh secret and expiry', () => {
      const manager = new TokenManager();
      (jwt.sign as jest.Mock).mockReturnValue('refresh-token');

      const result = manager.generateRefreshToken({ payload: { userId: 'user-123' } });

      expect(jwt.sign).toHaveBeenCalledWith(
        { userId: 'user-123' },
        'refresh-secret',
        { algorithm: 'HS256', expiresIn: process.env.JWT_REFRESH_EXPIRY }
      );
      expect(result).toBe('refresh-token');
    });

    it('signs payload with refresh secret and default expiry', () => {
      delete process.env.JWT_REFRESH_EXPIRY;
      const manager = new TokenManager();
      (jwt.sign as jest.Mock).mockReturnValue('refresh-token');

      const result = manager.generateRefreshToken({ payload: { userId: 'user-123' } });

      expect(jwt.sign).toHaveBeenCalledWith(
        { userId: 'user-123' },
        'refresh-secret',
        { algorithm: 'HS256', expiresIn: '120s' }
      );
      expect(result).toBe('refresh-token');
    });

    it('throws UnexpectedError when refresh secret is missing', () => {
      delete process.env.JWT_REFRESH_SECRET;
      const manager = new TokenManager();

      expect(() => manager.generateRefreshToken({ payload: { userId: 'user-123' } })).toThrow(UnexpectedError);
    });
  });

  describe('generateRefreshTokenHash', () => {
    it('creates HMAC hash using refresh hash secret', () => {
      const manager = new TokenManager();
      const updateSpy = jest.spyOn(crypto.Hmac.prototype, 'update');
      const digestSpy = jest.spyOn(crypto.Hmac.prototype, 'digest').mockReturnValue('hash');

      const result = manager.generateRefreshTokenHash({ refreshToken: 'refresh-token' });

      expect(updateSpy).toHaveBeenCalledWith('refresh-token');
      expect(digestSpy).toHaveBeenCalledWith('hex');
      expect(result).toBe('hash');

      updateSpy.mockRestore();
      digestSpy.mockRestore();
    });

    it('throws UnexpectedError when hash secret is missing', () => {
      delete process.env.REFRESH_TOKEN_HASH_SECRET;

      const manager = new TokenManager();

      expect(() => manager.generateRefreshTokenHash({ refreshToken: 'token' })).toThrow(UnexpectedError);
    });
  });

  describe('getRefreshTokenExpiryDate', () => {
    it('calculates expiry based on configured duration', () => {
      const manager = new TokenManager();
      (ms as unknown as jest.Mock).mockReturnValue(60000);

      const date = manager.getRefreshTokenExpiryDate();

      expect(ms).toHaveBeenCalledWith(process.env.JWT_REFRESH_EXPIRY);
      expect(date.getTime()).toBeCloseTo(Date.now() + 60000, -2);
    });
  });

  describe('verifyAccessToken', () => {
    it('returns decoded payload when verification succeeds', () => {
      const manager = new TokenManager();
      (jwt.verify as jest.Mock).mockReturnValue({ userId: 'user-123' });

      const result = manager.verifyAccessToken({ accessToken: 'token' });

      expect(jwt.verify).toHaveBeenCalledWith('token', 'access-secret');
      expect(result).toEqual({ userId: 'user-123' });
    });

    it('returns null when token is expired', () => {
      const manager = new TokenManager();
      const tokenExpiredError = new Error('expired');
      (tokenExpiredError as unknown as { name: string }).name = 'TokenExpiredError';
      (jwt.verify as jest.Mock).mockImplementation(() => { throw tokenExpiredError; });

      const result = manager.verifyAccessToken({ accessToken: 'token' });

      expect(result).toBeNull();
    });

    it('throws UnexpectedError when access secret is missing', () => {
      delete process.env.JWT_ACCESS_SECRET;
      const manager = new TokenManager();

      expect(() => manager.verifyAccessToken({ accessToken: 'token' })).toThrow(UnexpectedError);
    });
  });

  describe('verifyRefreshToken', () => {
    it('returns decoded payload when verification succeeds', () => {
      const manager = new TokenManager();
      (jwt.verify as jest.Mock).mockReturnValue({ userId: 'user-123' });

      const result = manager.verifyRefreshToken({ refreshToken: 'token' });

      expect(jwt.verify).toHaveBeenCalledWith('token', 'refresh-secret');
      expect(result).toEqual({ userId: 'user-123' });
    });

    it('returns null when refresh token is expired', () => {
      const manager = new TokenManager();
      const tokenExpiredError = new Error('expired');
      (tokenExpiredError as unknown as { name: string }).name = 'TokenExpiredError';
      (jwt.verify as jest.Mock).mockImplementation(() => { throw tokenExpiredError; });

      const result = manager.verifyRefreshToken({ refreshToken: 'token' });

      expect(result).toBeNull();
    });

    it('throws UnexpectedError when refresh secret is missing', () => {
      delete process.env.JWT_REFRESH_SECRET;
      const manager = new TokenManager();

      expect(() => manager.verifyRefreshToken({ refreshToken: 'token' })).toThrow(UnexpectedError);
    });
  });
});
