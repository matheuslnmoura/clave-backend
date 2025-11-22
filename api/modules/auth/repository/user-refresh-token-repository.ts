import { getPostgresPool } from '../../../config/database/postgres-client';
import BaseClass from '../../../base/base-class/base-class';
import type { PoolClient } from 'pg';
import { RefreshTokenExpiredError, RefreshTokenNotFoundError, RefreshTokenOwnershipError, RefreshTokenRevokedError } from '../../../exceptions/exceptions';

export interface CreateRefreshTokenParams {
  userId: string;
  tokenHash: string;
  expiresAt: Date;
  deviceId: string;
  userAgent: string;
  client?: PoolClient;
}

export interface FindTokenParams {
  tokenHash: string;
  client?: PoolClient;
}

export interface RevokeTokenParams {
  tokenId: string;
  client: PoolClient;
}

export interface RevokeAllParams {
  userId: string;
  client?: PoolClient;
}

export interface RotateRefreshTokenParams {
  currentTokenHash: string;
  newTokenHash: string;
  userId: string;
  expiresAt: Date;
  deviceId: string;
  userAgent: string;
}

export interface RefreshTokenSchema {
  id: string;
  user_id: string;
  token_hash: string;
  issued_at: Date;
  expires_at: Date;
  last_used_at: Date;
  device_id: string;
  user_agent: string;
  revoked_at: Date | null;
  created_at: Date;
  updated_at: Date;
}

class UserRefreshTokenRepository extends BaseClass {
  async create({
    userId,
    tokenHash,
    expiresAt,
    deviceId,
    userAgent,
    client
  }: CreateRefreshTokenParams): Promise<RefreshTokenSchema> {
    const runner = client ?? getPostgresPool();

    const result = await runner.query<RefreshTokenSchema>(
      `INSERT INTO user_refresh_tokens (
        user_id,
        token_hash,
        expires_at,
        device_id,
        user_agent
      )
      VALUES ($1, $2, $3, $4, $5)
      RETURNING id,
                user_id,
                token_hash,
                issued_at,
                expires_at,
                last_used_at,
                device_id,
                user_agent,
                revoked_at,
                created_at,
                updated_at`,
      [ userId, tokenHash, expiresAt, deviceId, userAgent ]
    );

    return result.rows[0];
  }

  async findValidByHashForUpdate({ tokenHash, client }: FindTokenParams): Promise<RefreshTokenSchema | null> {
    if (client === undefined) {
      throw new Error('findValidByHashForUpdate requires an active transaction client.');
    }

    const result = await client.query<RefreshTokenSchema>(
      `SELECT id,
              user_id,
              token_hash,
              issued_at,
              expires_at,
              last_used_at,
              device_id,
              user_agent,
              revoked_at,
              created_at,
              updated_at
        FROM user_refresh_tokens
        WHERE token_hash = $1
        
        FOR UPDATE`,
      [ tokenHash ]
    );

    return result.rows[0] ?? null;
  }

  async revokeById({ tokenId, client }: RevokeTokenParams): Promise<void> {
    await client.query(
      `UPDATE user_refresh_tokens
          SET revoked_at = NOW(),
              updated_at = NOW()
        WHERE id = $1`,
      [ tokenId ]
    );
  }

  async touchById({ tokenId, client }: RevokeTokenParams): Promise<void> {
    await client.query(
      `UPDATE user_refresh_tokens
          SET last_used_at = NOW(),
              updated_at = NOW()
        WHERE id = $1`,
      [ tokenId ]
    );
  }

  async revokeAllForUser({ userId, client }: RevokeAllParams): Promise<void> {
    const runner = client ?? getPostgresPool();
    await runner.query(
      `UPDATE user_refresh_tokens
          SET revoked_at = NOW(),
              updated_at = NOW()
        WHERE user_id = $1
          AND revoked_at IS NULL`,
      [ userId ]
    );
  }

  async deleteByHash({ tokenHash, client }: FindTokenParams): Promise<void> {
    const runner = client ?? getPostgresPool();
    await runner.query('DELETE FROM user_refresh_tokens WHERE token_hash = $1', [ tokenHash ]);
  }

  async rotateToken({
    currentTokenHash,
    newTokenHash,
    userId,
    expiresAt,
    deviceId,
    userAgent
  }: RotateRefreshTokenParams): Promise<void> {
    const client = await getPostgresPool().connect();
    let committed = false;

    try {
      await client.query('BEGIN');

      const storedToken = await this.findValidByHashForUpdate({ tokenHash: currentTokenHash, client });

      if (storedToken === null) {
        this.logger.error({
          actor: userId,
          className: 'UserRefreshTokenRepository',
          method: 'rotateToken',
          logMessage: 'Invalid refresh token'
        });
        throw new RefreshTokenNotFoundError();
      }

      if (storedToken.revoked_at !== null) {
        this.logger.info({
          actor: userId,
          className: 'UserRefreshTokenRepository',
          method: 'rotateToken',
          logMessage: 'Refresh token revoked'
        });
        throw new RefreshTokenRevokedError();
      }

      if (storedToken.user_id !== userId) {
        this.logger.error({
          actor: userId,
          className: 'UserRefreshTokenRepository',
          method: 'rotateToken',
          logMessage: 'Refresh token does not belong to user'
        });
        throw new RefreshTokenOwnershipError();
      }

      if (storedToken.expires_at.getTime() < Date.now()) {
        await this.revokeById({ tokenId: storedToken.id, client });
        await client.query('COMMIT');
        committed = true;
        this.logger.info({
          actor: userId,
          className: 'UserRefreshTokenRepository',
          method: 'rotateToken',
          logMessage: 'Refresh token expired'
        });
        throw new RefreshTokenExpiredError();
      }

      await this.revokeById({ tokenId: storedToken.id, client });

      await this.create({
        userId,
        tokenHash: newTokenHash,
        expiresAt,
        deviceId,
        userAgent,
        client
      });

      await client.query('COMMIT');
      committed = true;
    } catch (error) {
      if (committed === false) {
        await client.query('ROLLBACK');
      }
      throw error;
    } finally {
      client.release();
    }
  }
}

export default UserRefreshTokenRepository;

