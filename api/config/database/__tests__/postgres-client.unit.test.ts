import { Pool } from 'pg';
import { getPostgresPool, setPostgresPool } from '../postgres-client';

jest.mock('pg', () => {
  const mPool = {
    connect: jest.fn().mockResolvedValue({
      query: jest.fn(),
      release: jest.fn()
    }),
    query: jest.fn(),
    end: jest.fn(),
    on: jest.fn(),
    release: jest.fn()
  };
  return { Pool: jest.fn(() => mPool) };
});

describe('PostgresClient', () => {
  let pool: Pool;
  beforeEach(() => {
    jest.clearAllMocks();
    pool = new Pool();
  });

  it('should set and get the postgres pool', () => {
    setPostgresPool(pool);
    expect(getPostgresPool()).toBe(pool);
  });

  it('should throw an error if the postgres pool is not set', () => {
    setPostgresPool(null as unknown as Pool);
    expect(() => getPostgresPool()).toThrow('PostgreSQL pool has not been initialized.');
  });

});