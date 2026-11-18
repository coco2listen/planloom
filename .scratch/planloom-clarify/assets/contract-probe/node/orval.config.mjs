export default {
  web: {
    input: { target: '../openapi.yaml' },
    output: {
      target: './src/generated/web/endpoints.ts',
      schemas: './src/generated/web/model',
      client: 'react-query',
      httpClient: 'fetch',
      mode: 'split',
      override: {
        mutator: { path: './src/lib/http.ts', name: 'http' },
        query: { version: 5 },
        fetch: { forceSuccessResponse: true },
      },
    },
  },
  mcpFetch: {
    input: { target: '../openapi.yaml' },
    output: {
      target: './src/generated/mcp/endpoints.ts',
      schemas: './src/generated/mcp/model',
      client: 'fetch',
      mode: 'split',
      baseUrl: 'http://127.0.0.1:18080',
    },
  },
  mcpZod: {
    input: { target: '../openapi.yaml' },
    output: {
      target: './src/generated/mcp/zod.ts',
      client: 'zod',
      mode: 'single',
      override: {
        zod: { version: 4, generateEachHttpStatus: true, generateReusableSchemas: true },
      },
    },
  },
};
