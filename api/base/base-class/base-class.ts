import dotenv from 'dotenv';
import path from 'path';
import type { Request } from 'express';
import { fileURLToPath } from 'url';
import type { ConfigType } from '../../config/environment-config/config.types';
import { Logger } from '../../config/logger/logger';
import {
  defaultConfig,
  developmentConfig,
  productionConfig,
  stagingConfig,
  testingConfig
} from '../../config/environment-config/index';

const configs: Record<string, ConfigType> = {
  default: defaultConfig,
  development: developmentConfig,
  production: productionConfig,
  staging: stagingConfig,
  testing: testingConfig
};

const fileName = fileURLToPath(import.meta.url);
const dirName = path.dirname(fileName);

class BaseClass {
  protected config: ConfigType;
  protected env: string;
  protected logger: Logger;
  protected context: Request['context'];

  constructor() {
    const envPath = path.resolve(dirName, '../../../.env');
    dotenv.config({ path: envPath });

    process.env.APPLICATION_ENVIRONMENT = process.env.APPLICATION_ENVIRONMENT ?? 'default';
    this.env = process.env.APPLICATION_ENVIRONMENT;

    dotenv.config({ path: path.resolve(dirName, `../../../.env.${this.env}`), override: true });

    this.config = this.loadConfig();
    this.logger = new Logger({ env: this.env, config: this.config });
  }

  private loadConfig(): ConfigType {
    if (!(this.env in configs)) {
      throw new Error(`Configuration not found for environment: ${this.env}`);
    }
    return configs[this.env];
  }
}

export default BaseClass;