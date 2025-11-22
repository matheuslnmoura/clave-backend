CREATE EXTENSION IF NOT EXISTS "pgcrypto";

CREATE TYPE user_status AS ENUM ('active', 'disabled', 'deleted');

CREATE TABLE IF NOT EXISTS users (
  id SERIAL PRIMARY KEY,
  user_id TEXT NOT NULL DEFAULT gen_random_uuid()::text,
  email TEXT NOT NULL UNIQUE,
  phone TEXT NOT NULL UNIQUE,
  password_hash TEXT NOT NULL,
  birthdate DATE NOT NULL,
  name TEXT NOT NULL,
  status user_status NOT NULL DEFAULT 'active',
  profile_picture_url TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  deleted_at TIMESTAMPTZ,
  CONSTRAINT ck_users_minimum_age CHECK (birthdate <= (CURRENT_DATE - INTERVAL '18 years')),
  CONSTRAINT users_user_id_unique UNIQUE (user_id)
);

CREATE UNIQUE INDEX ux_users_email
  ON users (email);

CREATE UNIQUE INDEX ux_users_phone
  ON users (phone);

CREATE UNIQUE INDEX ux_users_user_id
  ON users (user_id);


CREATE TABLE IF NOT EXISTS user_refresh_tokens (
  id SERIAL PRIMARY KEY ,
  user_id TEXT NOT NULL REFERENCES users(user_id) ON DELETE CASCADE,
  token_hash TEXT NOT NULL,
  issued_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  expires_at TIMESTAMPTZ,
  last_used_at TIMESTAMPTZ,
  device_id TEXT NOT NULL,
  user_agent TEXT NOT NULL,
  revoked_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE UNIQUE INDEX ux_user_refresh_tokens_token_hash
  ON user_refresh_tokens (token_hash);

CREATE INDEX ix_user_refresh_tokens_user_id
  ON user_refresh_tokens (user_id);
