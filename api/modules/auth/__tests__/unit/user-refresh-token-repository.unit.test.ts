import type { Pool, PoolClient } from 'pg';
import UserRefreshTokenRepository, { type RefreshTokenSchema } from '../../repository/user-refresh-token-repository';
import {
  RefreshTokenExpiredError,
  RefreshTokenNotFoundError,
  RefreshTokenOwnershipError,
  RefreshTokenRevokedError
} from '../../../../exceptions/exceptions';
import { getPostgresPool } from '../../../../config/database/postgres-client';

jest.mock('../../../../config/database/postgres-client', () => ({
  getPostgresPool: jest.fn()
}));

jest.mock('../../../../config/logger/logger', () => ({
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

const getPostgresPoolMock = getPostgresPool as jest.MockedFunction<typeof getPostgresPool>;

interface QueryResult<T> {
  rows: T[];
}

const buildTokenRow = (overrides: Partial<RefreshTokenSchema> = {}): RefreshTokenSchema => ({
  id: 'token-1',
  user_id: 'user-123',
  token_hash: 'hash-123',
  issued_at: new Date('2024-01-01T00:00:00.000Z'),
  expires_at: new Date(Date.now() + 3600),
  last_used_at: new Date('2024-01-02T00:00:00.000Z'),
  device_id: 'device-123',
  user_agent: 'Mozilla',
  revoked_at: null,
  created_at: new Date('2024-01-01T00:00:00.000Z'),
  updated_at: new Date('2024-01-01T00:00:00.000Z'),
  ...overrides
});

const createClient = (): PoolClient & { query: jest.Mock; release: jest.Mock } => ({
  query: jest.fn(),
  release: jest.fn()
} as unknown as PoolClient & { query: jest.Mock; release: jest.Mock });

describe('UserRefreshTokenRepository', () => {
  let repository: UserRefreshTokenRepository;

  beforeAll(() => {
    process.env.APPLICATION_ENVIRONMENT = 'testing';
  });

  beforeEach(() => {
    jest.clearAllMocks();
    repository = new UserRefreshTokenRepository();
  });

  describe('create', () => {
    it('uses provided client when creating a refresh token', async () => {
      const client = { query: jest.fn().mockResolvedValue({ rows: [ buildTokenRow() ] }) } as unknown as PoolClient & { query: jest.Mock };

      const result = await repository.create({
        userId: 'user-123',
        tokenHash: 'hash',
        expiresAt: new Date(),
        deviceId: 'device',
        userAgent: 'agent',
        client
      });

      expect(client.query).toHaveBeenCalledWith(expect.stringContaining('INSERT INTO user_refresh_tokens'), expect.any(Array));
      expect(result).toEqual(expect.objectContaining({ id: 'token-1' }));
      expect(getPostgresPoolMock).not.toHaveBeenCalled();
    });

    it('falls back to global pool when client is not provided', async () => {
      const queryMock = jest.fn().mockResolvedValue({ rows: [ buildTokenRow() ] });
      getPostgresPoolMock.mockReturnValue({ query: queryMock } as unknown as Pool);

      const result = await repository.create({
        userId: 'user-123',
        tokenHash: 'hash',
        expiresAt: new Date(),
        deviceId: 'device',
        userAgent: 'agent'
      });

      expect(queryMock).toHaveBeenCalledTimes(1);
      expect(result).toEqual(expect.objectContaining({ token_hash: 'hash-123' }));
    });
  });

  describe('findValidByHashForUpdate', () => {
    it('throws when called without a transaction client', async () => {
      await expect(repository.findValidByHashForUpdate({ tokenHash: 'hash' })).rejects.toThrow('requires an active transaction client');
    });

    it('returns a token when found', async () => {
      const row = buildTokenRow();
      const client = { query: jest.fn().mockResolvedValue({ rows: [ row ] }) } as unknown as PoolClient & { query: jest.Mock };

      const result = await repository.findValidByHashForUpdate({ tokenHash: 'hash', client });

      expect(client.query).toHaveBeenCalledWith(expect.stringContaining('FOR UPDATE'), [ 'hash' ]);
      expect(result).toEqual(row);
    });

    it('returns null when no token matches', async () => {
      const client = { query: jest.fn().mockResolvedValue({ rows: [] }) } as unknown as PoolClient & { query: jest.Mock };

      const result = await repository.findValidByHashForUpdate({ tokenHash: 'hash', client });

      expect(result).toBeNull();
    });
  });

  describe('revoke operations', () => {
    it('revokeById executes update', async () => {
      const client = { query: jest.fn().mockResolvedValue(undefined) } as unknown as PoolClient & { query: jest.Mock };

      await repository.revokeById({ tokenId: 'token', client });

      expect(client.query).toHaveBeenCalledWith(expect.stringContaining('SET revoked_at = NOW()'), [ 'token' ]);
    });

    it('touchById updates last_used_at', async () => {
      const client = { query: jest.fn().mockResolvedValue(undefined) } as unknown as PoolClient & { query: jest.Mock };

      await repository.touchById({ tokenId: 'token', client });

      expect(client.query).toHaveBeenCalledWith(expect.stringContaining('SET last_used_at = NOW()'), [ 'token' ]);
    });

    it('revokeAllForUser uses provided client or pool', async () => {
      const client = { query: jest.fn().mockResolvedValue(undefined) } as unknown as PoolClient & { query: jest.Mock };

      await repository.revokeAllForUser({ userId: 'user', client });
      expect(client.query).toHaveBeenCalledWith(expect.stringContaining('WHERE user_id = $1'), [ 'user' ]);

      const poolQuery = jest.fn().mockResolvedValue(undefined);
      getPostgresPoolMock.mockReturnValue({ query: poolQuery } as unknown as Pool);

      await repository.revokeAllForUser({ userId: 'user' });
      expect(poolQuery).toHaveBeenCalledWith(expect.stringContaining('WHERE user_id = $1'), [ 'user' ]);
    });

    it('deleteByHash removes the token', async () => {
      const poolQuery = jest.fn().mockResolvedValue(undefined);
      getPostgresPoolMock.mockReturnValue({ query: poolQuery } as unknown as Pool);

      await repository.deleteByHash({ tokenHash: 'hash' });

      expect(poolQuery).toHaveBeenCalledWith('DELETE FROM user_refresh_tokens WHERE token_hash = $1', [ 'hash' ]);
    });
  });

  describe('rotateToken', () => {
    const params = {
      currentTokenHash: 'current-hash',
      newTokenHash: 'new-hash',
      userId: 'user-123',
      expiresAt: new Date(Date.now() + 3600),
      deviceId: 'device',
      userAgent: 'agent'
    };

    const prepareClient = (): PoolClient & { query: jest.Mock; release: jest.Mock } => {
      const client = createClient();
      client.query.mockResolvedValue({} as QueryResult<unknown>);
      getPostgresPoolMock.mockReturnValue({
        connect: jest.fn().mockResolvedValue(client)
      } as unknown as Pool);
      return client;
    };

    it('rotates token successfully', async () => {
      const client = prepareClient();
      const storedToken = buildTokenRow();

      const findSpy = jest.spyOn(repository, 'findValidByHashForUpdate').mockResolvedValue(storedToken);
      const revokeSpy = jest.spyOn(repository, 'revokeById').mockResolvedValue(undefined);
      const createSpy = jest.spyOn(repository, 'create').mockResolvedValue(undefined as unknown as RefreshTokenSchema);

      await repository.rotateToken(params);

      expect(client.query).toHaveBeenCalledWith('BEGIN');
      expect(findSpy).toHaveBeenCalledWith({ tokenHash: 'current-hash', client });
      expect(revokeSpy).toHaveBeenCalledWith({ tokenId: storedToken.id, client });
      expect(createSpy).toHaveBeenCalledWith(expect.objectContaining({ client, tokenHash: 'new-hash' }));
      expect(client.query).toHaveBeenCalledWith('COMMIT');
      expect(client.release).toHaveBeenCalledTimes(1);
    });

    it('throws when token is not found', async () => {
      const client = prepareClient();
      jest.spyOn(repository, 'findValidByHashForUpdate').mockResolvedValue(null);
      const loggerErrorSpy = jest.spyOn(repository['logger'], 'error');

      await expect(repository.rotateToken(params)).rejects.toBeInstanceOf(RefreshTokenNotFoundError);

      expect(client.query).toHaveBeenCalledWith('ROLLBACK');
      expect(loggerErrorSpy).toHaveBeenCalledWith(expect.objectContaining({
        logMessage: 'Invalid refresh token'
      }));
      expect(client.release).toHaveBeenCalledTimes(1);
    });

    it('throws when token is revoked', async () => {
      const client = prepareClient();
      const loggerInfoSpy = jest.spyOn(repository['logger'], 'info');

      jest.spyOn(repository, 'findValidByHashForUpdate').mockResolvedValue(buildTokenRow({
        revoked_at: new Date()
      }));

      await expect(repository.rotateToken(params)).rejects.toBeInstanceOf(RefreshTokenRevokedError);
      expect(client.query).toHaveBeenCalledWith('ROLLBACK');
      expect(loggerInfoSpy).toHaveBeenCalledWith(expect.objectContaining({
        logMessage: 'Refresh token revoked'
      }));
    });

    it('throws when token belongs to another user', async () => {
      const client = prepareClient();
      const loggerErrorSpy = jest.spyOn(repository['logger'], 'error');

      jest.spyOn(repository, 'findValidByHashForUpdate').mockResolvedValue(buildTokenRow({
        user_id: 'different-user'
      }));

      await expect(repository.rotateToken(params)).rejects.toBeInstanceOf(RefreshTokenOwnershipError);
      expect(client.query).toHaveBeenCalledWith('ROLLBACK');
      expect(loggerErrorSpy).toHaveBeenCalledWith(expect.objectContaining({
        logMessage: 'Refresh token does not belong to user'
      }));
    });

    it('revokes expired token and throws RefreshTokenExpiredError', async () => {
      const client = prepareClient();
      const loggerInfoSpy = jest.spyOn(repository['logger'], 'info');
      const revokeSpy = jest.spyOn(repository, 'revokeById').mockResolvedValue(undefined);

      jest.spyOn(repository, 'findValidByHashForUpdate').mockResolvedValue(buildTokenRow({
        expires_at: new Date(Date.now() - 10)
      }));

      await expect(repository.rotateToken(params)).rejects.toBeInstanceOf(RefreshTokenExpiredError);

      expect(revokeSpy).toHaveBeenCalled();
      expect(client.query).toHaveBeenCalledWith('COMMIT');
      expect(loggerInfoSpy).toHaveBeenCalledWith(expect.objectContaining({
        logMessage: 'Refresh token expired'
      }));
    });
  });
});

