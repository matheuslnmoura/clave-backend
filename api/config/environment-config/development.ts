
import type { ConfigType } from './config.types';

const config: ConfigType = {
  app: {
    name: 'clave-backend',
    baseRoute: '/api',
    port: 8091
  },
  application: {
    passwordManager: {
      saltRounds: 10
    },
    publicRoutes: [
      '/api/users/signup',
      '/api/users/login',
      '/api/users/refresh'
    ]
  },
  db: {
    mongodb: {
      url: 'mongodb://localhost:27017/clave-development',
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