import { ConflictError, UnauthorizedError, UnexpectedError } from '../../../exceptions/exceptions';
import BaseClass from '../../../base/base-class/base-class';
import type { UserSchema } from '../../../models/user-model';
import PasswordManager from '../../../utils/password-manager/password-manager';
import UserRepository from '../../users/repository/user-repository';
import UserRefreshTokenRepository from '../repository/user-refresh-token-repository';
import { nanoid } from 'nanoid';
import type { TokensInterface } from '../../../utils/token-manager/token-manager';
import { TokenManager } from '../../../utils/token-manager/token-manager';
import { RefreshTokenNotFoundError, RefreshTokenOwnershipError, RefreshTokenRevokedError, RefreshTokenExpiredError } from '../../../exceptions/exceptions';

export interface UserPayload  {
  name: UserSchema['name'];
  phone: UserSchema['contacts']['phone'];
  email: UserSchema['contacts']['email'];
  password: string;
  birthdate: UserSchema['birthdate'];
};

interface AuthenticateUserParamsInterface extends Pick<UserPayload, 'email' | 'password'> {};

interface AuthenticateUserResponseInterface {
  accessToken: string,
  refreshToken: string,
  userId: Pick<UserSchema, 'userId'>['userId']
}

interface LogoutParamsInterface {
  refreshToken?: Pick<TokensInterface, 'refreshToken'>['refreshToken']
  userId: Pick<UserSchema, 'userId'>['userId']
}

class AuthService extends BaseClass {
  private readonly userRepository: UserRepository;
  private readonly refreshTokenRepository: UserRefreshTokenRepository;
  private readonly passwordManager: PasswordManager;
  private readonly tokenManager: TokenManager;
  constructor() {
    super();
    this.userRepository = new UserRepository();
    this.refreshTokenRepository = new UserRefreshTokenRepository();
    this.passwordManager = new PasswordManager();
    this.tokenManager = new TokenManager();
  }

  async createUser({ name, phone, email, password, birthdate }: UserPayload): Promise<UserSchema> {
    try {
      const user = {
        userId: nanoid(),
        name,
        contacts: {
          phone,
          email
        },
        passwordHash: await this.passwordManager.createPasswordHash({ password }),
        birthdate
      };
      return await this.userRepository.create({ user });
    } catch (error) {
      if (isPostgresError(error) && error.code === '23505') {
        if (error.constraint === 'users_email_key') {
          throw new ConflictError({
            message: `Email ${email} is already registered.`,
            code: 'EMAIL_ALREADY_REGISTERED'
          });
        }

        if (error.constraint === 'users_phone_key') {
          throw new ConflictError({
            message: `Phone number ${phone} is already registered.`,
            code: 'PHONE_ALREADY_REGISTERED'
          });
        }
      }

      this.logger.error({
        actor: email,
        role: 'user',
        className: 'AuthService',
        method: 'createUser',
        logMessage: 'Unexpected Error when trying to create user',
        metadata: { error }
      });

      throw new UnexpectedError({
        message: 'An unexpected error occurred while creating user.',
        code: 'POSTGRES_CREATE_ERROR'
      });
    }
  }

  async authenticateUser({ email, password }: AuthenticateUserParamsInterface): Promise<AuthenticateUserResponseInterface> {
    const user = await this.userRepository.findByEmail({ email });
    if (user === null) throw new UnauthorizedError({ message: 'Invalid email or password', code: 'INVALID_CREDENTIALS' });
    const isValidPassword = await this.passwordManager.verifyPasswordHash({ password, passwordHash: user.passwordHash });
    if (!isValidPassword) throw new UnauthorizedError({ message: 'Invalid email or password', code: 'INVALID_CREDENTIALS' });

    const payload = { userId: user.userId };
    const accessToken = this.tokenManager.generateAccessToken({ payload });
    const refreshToken = this.tokenManager.generateRefreshToken({ payload });
    const refreshTokenHash = this.tokenManager.generateRefreshTokenHash({ refreshToken });

    await this.refreshTokenRepository.create({
      userId: user.userId,
      tokenHash: refreshTokenHash,
      expiresAt: this.tokenManager.getRefreshTokenExpiryDate(),
      deviceId: 'unknown',
      userAgent: 'unknown'
    });

    return { accessToken, refreshToken, userId: user.userId };

  }

  async refreshToken({ refreshToken }: { refreshToken: string }): Promise<AuthenticateUserResponseInterface> {
    const verificationPayload = this.tokenManager.verifyRefreshToken({ refreshToken });
    const userId = verificationPayload?.userId;
    if (userId === undefined || userId === null) {
      throw new UnauthorizedError({ message: 'Invalid refresh token', code: 'INVALID_REFRESH_TOKEN' });
    }

    const refreshTokenHash = this.tokenManager.generateRefreshTokenHash({ refreshToken });

    const user = await this.userRepository.findById({ userId });
    if (user === null) {
      throw new UnauthorizedError({ message: 'No user related to refresh token', code: 'INVALID_REFRESH_TOKEN' });
    }

    const newAccessToken = this.tokenManager.generateAccessToken({ payload: { userId } });
    const newRefreshToken = this.tokenManager.generateRefreshToken({ payload: { userId } });
    const newRefreshTokenHash = this.tokenManager.generateRefreshTokenHash({ refreshToken: newRefreshToken });

    try {
      await this.refreshTokenRepository.rotateToken({
        currentTokenHash: refreshTokenHash,
        newTokenHash: newRefreshTokenHash,
        userId: user.userId,
        expiresAt: this.tokenManager.getRefreshTokenExpiryDate(),
        deviceId: 'unknown',
        userAgent: 'unknown'
      });
    } catch (error) {
      if (
        error instanceof RefreshTokenNotFoundError ||
        error instanceof RefreshTokenOwnershipError ||
        error instanceof RefreshTokenRevokedError
      ) {
        throw new UnauthorizedError({ message: 'Invalid refresh token', code: 'INVALID_REFRESH_TOKEN' });
      }

      if (error instanceof RefreshTokenExpiredError) {
        throw new UnauthorizedError({ message: 'Expired refresh token', code: 'INVALID_REFRESH_TOKEN' });
      }

      throw error;
    }

    return {
      accessToken: newAccessToken,
      refreshToken: newRefreshToken,
      userId: user.userId
    };
  }

  async logout({ userId, refreshToken }: LogoutParamsInterface): Promise<void> {
    if (refreshToken === undefined) {
      this.logger.info({
        actor: userId,
        className: 'AuthService',
        method: 'logout',
        logMessage: 'No refresh token found. User cannot generate new accessToken.'
      });
      return;
    }
    const refreshTokenHash = this.tokenManager.generateRefreshTokenHash({ refreshToken });
    await this.refreshTokenRepository.deleteByHash({ tokenHash: refreshTokenHash });
  }

  async logoutFromAllDevices({ userId }: Pick<UserSchema, 'userId'>): Promise<void> {
    const user = await this.userRepository.findById({ userId });
    if (user === null) {
      this.logger.info({
        actor: userId,
        className: 'AuthService',
        method: 'logout',
        logMessage: 'No user matches userId'
      });
      return;
    }

    await this.refreshTokenRepository.revokeAllForUser({ userId: user.userId });
  }
}

export default AuthService;

interface PostgresError {
  code?: string;
  constraint?: string;
}

const isPostgresError = (error: unknown): error is PostgresError => {
  return typeof error === 'object' && error !== null && 'code' in error;
};