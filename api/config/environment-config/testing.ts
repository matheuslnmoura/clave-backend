
import type { ConfigType } from './config.types';

const config: ConfigType =  {
  app: {
    name: 'clave-backend',
    baseRoute: '/api',
    port: 8090
  },
  application: {
    passwordManager: {
      saltRounds: 1
    },
    publicRoutes: [
      '/api/auth/signup',
      '/api/auth/login',
      '/api/auth/refresh'
    ]
  },
  db: {
    mongodb: {
      url: 'mongodb://localhost:27017/clave-testing',
      options: {
        minPoolSize: 10,
        connectTimeoutMS: 30000
      }
    },
    redis: {
      host: 'localhost',
      port: 6379,
      ttl: 86400, // 24 hours
      maxRetriesPerRequest: 1
    },
    postgres: {
      host: 'localhost',
      port: 5432,
      database: 'clave-testing',
      user: process.env.POSTGRES_USER ?? '',
      password: process.env.POSTGRES_PASS ?? '',
      max: 10,
      idleTimeoutMillis: 30000
    }
  },
  log: {
    info: {
      console: true,
      audit: false
    },
    warn: {
      console: true,
      audit: false
    },
    error: {
      console: true,
      audit: true
    },
    success: {
      console: true,
      audit: true
    },
    fatal: {
      console: true,
      audit: true
    }
  }
};

export default config;