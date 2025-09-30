export interface ConfigType {
  app: {
    name: string;
    baseRoute: string;
    port: number;
  };
  application: {
    passwordManager: {
      saltRounds: number
    },
    publicRoutes: string[]
  }
  db: {
    mongodb: {
      url: string;
      options: {
        minPoolSize: number;
        connectTimeoutMS: number;
        replicaSet?: string;
      };
    };
    redis: {
      host: string;
      port: number;
      ttl: number; // in seconds
      maxRetriesPerRequest: number;
    };
  };
  log: {
    info: {
      console: boolean,
      audit: boolean
    }
    warn: {
      console: boolean,
      audit: boolean
    }
    error: {
      console: boolean,
      audit: boolean
    }
    success: {
      console: boolean,
      audit: boolean
    }
    fatal: {
      console: boolean,
      audit: boolean
    }
  };
}