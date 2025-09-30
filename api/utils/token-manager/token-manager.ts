import type { JwtPayload } from 'jsonwebtoken';
import crypto from 'crypto';
import jwt from 'jsonwebtoken';
import BaseClass from '../../base/base-class/base-class';
import { UnexpectedError } from '../../exceptions/exceptions';
import { type UserInterface } from '../../models/user-model';

export interface GenerateTokenInterface {
  payload: VerifyTokenResponseInterface
}

export interface VerifyTokenResponseInterface {
  userId: Pick<UserInterface, 'userId'>['userId']
}

export interface TokensInterface {
  accessToken: string;
  refreshToken: string
}

export class TokenManager extends BaseClass {
  private readonly accessSecret = process.env.JWT_ACCESS_SECRET;
  private readonly refreshSecret = process.env.JWT_REFRESH_SECRET;
  private readonly accessExpiry = process.env.JWT_ACCESS_EXPIRY ?? '60s';
  private readonly refreshExpiry = process.env.JWT_REFRESH_EXPIRY ?? '120s';

  private sanitizeAccessSecret(): string {
    if (this.accessSecret === undefined) throw new UnexpectedError({ message: 'Access secret is not set', code: 'NO_ACCESS_SECRET' });
    return this.accessSecret;
  }

  private sanitizeRefreshSecret(): string {
    if (this.refreshSecret === undefined) throw new UnexpectedError({ message: 'Refresh secret is not set', code: 'NO_REFRESH_SECRET' });
    return this.refreshSecret;
  }

  public generateAccessToken({ payload }: GenerateTokenInterface): Pick<TokensInterface, 'accessToken'>['accessToken'] {
    const sanitizedAccessSecret = this.sanitizeAccessSecret();
    return jwt.sign(payload, sanitizedAccessSecret, { expiresIn: this.accessExpiry });
  }

  public generateRefreshToken({ payload }: GenerateTokenInterface): Pick<TokensInterface, 'refreshToken'>['refreshToken'] {
    const sanitizedRefreshSecret = this.sanitizeRefreshSecret();
    return jwt.sign(payload, sanitizedRefreshSecret, { expiresIn: this.refreshExpiry });
  }

  public generateRefreshTokenHash({ refreshToken }: Pick<TokensInterface, 'refreshToken'>): string {
    const sanitizedRefreshSecret = this.sanitizeRefreshSecret();
    return crypto
      .createHmac('sha256', sanitizedRefreshSecret)
      .update(refreshToken)
      .digest('hex');
  }

  public verifyAccessToken({ accessToken }: Pick<TokensInterface, 'accessToken'>): JwtPayload | null {
    try {
      const sanitizedAccessSecret = this.sanitizeAccessSecret();
      return jwt.verify(accessToken, sanitizedAccessSecret) as JwtPayload;

    } catch (error) {
      if (
        typeof error === 'object' &&
        error !== null &&
        'name' in error &&
        error.name === 'TokenExpiredError'
      ) {
        return null;
      }
      throw error;
    }
  }

  public verifyRefreshToken({ refreshToken }: Pick<TokensInterface, 'refreshToken'>): JwtPayload | null {
    try {
      const sanitizedRefreshSecret = this.sanitizeRefreshSecret();
      return jwt.verify(refreshToken, sanitizedRefreshSecret) as JwtPayload;
    } catch (error) {
      if (
        typeof error === 'object' &&
        error !== null &&
        'name' in error &&
        error.name === 'TokenExpiredError'
      ) {
        return null;
      }
      throw error;
    }
  }
}
