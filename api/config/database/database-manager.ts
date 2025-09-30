import mongoose from 'mongoose';
import { createClient, type RedisClientType } from 'redis';
import BaseClass from '../../base/base-class/base-class';
import type { ConfigType } from '../environment-config/config.types';

type MongoDBConfig = Pick<ConfigType['db'], 'mongodb'>['mongodb'];
type RedisConfig = Pick<ConfigType['db'], 'redis'>['redis'];

interface DatabaseManagerParams {
  mongoConfig: MongoDBConfig;
  redisConfig: RedisConfig;
}

class DatabaseManager extends BaseClass {
  private mongoConnection: mongoose.Connection | null = null;
  private redisClient: RedisClientType | null = null;
  private readonly mongoConfig: MongoDBConfig;
  private readonly redisConfig: RedisConfig;

  constructor({ mongoConfig, redisConfig }: DatabaseManagerParams) {
    super();
    this.mongoConfig = mongoConfig;
    this.redisConfig = redisConfig;
  }

  public async connectMongoDB(): Promise<void> {
    try {
      const { url, options } = this.mongoConfig;

      await mongoose.connect(url, options);
      this.mongoConnection = mongoose.connection;

      this.logger.success({
        actor: 'system',
        role: 'database',
        className: 'DatabaseManager',
        method: 'connectMongoDb',
        logMessage: 'MongoDB connected successfully.'
      });
    } catch (error: unknown) {
      this.logger.error({
        actor: 'system',
        role: 'database',
        className: 'DatabaseManager',
        method: 'connectMongoDb',
        logMessage: 'Failed to connect to MongoDB',
        metadata: { error }
      });
      process.exit(1);    }
  }

  public async connectRedis(): Promise<void> {
    try {
      this.redisClient = createClient({
        socket: {
          host: this.redisConfig.host,
          port: this.redisConfig.port
        }
      });
      await this.redisClient.connect();

      this.logger.success({
        actor: 'system',
        role: 'database',
        className: 'DatabaseManager',
        method: 'connectRedis',
        logMessage: 'Redis connected successfully.'
      });
    } catch (error: unknown) {
      this.logger.error({
        actor: 'system',
        role: 'database',
        className: 'DatabaseManager',
        method: 'connectRedis',
        logMessage: 'Failed to connect to Redis',
        metadata: { error }
      });
    }
  }

  public async connectAll(): Promise<void> {
    await Promise.all([ this.connectMongoDB(), this.connectRedis() ]);
  }

  public getRedisClient(): RedisClientType | null {
    return this.redisClient;
  }

  public getMongoConnection(): mongoose.Connection | null {
    return this.mongoConnection;
  }
}

export default DatabaseManager;
