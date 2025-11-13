import BaseClass from '../../../base/base-class/base-class';
import { getPostgresPool } from '../../../config/database/postgres-client';
import type { UserSchema, UserDatabaseSchema } from '../../../models/user-model';

export interface FindByIdAndUpdateParams {
  userId: Pick<UserSchema, 'userId'>['userId'];
  updateData: Partial<UserSchema>;
}

export interface CreatePayload extends Pick<UserSchema, 'userId' | 'name' | 'contacts' | 'passwordHash' | 'birthdate'> {}
class UserRepository extends BaseClass {
  constructor() {
    super();
  }

  mapRowToUser(row: UserDatabaseSchema): UserSchema {
    return {
      id: row.id,
      userId: row.public_id,
      name: row.name,
      contacts: {
        email: row.email,
        phone: row.phone
      },
      passwordHash: row.password_hash,
      birthdate: row.birthdate,
      status: row.status,
      profilePictureUrl: row.profile_picture_url,
      createdAt: row.created_at,
      updatedAt: row.updated_at,
      deletedAt: row.deleted_at
    };
  };

  async findByEmail({ email }: { email: string }): Promise<UserSchema | null> {
    const result = await getPostgresPool().query<UserDatabaseSchema>(
      `SELECT id,
              public_id,
              name,
              email,
              phone,
              password_hash,
              birthdate,
              status,
              profile_picture_url,
              created_at,
              updated_at,
              deleted_at
         FROM users
        WHERE email = $1`,
      [ email ]
    );

    const row = result.rows[0];
    if (row === undefined) return null;

    return this.mapRowToUser(row);
  }

  async findById({ userId }: Pick<UserSchema, 'userId'>): Promise<UserSchema | null> {
    const result = await getPostgresPool().query<UserDatabaseSchema>(
      `SELECT id,
              public_id,
              name,
              email,
              phone,
              password_hash,
              birthdate,
              status,
              profile_picture_url,
              created_at,
              updated_at,
              deleted_at
         FROM users
        WHERE public_id = $1`,
      [ userId ]
    );

    const row = result.rows[0];
    if (row === undefined) return null;

    return this.mapRowToUser(row);
  }

  async create({ user }: { user: CreatePayload }): Promise<UserSchema> {
    const result = await getPostgresPool().query<UserDatabaseSchema>(
      `INSERT INTO users (public_id, name, email, phone, password_hash, birthdate)
       VALUES ($1, $2, $3, $4, $5, $6)
       RETURNING id,
                 public_id,
                 name,
                 email,
                 phone,
                 password_hash,
                 birthdate,
                 status,
                 profile_picture_url,
                 created_at,
                 updated_at,
                 deleted_at`,
      [
        user.userId,
        user.name,
        user.contacts.email,
        user.contacts.phone ?? null,
        user.passwordHash,
        user.birthdate
      ]
    );

    return this.mapRowToUser(result.rows[0]);
  }

  async findByIdAndUpdate({ userId, updateData }: FindByIdAndUpdateParams): Promise<UserSchema> {
    const setClauses: string[] = [];
    const values: unknown[] = [];
    let index = 1;

    if (updateData.name !== undefined) {
      setClauses.push(`name = $${index++}`);
      values.push(updateData.name);
    }

    if (updateData.passwordHash !== undefined) {
      setClauses.push(`password_hash = $${index++}`);
      values.push(updateData.passwordHash);
    }

    if (updateData.contacts?.email !== undefined) {
      setClauses.push(`email = $${index++}`);
      values.push(updateData.contacts.email);
    }

    if (updateData.contacts?.phone !== undefined) {
      setClauses.push(`phone = $${index++}`);
      values.push(updateData.contacts.phone);
    }

    if (setClauses.length === 0) {
      throw new Error('No valid fields provided for update.');
    }

    setClauses.push('updated_at = NOW()');

    values.push(userId);

    const result = await getPostgresPool().query<UserDatabaseSchema>(
      `UPDATE users
          SET ${setClauses.join(', ')}
        WHERE public_id = $${index}
        RETURNING id,
                  public_id,
                  name,
                  email,
                  phone,
                  password_hash,
                  birthdate,
                  status,
                  profile_picture_url,
                  created_at,
                  updated_at,
                  deleted_at`,
      values
    );

    if (result.rows.length === 0) {
      throw new Error(`User with id ${userId} not found`);
    }

    return this.mapRowToUser(result.rows[0]);
  }

}
export default UserRepository;
