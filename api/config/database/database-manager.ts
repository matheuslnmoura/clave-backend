import mongoose from 'mongoose';
import { createClient, type RedisClientType } from 'redis';
import BaseClass from '../../base/base-class/base-class';
import { Pool, type PoolClient } from 'pg';
import type { MongoDBConfig, RedisConfig, PostgresConfig } from '../environment-config/config.types';
import { setPostgresPool } from './postgres-client';

class DatabaseManager extends BaseClass {
  private mongoConnection: mongoose.Connection | null = null;
  private redisClient: RedisClientType | null = null;
  private postgresPool: Pool | null = null;
  private readonly mongoConfig: MongoDBConfig;
  private readonly redisConfig: RedisConfig;
  private readonly postgresConfig: PostgresConfig;

  constructor() {
    super();
    this.mongoConfig = this.config.db.mongodb;
    this.redisConfig = this.config.db.redis;
    this.postgresConfig = this.config.db.postgres;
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
      process.exit(1);
    }
  }

  public async connectPostgres(): Promise<void> {
    if (!this.postgresConfig?.host) {
      this.logger.info({
        actor: 'system',
        role: 'database',
        className: 'DatabaseManager',
        method: 'connectPostgres',
        logMessage: 'PostgreSQL credentials not provided, skipping connection.'
      });
      return;
    }
    try {
      this.postgresPool = new Pool({
        host: this.postgresConfig.host,
        port: this.postgresConfig.port,
        database: this.postgresConfig.database,
        user: this.postgresConfig.user,
        password: this.postgresConfig.password,
        max: this.postgresConfig.max,
        idleTimeoutMillis: this.postgresConfig.idleTimeoutMillis
      });
      // Test connection
      const client: PoolClient = await this.postgresPool.connect();
      await client.query('SELECT 1');
      client.release();

      setPostgresPool(this.postgresPool);

      this.logger.success({
        actor: 'system',
        role: 'database',
        className: 'DatabaseManager',
        method: 'connectPostgres',
        logMessage: `Successfully connected to PostgreSQL | Database: ${this.postgresConfig.database}.`
      });
    } catch (error: unknown) {
      this.logger.error({
        actor: 'system',
        role: 'database',
        className: 'DatabaseManager',
        method: 'connectPostgres',
        logMessage: 'Failed to connect to PostgreSQL',
        metadata: { error }
      });
      process.exit(1);
    }
  }

  public async connectAll(): Promise<void> {
    await Promise.all([
      // this.connectMongoDB(),
      // this.connectRedis(),
      this.connectPostgres()
    ]);
  }

  public getRedisClient(): RedisClientType | null {
    return this.redisClient;
  }

  public getMongoConnection(): mongoose.Connection | null {
    return this.mongoConnection;
  }

  public getPostgresPool(): Pool | null {
    const error = new Error('PostgreSQL pool has not been initialized.');
    if (this.postgresPool === null) {
      this.logger.error({
        actor: 'system',
        role: 'database',
        className: 'DatabaseManager',
        method: 'connectPostgres',
        logMessage: 'PostgreSQL pool has not been initialized.',
        metadata: { error }
      });
      throw error;
    }
    return this.postgresPool;
  }
}

export default DatabaseManager;
