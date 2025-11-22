import type { Application } from 'express';
import request, { type Response as SupertestResponse } from 'supertest';
// import type DatabaseManager from '../../../../config/database/database-manager';
// import AuthService from '../../../auth/service/auth-service';
import { TokenManager } from '../../../../utils/token-manager/token-manager';
import { getPostgresPool } from '../../../../config/database/postgres-client';
import Server from '../../../../server';
import type { Logger } from '../../../../config/logger/logger';
import type DatabaseManager from '../../../../config/database/database-manager';
import type { Pool } from 'pg';

const nanoidMock = new Date().getTime().toString();
jest.mock('nanoid', () => ({
  nanoid: (): string => nanoidMock
}) as unknown as jest.Mock);

beforeEach(() => {
  jest.clearAllMocks();
});

const ensureSecrets = (): void => {
  process.env.JWT_ACCESS_SECRET = process.env.JWT_ACCESS_SECRET ?? 'integration-access-secret';
  process.env.JWT_REFRESH_SECRET = process.env.JWT_REFRESH_SECRET ?? 'integration-refresh-secret';
  process.env.REFRESH_TOKEN_HASH_SECRET = process.env.REFRESH_TOKEN_HASH_SECRET ?? 'integration-hash-secret';
};

describe('Users routes integration', () => {
  process.env.APPLICATION_ENVIRONMENT = 'testing';
  ensureSecrets();
  let server: Server;
  let app: Application;
  let logger: Logger;
  let pool: Pool | null;
  let databaseManager: DatabaseManager;

  beforeAll(async () => {
    server = new Server();
    await server.connect();
    app = server.getApp();
    logger = server.getLogger();
    databaseManager = server.getDatabaseManager();
    pool = databaseManager.getPostgresPool();
  });

  beforeEach(async () => {
    await pool?.query('DELETE FROM users');
    await pool?.query('DELETE FROM user_refresh_tokens');
  });

  // afterEach(async () => {
  //   const pool = getPostgresPool();
  //   await pool.query('TRUNCATE TABLE user_refresh_tokens RESTART IDENTITY CASCADE;');
  //   await pool.query('TRUNCATE TABLE users RESTART IDENTITY CASCADE;');
  // });

  afterAll(async () => {
    const pool = getPostgresPool();
    await pool.end();
  });

  it('returns precondition failed when authorization header is missing', async () => {
    const loggerSpy = jest.spyOn(logger, 'info');
    await request(app)
      .get('/api/users/user-info')
      .expect(412)
      .expect((res: SupertestResponse) => {
        expect(res.body).toEqual({
          message: 'Authorization header missing',
          code: 'NO_AUTH_HEADER'
        });
      });

    expect(loggerSpy).toHaveBeenCalledWith(expect.objectContaining({
      actor: 'unknown',
      className: 'Middleware',
      method: 'requestLoggerMiddleware',
      logMessage: 'Incoming request: GET /api/users/user-info'
    }));
  });

  it.only('returns user information when authorization succeeds', async () => {
    await pool?.query('INSERT INTO users (user_id, name, email, phone, password_hash, birthdate) VALUES ($1, $2, $3, $4, $5, $6)', [
      'user-123',
      'John Doe',
      'john.doe@example.com',
      '5521999999999',
      'hashed-password',
      new Date('1990-01-01')
    ]);

    const tokenManager = new TokenManager();
    const accessToken = tokenManager.generateAccessToken({ payload: { userId: 'user-123' } });

    await request(app)
      .get('/api/users/user-info')
      .set('Authorization', `Bearer ${accessToken}`)
      .expect(200)
      .expect((res: SupertestResponse) => {
        expect(res.body).toEqual({
          name: 'John Doe',
          contacts: {
            email: 'john.doe@example.com',
            phone: '5521999999999'
          }
        });
      });
  });

  it('returns not found when user does not exist', async () => {
    const tokenManager = new TokenManager();
    const accessToken = tokenManager.generateAccessToken({ payload: { userId: 'non-existent-user' } });

    await request(app)
      .get('/api/users/user-info')
      .set('Authorization', `Bearer ${accessToken}`)
      .expect(404)
      .expect((res: SupertestResponse) => {
        expect(res.body).toEqual({
          message: 'User information not found',
          code: 'USER_INFO_NOT_FOUND'
        });
      });
  });

  it('returns precondition failed when token type is invalid', async () => {
    await request(app)
      .get('/api/users/user-info')
      .set('Authorization', 'Basic some-token')
      .expect(412)
      .expect((res: SupertestResponse) => {
        expect(res.body).toEqual({
          message: 'Invalid token type',
          code: 'INVALID_AUTH_HEADER_TYPE'
        });
      });
  });
});

