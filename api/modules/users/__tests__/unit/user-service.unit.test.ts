import UserService from '../../service/user-service';
import type { UserSchema } from '../../../../models/user-model';
import { UnexpectedError } from '../../../../exceptions/exceptions';

const buildUser = (overrides: Partial<UserSchema> = {}): UserSchema => ({
  id: 1,
  userId: 'user-123',
  name: 'John Doe',
  contacts: {
    email: 'john.doe@example.com',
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

describe('UserService', () => {
  let service: UserService;
  let repositoryMock: {
    findByEmail: jest.Mock;
    findById: jest.Mock;
  };
  let loggerErrorSpy: jest.SpyInstance;

  beforeAll(() => {
    process.env.APPLICATION_ENVIRONMENT = 'testing';
    service = new UserService();
  });

  beforeEach(() => {
    repositoryMock = {
      findByEmail: jest.fn(),
      findById: jest.fn()
    };
    (service as unknown as { repository: typeof repositoryMock }).repository = repositoryMock;
    loggerErrorSpy = jest.spyOn(service['logger'], 'error').mockImplementation(() => undefined);
  });

  it('returns a user when found by email', async () => {
    const user = buildUser();
    repositoryMock.findByEmail.mockResolvedValueOnce(user);

    const result = await service.findUserByEmail({ email: user.contacts.email });

    expect(repositoryMock.findByEmail).toHaveBeenCalledWith({ email: user.contacts.email });
    expect(result).toEqual(user);
    expect(loggerErrorSpy).not.toHaveBeenCalled();
  });

  it('returns null when no user is found by email', async () => {
    repositoryMock.findByEmail.mockResolvedValueOnce(null);

    const result = await service.findUserByEmail({ email: 'missing@example.com' });

    expect(result).toBeNull();
  });

  it('wraps unexpected errors when finding by email', async () => {
    const error = new Error('db failure');
    repositoryMock.findByEmail.mockRejectedValueOnce(error);

    await expect(service.findUserByEmail({ email: 'error@example.com' })).rejects.toThrow(UnexpectedError);
    expect(loggerErrorSpy).toHaveBeenCalledWith(expect.objectContaining({
      actor: 'error@example.com',
      className: 'UserService',
      method: 'findUserByEmail',
      logMessage: 'Unexpected Error when trying to get user by email',
      metadata: { error }
    }));
  });

  it('returns the name and contacts when a user is found by id', async () => {
    const user = buildUser();
    repositoryMock.findById.mockResolvedValueOnce(user);

    const result = await service.findUserById({ userId: user.userId });

    expect(repositoryMock.findById).toHaveBeenCalledWith({ userId: user.userId });
    expect(result).toEqual({
      name: user.name,
      contacts: user.contacts
    });
  });

  it('returns null when no user is found by id', async () => {
    repositoryMock.findById.mockResolvedValueOnce(null);

    const result = await service.findUserById({ userId: 'missing' });

    expect(result).toBeNull();
  });

  it('wraps unexpected errors when finding by id', async () => {
    const error = new Error('db failure');
    repositoryMock.findById.mockRejectedValueOnce(error);

    await expect(service.findUserById({ userId: 'error-id' })).rejects.toThrow(UnexpectedError);
    expect(loggerErrorSpy).toHaveBeenCalledWith(expect.objectContaining({
      actor: 'error-id',
      className: 'UserService',
      method: 'findUserById',
      logMessage: 'Unexpected Error when trying to get user by id',
      metadata: { error }

    }));
  });
});

