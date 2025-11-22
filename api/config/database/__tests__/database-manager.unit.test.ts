import DatabaseManager from '../database-manager';
import testingConfig from '../../environment-config/testing';
import { Pool } from 'pg';

const mongooseConnectMock = jest.fn();
let mongooseConnection: unknown;

jest.mock('mongoose', () => ({
  __esModule: true,
  default: {
    connect: (...args: unknown[]): Promise<unknown> => mongooseConnectMock(...args) as Promise<unknown>,
    get connection(): unknown {
      return mongooseConnection;
    },
    set connection(value: unknown) {
      mongooseConnection = value;
    }
  }
}));

const createClientMock = jest.fn();

jest.mock('redis', () => ({
  __esModule: true,
  createClient: (...args: unknown[]): unknown => createClientMock(...args)
}));

jest.mock('pg', () => {
  const mPool = {
    connect: jest.fn().mockResolvedValue({
      query: jest.fn(),
      release: jest.fn()
    }),
    query: jest.fn(),
    end: jest.fn(),
    on: jest.fn()
    // release: jest.fn()
  };
  return { Pool: jest.fn(() => mPool) };
});

const setPostgresPoolMock = jest.fn();

jest.mock('../postgres-client', () => ({
  setPostgresPool: (...args: unknown[]): void => {
    setPostgresPoolMock(...args);
  }
}));

interface LoggerInstance {
  info: jest.Mock;
  warn: jest.Mock;
  error: jest.Mock;
  success: jest.Mock;
  fatal: jest.Mock;
  setRequestId: jest.Mock;
  clearRequestId: jest.Mock;
}

const loggerInstances: LoggerInstance[] = [];

jest.mock('../../logger/logger', () => ({
  Logger: jest.fn((): LoggerInstance => {
    const instance: LoggerInstance = {
      info: jest.fn(),
      warn: jest.fn(),
      error: jest.fn(),
      success: jest.fn(),
      fatal: jest.fn(),
      setRequestId: jest.fn(),
      clearRequestId: jest.fn()
    };

    loggerInstances.push(instance);
    return instance;
  })
}));

interface DatabaseManagerOverrides {
  mongoConfig?: Partial<typeof testingConfig.db.mongodb>;
  redisConfig?: Partial<typeof testingConfig.db.redis>;
  postgresConfig?: Partial<typeof testingConfig.db.postgres>;
}

interface ManagerParams {
  mongoConfig: typeof testingConfig.db.mongodb;
  redisConfig: typeof testingConfig.db.redis;
  postgresConfig: typeof testingConfig.db.postgres;
}

const buildParams = (overrides: DatabaseManagerOverrides = {}): ManagerParams => ({
  mongoConfig: { ...testingConfig.db.mongodb, ...(overrides.mongoConfig ?? {}) },
  redisConfig: { ...testingConfig.db.redis, ...(overrides.redisConfig ?? {}) },
  postgresConfig: { ...testingConfig.db.postgres, ...(overrides.postgresConfig ?? {}) }
});

const createManager = (overrides: DatabaseManagerOverrides = {}): {
  manager: DatabaseManager;
  params: ManagerParams;
  logger: LoggerInstance;
} => {
  const params = buildParams(overrides);
  const manager = new DatabaseManager();
  const logger = loggerInstances.at(-1);

  if (logger == null) {
    throw new Error('Logger mock instance was not created.');
  }

  return { manager, params, logger };
};

describe('DatabaseManager', () => {

  let pool: Pool;
  beforeEach(() => {
    jest.clearAllMocks();
    loggerInstances.length = 0;
    mongooseConnectMock.mockReset();
    mongooseConnection = null;
    createClientMock.mockReset();
    pool = new Pool();
    setPostgresPoolMock.mockReset();
  });

  it('connects to MongoDB and stores the connection', async () => {
    const connection = { readyState: 1 };
    mongooseConnection = connection;
    mongooseConnectMock.mockResolvedValue(undefined);

    const { manager, params, logger } = createManager();

    await manager.connectMongoDB();

    expect(mongooseConnectMock).toHaveBeenCalledWith(params.mongoConfig.url, params.mongoConfig.options);
    expect(logger.success).toHaveBeenCalledWith(expect.objectContaining({
      className: 'DatabaseManager',
      method: 'connectMongoDb',
      logMessage: 'MongoDB connected successfully.'
    }));
    expect(manager.getMongoConnection()).toBe(connection);
  });

  it('logs an error and exits when MongoDB connection fails', async () => {
    const error = new Error('mongo failure');
    mongooseConnectMock.mockRejectedValue(error);
    const { manager, logger } = createManager();
    const exitSpy = jest.spyOn(process, 'exit').mockImplementation((() => undefined) as never);

    await manager.connectMongoDB();

    expect(logger.error).toHaveBeenCalledWith(expect.objectContaining({
      className: 'DatabaseManager',
      method: 'connectMongoDb',
      logMessage: 'Failed to connect to MongoDB',
      metadata: { error }
    }));
    expect(exitSpy).toHaveBeenCalledWith(1);
    expect(manager.getMongoConnection()).toBeNull();
    exitSpy.mockRestore();
  });

  it('connects to Redis and keeps the client instance', async () => {
    const connectMock = jest.fn().mockResolvedValue(undefined);
    const redisClient = { connect: connectMock };
    createClientMock.mockReturnValue(redisClient);

    const { manager, params, logger } = createManager();

    await manager.connectRedis();

    expect(createClientMock).toHaveBeenCalledWith({
      socket: {
        host: params.redisConfig.host,
        port: params.redisConfig.port
      }
    });
    expect(connectMock).toHaveBeenCalledTimes(1);
    expect(logger.success).toHaveBeenCalledWith(expect.objectContaining({
      className: 'DatabaseManager',
      method: 'connectRedis',
      logMessage: 'Redis connected successfully.'
    }));
    expect(manager.getRedisClient()).toBe(redisClient);
  });

  it('logs an error when Redis connection fails', async () => {
    const error = new Error('redis failure');
    const connectMock = jest.fn().mockRejectedValue(error);
    const redisClient = { connect: connectMock };
    createClientMock.mockReturnValue(redisClient);

    const exitSpy = jest.spyOn(process, 'exit').mockImplementation((() => undefined) as never);

    const { manager, logger } = createManager();

    await manager.connectRedis();

    expect(logger.error).toHaveBeenCalledWith(expect.objectContaining({
      className: 'DatabaseManager',
      method: 'connectRedis',
      logMessage: 'Failed to connect to Redis',
      metadata: { error }
    }));
    expect(exitSpy).toHaveBeenCalledWith(1);
    exitSpy.mockRestore();
  });

  it('skips PostgreSQL connection when host is missing', async () => {
    const { manager, logger } = createManager({
      postgresConfig: { host: '' }
    });

    await manager.connectPostgres();

    expect(logger.info).toHaveBeenCalledWith(expect.objectContaining({
      className: 'DatabaseManager',
      method: 'connectPostgres',
      logMessage: 'PostgreSQL credentials not provided, skipping connection.'
    }));
    expect(pool.connect).not.toHaveBeenCalled();
  });

  it('connects to PostgreSQL and stores the pool', async () => {
    const { manager, params, logger } = createManager();

    await manager.connectPostgres();

    expect(Pool).toHaveBeenCalledWith(expect.objectContaining({
      host: params.postgresConfig.host,
      port: params.postgresConfig.port,
      database: params.postgresConfig.database,
      user: params.postgresConfig.user,
      password: params.postgresConfig.password
    }));

    expect(pool.connect).toHaveBeenCalledTimes(1);
    const client = await pool.connect();
    expect(client.query).toHaveBeenCalledWith('SELECT 1');
    expect(client.release).toHaveBeenCalledTimes(1);
    expect(logger.success).toHaveBeenCalledWith(expect.objectContaining({
      className: 'DatabaseManager',
      method: 'connectPostgres',
      logMessage: 'PostgreSQL connected successfully.'
    }));
    expect(manager.getPostgresPool()).toBe(pool);
  });

  it('logs an error and exits when PostgreSQL connection fails', async () => {
    const error = new Error('postgres failure');
    const { manager, logger } = createManager();
    jest.spyOn(pool, 'connect').mockRejectedValue(error as unknown as never);

    const exitSpy = jest.spyOn(process, 'exit').mockImplementation((() => undefined) as never);

    await manager.connectPostgres();

    expect(logger.error).toHaveBeenCalledWith(expect.objectContaining({
      className: 'DatabaseManager',
      method: 'connectPostgres',
      logMessage: 'Failed to connect to PostgreSQL',
      metadata: { error }
    }));
    expect(setPostgresPoolMock).not.toHaveBeenCalled();
    expect(exitSpy).toHaveBeenCalledWith(1);
    exitSpy.mockRestore();
  });

  it('delegates to connectPostgres when connecting all databases', async () => {
    const { manager } = createManager();
    const connectPostgresSpy = jest.spyOn(manager, 'connectPostgres').mockResolvedValue(undefined);

    await manager.connectAll();

    expect(connectPostgresSpy).toHaveBeenCalledTimes(1);
    connectPostgresSpy.mockRestore();
  });
});

