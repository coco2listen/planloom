const contract = '../docs/contracts/openapi.yaml';

export default {
  web: {
    input: { target: contract },
    output: {
      target: './src/api/generated/endpoints.ts',
      schemas: './src/api/generated/model',
      client: 'react-query',
      httpClient: 'fetch',
      mode: 'split',
      mock: { generators: [{ type: 'msw' }] },
      override: {
        mutator: { path: './src/lib/http.ts', name: 'http' },
        query: { version: 5 },
        fetch: { forceSuccessResponse: true },
      },
    },
  },
  validation: {
    input: { target: contract },
    output: {
      target: './src/api/generated/validation.ts',
      client: 'zod',
      mode: 'single',
      override: {
        zod: { version: 4, generateEachHttpStatus: true, generateReusableSchemas: true },
      },
    },
  },
};
