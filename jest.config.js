/** @type {import('ts-jest').JestConfigWithTsJest} */
module.exports = {
  preset: 'ts-jest',
  testEnvironment: 'node',
  roots: ['<rootDir>/tests'],
  testMatch: ['**/*.test.ts'],
  collectCoverageFrom: [
    'src/**/*.ts',
    '!src/**/*.d.ts',
  ],
  coverageThreshold: {
    global: {
      branches: 80,
      functions: 80,
      lines: 80,
      statements: 80
    }
  },
  moduleFileExtensions: ['ts', 'js', 'json'],
  transform: {
    '^.+\\.ts$': 'ts-jest'
  },
  // Transform ES modules in node_modules
  transformIgnorePatterns: [
    '/node_modules/(?!(@xenova/transformers)/)'
  ],
  moduleNameMapper: {
    '^@xenova/transformers$': '<rootDir>/node_modules/@xenova/transformers/dist/transformers.js'
  },
  // Increase timeout for model loading tests
  testTimeout: 60000
};
