import { UnexpectedError } from '../../../exceptions/exceptions';
import BaseClass from '../../../base/base-class/base-class';
import type { UserSchema } from '../../../models/user-model';
import UserRepository from '../repository/user-repository';

export interface UserPayload  {
  name: UserSchema['name'];
  phone: UserSchema['contacts']['phone'];
  email: UserSchema['contacts']['email'];
  password: string;
  birthdate: UserSchema['birthdate'];
};

interface AuthenticateUserParamsInterface extends Pick<UserPayload, 'email' | 'password'> {};

class UserService extends BaseClass {
  private readonly repository: UserRepository;  constructor() {
    super();
    this.repository = new UserRepository();
  }

  async findUserByEmail({ email }: Pick<AuthenticateUserParamsInterface, 'email'>): Promise<UserSchema | null> {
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

  async findUserById({ userId }: Pick<UserSchema, 'userId'>): Promise<Pick<UserSchema, 'name' | 'contacts'> | null> {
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

}

export default UserService;
