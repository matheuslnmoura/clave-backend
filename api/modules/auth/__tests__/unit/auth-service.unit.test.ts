import AuthService from '../../service/auth-service';
import type { UserSchema } from '../../../../models/user-model';
import {
  ConflictError,
  UnauthorizedError,
  UnexpectedError,
  RefreshTokenNotFoundError,
  RefreshTokenOwnershipError,
  RefreshTokenRevokedError,
  RefreshTokenExpiredError
} from '../../../../exceptions/exceptions';
import UserRepository from '../../../users/repository/user-repository';
import UserRefreshTokenRepository from '../../repository/user-refresh-token-repository';
import PasswordManager from '../../../../utils/password-manager/password-manager';
import { TokenManager } from '../../../../utils/token-manager/token-manager';
import { nanoid } from 'nanoid';

jest.mock('../../../users/repository/user-repository');
jest.mock('../../repository/user-refresh-token-repository');
jest.mock('../../../../utils/password-manager/password-manager');
jest.mock('../../../../utils/token-manager/token-manager');
jest.mock('nanoid', () => ({
  nanoid: jest.fn()
}));

jest.mock('../../../../config/logger/logger', () => ({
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

type Mocked<T> = jest.Mocked<T>;

const buildUser = (overrides: Partial<UserSchema> = {}): UserSchema => ({
  id: 1,
  userId: 'user-123',
  name: 'John Doe',
  contacts: {
    email: 'john@example.com',
    phone: '1234567890'
  },
  passwordHash: 'hashed-password',
  birthdate: new Date('1990-01-01T00:00:00.000Z'),
  status: 'active',
  profilePictureUrl: 'https://example.com/avatar.png',
  createdAt: new Date('2020-01-01T00:00:00.000Z'),
  updatedAt: new Date('2020-01-02T00:00:00.000Z'),
  deletedAt: null,
  ...overrides
});

describe('AuthService', () => {
  let service: AuthService;
  let userRepository: Mocked<UserRepository>;
  let refreshTokenRepository: Mocked<UserRefreshTokenRepository>;
  let passwordManager: Mocked<PasswordManager>;
  let tokenManager: Mocked<TokenManager>;

  beforeAll(() => {
    process.env.APPLICATION_ENVIRONMENT = 'testing';
  });

  beforeEach(() => {
    jest.clearAllMocks();
    (UserRepository as unknown as jest.Mock).mockImplementation(() => ({
      findByEmail: jest.fn(),
      findById: jest.fn(),
      create: jest.fn()
    }));
    (UserRefreshTokenRepository as unknown as jest.Mock).mockImplementation(() => ({
      create: jest.fn(),
      rotateToken: jest.fn(),
      deleteByHash: jest.fn(),
      revokeAllForUser: jest.fn()
    }));
    (PasswordManager as unknown as jest.Mock).mockImplementation(() => ({
      createPasswordHash: jest.fn(),
      verifyPasswordHash: jest.fn()
    }));
    (TokenManager as unknown as jest.Mock).mockImplementation(() => ({
      generateAccessToken: jest.fn(),
      generateRefreshToken: jest.fn(),
      generateRefreshTokenHash: jest.fn(),
      getRefreshTokenExpiryDate: jest.fn(),
      verifyRefreshToken: jest.fn()
    }));
    (nanoid as jest.Mock).mockReturnValue('generated-id');

    service = new AuthService();
    userRepository = (service as unknown as { userRepository: UserRepository }).userRepository as Mocked<UserRepository>;
    refreshTokenRepository = (service as unknown as { refreshTokenRepository: UserRefreshTokenRepository }).refreshTokenRepository as Mocked<UserRefreshTokenRepository>;
    passwordManager = (service as unknown as { passwordManager: PasswordManager }).passwordManager as Mocked<PasswordManager>;
    tokenManager = (service as unknown as { tokenManager: TokenManager }).tokenManager as Mocked<TokenManager>;
  });

  describe('createUser', () => {
    it('creates a user successfully', async () => {
      passwordManager.createPasswordHash.mockResolvedValue('hashed');
      userRepository.create.mockResolvedValue(buildUser());

      const payload = {
        name: 'John',
        phone: '123',
        email: 'john@example.com',
        password: 'secret',
        birthdate: new Date('1990-01-01')
      };

      const result = await service.createUser(payload);

      expect(nanoid).toHaveBeenCalled();
      expect(passwordManager.createPasswordHash).toHaveBeenCalledWith({ password: 'secret' });

      const [ createArgs ] = userRepository.create.mock.calls[0] as [{ user: {
        userId: string;
        contacts: { phone: string; email: string };
        passwordHash: string;
      } }];

      expect(createArgs.user).toMatchObject({
        userId: 'generated-id',
        contacts: {
          phone: '123',
          email: 'john@example.com'
        },
        passwordHash: 'hashed'
      });
      expect(result).toEqual(buildUser());
    });

    it('throws ConflictError when email already exists', async () => {
      const error = { code: '23505', constraint: 'users_email_key' };
      passwordManager.createPasswordHash.mockResolvedValue('hashed');
      userRepository.create.mockRejectedValue(error);

      await expect(service.createUser({
        name: 'John',
        phone: '123',
        email: 'john@example.com',
        password: 'secret',
        birthdate: new Date()
      })).rejects.toThrow(ConflictError);
    });

    it('throws ConflictError when phone already exists', async () => {
      const error = { code: '23505', constraint: 'users_phone_key' };
      passwordManager.createPasswordHash.mockResolvedValue('hashed');
      userRepository.create.mockRejectedValue(error);

      await expect(service.createUser({
        name: 'John',
        phone: '123',
        email: 'john@example.com',
        password: 'secret',
        birthdate: new Date()
      })).rejects.toThrow(ConflictError);
    });

    it('throws UnexpectedError for unknown errors', async () => {
      passwordManager.createPasswordHash.mockResolvedValue('hashed');
      const error = new Error('db failure');
      userRepository.create.mockRejectedValue(error);

      await expect(service.createUser({
        name: 'John',
        phone: '123',
        email: 'john@example.com',
        password: 'secret',
        birthdate: new Date()
      })).rejects.toThrow(UnexpectedError);
    });
  });

  describe('authenticateUser', () => {
    it('authenticates the user and stores refresh token metadata', async () => {
      const user = buildUser();
      userRepository.findByEmail.mockResolvedValue(user);
      passwordManager.verifyPasswordHash.mockResolvedValue(true);
      tokenManager.generateAccessToken.mockReturnValue('access-token');
      tokenManager.generateRefreshToken.mockReturnValue('refresh-token');
      tokenManager.generateRefreshTokenHash.mockReturnValue('hash');
      tokenManager.getRefreshTokenExpiryDate.mockReturnValue(new Date('2024-01-01'));

      const result = await service.authenticateUser({ email: user.contacts.email, password: 'secret' });

      expect(passwordManager.verifyPasswordHash).toHaveBeenCalledWith({ password: 'secret', passwordHash: user.passwordHash });
      expect(refreshTokenRepository.create).toHaveBeenCalledWith(expect.objectContaining({
        userId: user.userId,
        tokenHash: 'hash'
      }));
      expect(result).toEqual({
        accessToken: 'access-token',
        refreshToken: 'refresh-token',
        userId: user.userId
      });
    });

    it('throws UnauthorizedError when user is not found', async () => {
      userRepository.findByEmail.mockResolvedValue(null);

      await expect(service.authenticateUser({ email: 'missing@example.com', password: 'secret' })).rejects.toThrow(UnauthorizedError);
    });

    it('throws UnauthorizedError when password is invalid', async () => {
      const user = buildUser();
      userRepository.findByEmail.mockResolvedValue(user);
      passwordManager.verifyPasswordHash.mockResolvedValue(false);

      await expect(service.authenticateUser({ email: user.contacts.email, password: 'wrong' })).rejects.toThrow(UnauthorizedError);
    });
  });

  describe('refreshToken', () => {
    it('rotates refresh token and returns new tokens', async () => {
      const user = buildUser();
      tokenManager.verifyRefreshToken.mockReturnValue({ userId: user.userId });
      userRepository.findById.mockResolvedValue(user);
      tokenManager.generateRefreshTokenHash.mockReturnValueOnce('current-hash').mockReturnValueOnce('new-hash');
      tokenManager.generateAccessToken.mockReturnValue('new-access');
      tokenManager.generateRefreshToken.mockReturnValue('new-refresh');

      const result = await service.refreshToken({ refreshToken: 'token' });

      expect(refreshTokenRepository.rotateToken).toHaveBeenCalledWith(expect.objectContaining({
        currentTokenHash: 'current-hash',
        newTokenHash: 'new-hash',
        userId: user.userId
      }));
      expect(result).toEqual({
        accessToken: 'new-access',
        refreshToken: 'new-refresh',
        userId: user.userId
      });
    });

    it('throws UnauthorizedError when refresh token is invalid', async () => {
      tokenManager.verifyRefreshToken.mockReturnValue(null);

      await expect(service.refreshToken({ refreshToken: 'token' })).rejects.toThrow(UnauthorizedError);
    });

    it('throws UnauthorizedError when user is missing', async () => {
      tokenManager.verifyRefreshToken.mockReturnValue({ userId: 'user-123' });
      userRepository.findById.mockResolvedValue(null);

      await expect(service.refreshToken({ refreshToken: 'token' })).rejects.toThrow(UnauthorizedError);
    });

    it('maps repository errors to UnauthorizedError', async () => {
      const user = buildUser();
      tokenManager.verifyRefreshToken.mockReturnValue({ userId: user.userId });
      userRepository.findById.mockResolvedValue(user);
      tokenManager.generateRefreshTokenHash.mockReturnValue('hash');
      tokenManager.generateRefreshToken.mockReturnValue('new-refresh');
      tokenManager.generateAccessToken.mockReturnValue('new-access');
      tokenManager.getRefreshTokenExpiryDate.mockReturnValue(new Date('2025-01-01'));

      refreshTokenRepository.rotateToken.mockRejectedValueOnce(new RefreshTokenNotFoundError());
      await expect(service.refreshToken({ refreshToken: 'token' })).rejects.toThrow(UnauthorizedError);

      refreshTokenRepository.rotateToken.mockRejectedValueOnce(new RefreshTokenOwnershipError());
      await expect(service.refreshToken({ refreshToken: 'token' })).rejects.toThrow(UnauthorizedError);

      refreshTokenRepository.rotateToken.mockRejectedValueOnce(new RefreshTokenRevokedError());
      await expect(service.refreshToken({ refreshToken: 'token' })).rejects.toThrow(UnauthorizedError);

      refreshTokenRepository.rotateToken.mockRejectedValueOnce(new RefreshTokenExpiredError());
      await expect(service.refreshToken({ refreshToken: 'token' })).rejects.toThrow(UnauthorizedError);

      const unexpected = new Error('db failure');
      refreshTokenRepository.rotateToken.mockRejectedValueOnce(unexpected);
      await expect(service.refreshToken({ refreshToken: 'token' })).rejects.toThrow(unexpected);
    });
  });

  describe('logout', () => {
    it('skips deletion when refresh token is missing', async () => {
      const loggerInfoSpy = jest.spyOn(service['logger'], 'info');

      await service.logout({ userId: 'user-123' });

      expect(loggerInfoSpy).toHaveBeenCalledWith(expect.objectContaining({
        logMessage: 'No refresh token found. User cannot generate new accessToken.'
      }));
      expect(refreshTokenRepository.deleteByHash).not.toHaveBeenCalled();
    });

    it('deletes refresh token when present', async () => {
      tokenManager.generateRefreshTokenHash.mockReturnValue('hash');

      await service.logout({ userId: 'user-123', refreshToken: 'token' });

      expect(refreshTokenRepository.deleteByHash).toHaveBeenCalledWith({ tokenHash: 'hash' });
    });
  });

  describe('logoutFromAllDevices', () => {
    it('returns early when user is not found', async () => {
      const loggerInfoSpy = jest.spyOn(service['logger'], 'info');
      userRepository.findById.mockResolvedValue(null);

      await service.logoutFromAllDevices({ userId: 'missing' });

      expect(loggerInfoSpy).toHaveBeenCalledWith(expect.objectContaining({
        logMessage: 'No user matches userId'
      }));
      expect(refreshTokenRepository.revokeAllForUser).not.toHaveBeenCalled();
    });

    it('revokes all refresh tokens when user exists', async () => {
      const user = buildUser();
      userRepository.findById.mockResolvedValue(user);

      await service.logoutFromAllDevices({ userId: user.userId });

      expect(refreshTokenRepository.revokeAllForUser).toHaveBeenCalledWith({ userId: user.userId });
    });
  });
});
