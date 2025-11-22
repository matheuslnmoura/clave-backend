import defaultConfig from '../../../config/environment-config/default';
import testingConfig from '../../../config/environment-config/testing';
import BaseClass from '../base-class';
import { Logger } from '../../../config/logger/logger';
const originalEnvironment = process.env.APPLICATION_ENVIRONMENT;

jest.mock('../../../config/logger/logger', () => ({
  Logger: jest.fn()
}));

beforeEach(() => {
  jest.resetModules();
  jest.clearAllMocks();
  delete process.env.APPLICATION_ENVIRONMENT;
});

afterAll(() => {
  if (originalEnvironment === undefined) {
    delete process.env.APPLICATION_ENVIRONMENT;
  } else {
    process.env.APPLICATION_ENVIRONMENT = originalEnvironment;
  }
});

describe('BaseClass', () => {
  it('falls back to default environment when none is provided', () => {

    const instance = new BaseClass();

    expect(instance['env']).toBe('default');
    expect(instance['config']).toStrictEqual(defaultConfig);
    expect(Logger).toHaveBeenCalledTimes(1);
    expect(Logger).toHaveBeenCalledWith({ env: 'default', config: defaultConfig });
  });

  it('loads the config for a specific environment and initializes the logger', () => {
    process.env.APPLICATION_ENVIRONMENT = 'testing';

    const instance = new BaseClass();

    expect(instance['env']).toBe('testing');
    expect(instance['config']).toStrictEqual(testingConfig);
    expect(Logger).toHaveBeenCalledTimes(1);
    expect(Logger).toHaveBeenCalledWith({ env: 'testing', config: testingConfig });
  });

  it('throws an error when the configuration for the environment is missing', () => {
    process.env.APPLICATION_ENVIRONMENT = 'not_mapped_environment';

    expect(() => new BaseClass()).toThrow('Configuration not found for environment: not_mapped_environment');
    expect(Logger).not.toHaveBeenCalled();
  });
});

