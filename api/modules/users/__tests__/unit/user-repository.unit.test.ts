import type { Pool } from 'pg';
import UserRepository, { type CreatePayload } from '../../repository/user-repository';
import type { UserDatabaseSchema, UserSchema } from '../../../../models/user-model';
import { setPostgresPool } from '../../../../config/database/postgres-client';

const queryMock = jest.fn();

const buildRow = (overrides: Partial<UserDatabaseSchema> = {}): UserDatabaseSchema => ({
  id: 1,
  user_id: 'user-123',
  name: 'John Doe',
  email: 'john.doe@example.com',
  phone: '1234567890',
  password_hash: 'hashed-password',
  birthdate: new Date('1990-01-01T00:00:00.000Z'),
  status: 'active',
  profile_picture_url: 'https://example.com/avatar.png',
  created_at: new Date('2020-01-01T00:00:00.000Z'),
  updated_at: new Date('2020-01-02T00:00:00.000Z'),
  deleted_at: null,
  ...overrides
});

describe('UserRepository', () => {
  let repository: UserRepository;

  beforeAll(() => {
    process.env.APPLICATION_ENVIRONMENT = 'testing';
    setPostgresPool({ query: queryMock } as unknown as Pool);
    repository = new UserRepository();
  });

  beforeEach(() => {
    queryMock.mockReset();
  });

  const expectUserMatchRow = (user: UserSchema, row: UserDatabaseSchema): void => {
    expect(user).toEqual({
      id: row.id,
      userId: row.user_id,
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
    });
  };

  it('maps database rows to the user schema', () => {
    const row = buildRow();

    const user = repository.mapRowToUser(row);

    expectUserMatchRow(user, row);
  });

  it('finds a user by email', async () => {
    const row = buildRow();
    queryMock.mockResolvedValueOnce({ rows: [ row ] });

    const result = await repository.findByEmail({ email: row.email });

    expect(queryMock).toHaveBeenCalledWith(expect.stringContaining('FROM users'), [ row.email ]);
    expectUserMatchRow(result as UserSchema, row);
  });

  it('returns null when a user is not found by email', async () => {
    queryMock.mockResolvedValueOnce({ rows: [] });

    const result = await repository.findByEmail({ email: 'missing@example.com' });

    expect(result).toBeNull();
  });

  it('finds a user by public id', async () => {
    const row = buildRow();
    queryMock.mockResolvedValueOnce({ rows: [ row ] });

    const result = await repository.findById({ userId: row.user_id });

    expect(queryMock).toHaveBeenCalledWith(expect.stringContaining('WHERE user_id = $1'), [ row.user_id ]);
    expectUserMatchRow(result as UserSchema, row);
  });

  it('returns null when a user is not found by id', async () => {
    queryMock.mockResolvedValueOnce({ rows: [] });

    const result = await repository.findById({ userId: 'missing-id' });

    expect(result).toBeNull();
  });

  it('creates a new user', async () => {
    const row = buildRow();
    queryMock.mockResolvedValueOnce({ rows: [ row ] });

    const payload: CreatePayload = {
      userId: row.user_id,
      name: row.name,
      contacts: {
        email: row.email,
        phone: row.phone
      },
      passwordHash: row.password_hash,
      birthdate: row.birthdate
    };

    const result = await repository.create({ user: payload });

    expect(queryMock).toHaveBeenCalledWith(expect.stringContaining('INSERT INTO users'), [
      payload.userId,
      payload.name,
      payload.contacts.email,
      payload.contacts.phone,
      payload.passwordHash,
      payload.birthdate
    ]);
    expectUserMatchRow(result, row);
  });

  it('updates allowed user fields and returns the updated user', async () => {
    const userId = 'user-123';
    const updatedRow = buildRow({
      name: 'Jane Doe',
      email: 'jane.doe@example.com',
      phone: '987654321',
      password_hash: 'updated-hash'
    });
    queryMock.mockResolvedValueOnce({ rows: [ updatedRow ] });

    const result = await repository.findByIdAndUpdate({
      userId,
      updateData: {
        name: updatedRow.name,
        passwordHash: updatedRow.password_hash,
        contacts: {
          email: updatedRow.email,
          phone: updatedRow.phone
        }
      }
    });

    expect(queryMock).toHaveBeenCalledWith(
      expect.stringContaining('UPDATE users'),
      [
        updatedRow.name,
        updatedRow.password_hash,
        updatedRow.email,
        updatedRow.phone,
        userId
      ]
    );
    expectUserMatchRow(result, updatedRow);
  });

  it('throws when no valid update fields are provided', async () => {
    await expect(
      repository.findByIdAndUpdate({
        userId: 'user-123',
        updateData: {}
      })
    ).rejects.toThrow('No valid fields provided for update.');
  });

  it('throws when the user does not exist during update', async () => {
    const userId = 'missing';
    queryMock.mockResolvedValueOnce({ rows: [] });

    await expect(
      repository.findByIdAndUpdate({
        userId,
        updateData: { name: 'No One' }
      })
    ).rejects.toThrow(`User with id ${userId} not found`);
  });
});

