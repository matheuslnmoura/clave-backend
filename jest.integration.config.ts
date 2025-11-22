import type { Config } from 'jest';
import { createDefaultEsmPreset } from 'ts-jest';

const esmPreset = createDefaultEsmPreset({
  tsconfig: 'tsconfig.json',
  transform: {
    '^.+\\.ts$': ['ts-jest', { useESM: true }]
  }
});

const config: Config = {
  ...esmPreset,
  transformIgnorePatterns: [
    'node_modules/(?!nanoid/)'
  ],
  testMatch: [
    '**/__tests__/integration/**/*.test.ts'
  ],
  clearMocks: true,
  coverageDirectory: 'coverage-integration',
  collectCoverageFrom: [
    'api/**/*.ts',
    '!**/__tests__/**',
    '!**/*.d.ts'
  ]
};

export default config;

