import bcrypt from 'bcryptjs';
import testingConfig from '../../../config/environment-config/testing';
import PasswordManager from '../password-manager';

jest.mock('bcryptjs', () => ({
  hash: jest.fn(),
  compare: jest.fn()
}));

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

describe('PasswordManager', () => {
  let manager: PasswordManager;
  beforeAll(() => {
    process.env.APPLICATION_ENVIRONMENT = 'testing';
    manager = new PasswordManager();
  });

  beforeEach(() => {
    jest.clearAllMocks();
  });

  it('initializes with salt rounds from configuration', () => {
    expect(manager['saltRounds']).toBe(testingConfig.application.passwordManager.saltRounds);
  });

  it('creates password hash using bcrypt', async () => {
    (bcrypt.hash as jest.Mock).mockResolvedValue('hashed-password');

    const result = await manager.createPasswordHash({ password: 'password123' });

    expect(bcrypt.hash).toHaveBeenCalledWith('password123', testingConfig.application.passwordManager.saltRounds);
    expect(result).toBe('hashed-password');
  });

  it('verifies password hash using bcrypt.compare', async () => {
    (bcrypt.compare as jest.Mock).mockResolvedValue(true);

    const result = await manager.verifyPasswordHash({ password: 'password123', passwordHash: 'hash' });

    expect(bcrypt.compare).toHaveBeenCalledWith('password123', 'hash');
    expect(result).toBe(true);
  });
});

