import react from '@vitejs/plugin-react';
import * as path from 'path';
import { defineConfig, loadEnv } from 'vite';

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), '');
  const landscapeTarget = env.LANDSCAPE_SERV_URL || env.VITE_LANDSCAPE_SERV_URL || 'http://localhost:8085';
  const codeAnalyzerTarget = env.CODE_ANALYZER_URL || env.VITE_CODE_ANALYZER_URL || 'http://localhost:8078';
  const telemetryTarget = env.TELEMETRY_SERV_URL || env.VITE_TELEMETRY_SERV_URL || 'http://localhost:8081';

  const userTarget = env.USER_SERV_URL || env.VITE_USER_SERV_URL || 'http://localhost:8084';
  const collaborationTarget = env.COLLAB_SERV_URL || env.VITE_COLLAB_SERV_URL || 'http://localhost:2567';
  const otelHttpTarget = env.OTEL_HTTP_ENDPOINT || 'http://localhost:4318';

  return {
    plugins: [
      react({
        babel: {
          plugins: ['babel-plugin-react-compiler'],
        },
      }),
    ],
    resolve: {
      alias: {
        '~bootstrap': path.resolve(import.meta.dirname, 'node_modules/bootstrap'),
        'explorviz-frontend': path.resolve(import.meta.dirname),
      },
    },
    server: {
      port: 4200,
      proxy: {
        // The collaboration service expects its paths without the prefix.
        '/collaboration/': {
          target: collaborationTarget,
          changeOrigin: true,
          ws: true,
          rewrite: (path) => path.replace(/^\/collaboration/, ''),
        },
        '/v1/traces': {
          target: otelHttpTarget,
          changeOrigin: true,
        },
        '/api/analysis': {
          target: codeAnalyzerTarget,
          changeOrigin: true,
        },
        '/api': {
          target: 'http://localhost:9123',
          changeOrigin: true,
        },
        // Traces, metrics and logs; all other landscape paths belong to the landscape service.
        '^/v3/landscapes/[^/]+/(?:communication|entity-metrics|timestamps|trace-data|traces|spans|metrics?|logs|log-levels)(?:/.*|\\?[^/]+|$)':
          {
            target: telemetryTarget,
            changeOrigin: true,
          },
        '^/(?:user|token|snapshot|userapi)(?:/|\\?|$)': {
          target: userTarget,
          changeOrigin: true,
        },
        '/v3/landscapes': {
          target: landscapeTarget,
          changeOrigin: true,
        },
      },
    },
  };
});
