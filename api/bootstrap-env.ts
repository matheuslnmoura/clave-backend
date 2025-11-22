import dotenv from 'dotenv';

const projectRoot = process.cwd();

dotenv.config({ path: `${projectRoot}/.env` });

const environment = process.env.APPLICATION_ENVIRONMENT ?? 'default';

dotenv.config({
  path: `${projectRoot}/.env.${environment}`,
  override: true
});

export {}; // side-effect only module

