import { ConflictError, UnauthorizedError, UnexpectedError } from '../../../exceptions/exceptions';
import BaseClass from '../../../base/base-class/base-class';
import type { UserInterface, UserModelInterface } from '../../../models/user-model';
import PasswordManager from '../../../utils/password-manager/password-manager';
import UserRepository from '../repository/user-repository';
import { nanoid } from 'nanoid';
import type { TokensInterface, VerifyTokenResponseInterface } from '../../../utils/token-manager/token-manager';
import { TokenManager } from '../../../utils/token-manager/token-manager';

interface UserDataInterface  {
  name: UserInterface['name'];
  phone: UserInterface['contacts']['phone'];
  email: UserInterface['contacts']['email'];
  password: string;

};

interface AuthenticateUserParamsInterface extends Pick<UserDataInterface, 'email' | 'password'> {};

interface AuthenticateUserResponseInterface {
  accessToken: string,
  refreshToken: string,
  userId: Pick<UserInterface, 'userId'>['userId']
}

interface LogoutParamsInterface {
  refreshToken?: Pick<TokensInterface, 'refreshToken'>['refreshToken']
  userId: Pick<UserInterface, 'userId'>['userId']
}

class UserService extends BaseClass {
  private readonly repository: UserRepository;
  private readonly passwordManager: PasswordManager;
  private readonly tokenManager: TokenManager;
  constructor() {
    super();
    this.repository = new UserRepository();
    this.passwordManager = new PasswordManager();
    this.tokenManager = new TokenManager();
  }

  async createUser({ name, phone, email, password }: UserDataInterface): Promise<UserModelInterface> {
    try {
      const user = {
        userId: nanoid(),
        name,
        contacts: {
          phone,
          email
        },
        passwordHash: await this.passwordManager.createPasswordHash({ password })
      };
      return await this.repository.create({ user });
    } catch (error) {
      if (
        typeof error === 'object' &&
        error !== null &&
        'code' in error &&
        'keyPattern' in error &&
        error.code === 11000 &&
        (error.keyPattern as Record<string, boolean>)['contacts.email']
      ) {
        throw new ConflictError({
          message: `Email ${email} is already registered.`,
          code: 'EMAIL_ALREADY_REGISTERED'
        });
      }

      this.logger.error({
        actor: email,
        role: 'user',
        className: 'UserService',
        method: 'createUser',
        logMessage: 'Unexpected Error when trying to create user',
        metadata: { error }
      });

      throw new UnexpectedError({
        message: 'An unexpected error occurred while creating user.',
        code: 'MONGOOSE_CREATE_ERROR'
      });
    }
  }

  async findUserByEmail({ email }: Pick<AuthenticateUserParamsInterface, 'email'>): Promise<UserModelInterface | null> {
    try {
      const response = await this.repository.findByEmail({ email });
      if (!response) return null;
      return response;
    } catch (error) {
      this.logger.error({
        actor: email,
        className: 'UserService',
        method: 'findUserByEmail',
        logMessage: 'Unexpected Error when trying to get user by email',
        metadata: { error }
      });
      throw new UnexpectedError({
        message: 'An error occurred while getting user information.',
        code: 'GET_USER_ERROR'
      });
    }
  }

  async findUserById({ userId }: Pick<UserInterface, 'userId'>): Promise<Pick<UserInterface, 'name' | 'contacts'> | null> {
    try {
      const response = await this.repository.findById({ userId });
      if (!response) return null;
      return {
        name: response.name,
        contacts: response.contacts
      };
    } catch (error) {
      this.logger.error({
        actor: userId,
        className: 'UserService',
        method: 'findUserById',
        logMessage: 'Unexpected Error when trying to get user by id',
        metadata: { error }
      });
      throw new UnexpectedError({
        message: 'An error occurred while getting user information.',
        code: 'GET_USER_ERROR'
      });
    }
  }

  async authenticateUser({ email, password }: AuthenticateUserParamsInterface): Promise<AuthenticateUserResponseInterface> {
    const user = await this.findUserByEmail({ email });
    if (user === null) throw new UnauthorizedError({ message: 'Invalid email or password', code: 'INVALID_CREDENTIALS' });
    const isValidPassword = await this.passwordManager.verifyPasswordHash({ password, passwordHash: user.passwordHash });
    if (!isValidPassword) throw new UnauthorizedError({ message: 'Invalid email or password', code: 'INVALID_CREDENTIALS' });

    const payload = { userId: user.userId };
    const accessToken = this.tokenManager.generateAccessToken({ payload });
    const refreshToken = this.tokenManager.generateRefreshToken({ payload });
    const refreshTokenHash = this.tokenManager.generateRefreshTokenHash({ refreshToken });
    const refreshTokenArr = user.refreshTokensHash ?? [];
    refreshTokenArr.push(refreshTokenHash);
    await this.repository.findByIdAndUpdate({ userId: user.userId, updateData: { refreshTokensHash: refreshTokenArr } });

    return { accessToken, refreshToken, userId: user.userId };

  }

  async refreshToken({ refreshToken }: { refreshToken: string }): Promise<AuthenticateUserResponseInterface> {
    const { userId } =  this.tokenManager.verifyRefreshToken({ refreshToken }) as VerifyTokenResponseInterface;
    const refreshTokenHash = this.tokenManager.generateRefreshTokenHash({ refreshToken });
    const user = await this.repository.findById({ userId });

    if (!user) throw new UnauthorizedError({ message: 'No user related to refresh token', code: 'INVALID_REFRESH_TOKEN' });

    const validRefreshToken = user.refreshTokensHash?.some(hash => hash === refreshTokenHash);

    if (validRefreshToken === false || validRefreshToken === undefined) throw new UnauthorizedError({ message: 'Invalid refresh token', code: 'INVALID_REFRESH_TOKEN' });

    const newAccessToken = this.tokenManager.generateAccessToken({ payload: { userId } });
    const newRefreshToken = this.tokenManager.generateRefreshToken({ payload: { userId } });
    const newRefreshTokenHash = this.tokenManager.generateRefreshTokenHash({ refreshToken: newRefreshToken });

    const refreshTokenHashArr = user.refreshTokensHash?.filter(hash =>  hash !== refreshTokenHash);
    refreshTokenHashArr?.push(newRefreshTokenHash);

    await this.repository.findByIdAndUpdate({ userId: user.userId, updateData: { refreshTokensHash: refreshTokenHashArr } });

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
        className: 'UserService',
        method: 'logout',
        logMessage: 'No refresh token found. User cannot generate new accessToken.'
      });
      return;
    }
    const refreshTokenHash = this.tokenManager.generateRefreshTokenHash({ refreshToken });
    const user = await this.repository.findById({ userId });
    if (user === null) {
      this.logger.info({
        actor: userId,
        className: 'UserService',
        method: 'logout',
        logMessage: 'No user matches userId'
      });
      return;
    }
    const refreshTokenHashArr = user.refreshTokensHash?.filter(hash =>  hash !== refreshTokenHash);
    await this.repository.findByIdAndUpdate({ userId: user.userId, updateData: { refreshTokensHash: refreshTokenHashArr } });
  }

  async logoutFromAllDevices({ userId }: Pick<UserInterface, 'userId'>): Promise<void> {
    const user = await this.repository.findById({ userId });
    if (user === null) {
      this.logger.info({
        actor: userId,
        className: 'UserService',
        method: 'logout',
        logMessage: 'No user matches userId'
      });
      return;
    }

    const refreshTokenHashArr: Pick<UserInterface, 'refreshTokensHash'>['refreshTokensHash'] = [];
    await this.repository.findByIdAndUpdate({ userId: user.userId, updateData: { refreshTokensHash: refreshTokenHashArr } });
  }
}

export default UserService;