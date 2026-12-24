import type { NextConfig } from 'next';
import { PHASE_DEVELOPMENT_SERVER } from 'next/constants';

interface WebpackPathData {
  chunk?: {
    name?: string | number | null;
  };
}

const createNextConfig = (phase: string): NextConfig => ({
  distDir: phase === PHASE_DEVELOPMENT_SERVER ? '.next-dev' : '.next',
  poweredByHeader: false,
  headers: async () => [
    {
      source: '/:path*',
      headers: [
        { key: 'X-Content-Type-Options', value: 'nosniff' },
        { key: 'Referrer-Policy', value: 'strict-origin-when-cross-origin' },
        // Nobody may show Zenith inside their own page and trick people into clicking it.
        { key: 'Content-Security-Policy', value: "frame-ancestors 'none'" },
        { key: 'Permissions-Policy', value: 'camera=(), microphone=(), geolocation=()' },
      ],
    },
    {
      source: '/brand/:file*',
      headers: [{ key: 'Cache-Control', value: 'public, max-age=604800' }],
    },
    {
      // Private or one-time pages. Search engines may open them but must not list them.
      source:
        '/:page(dashboard|onboarding|invitations|forgot-password|reset-password|verify-email|stop-emails|unauthorized)/:rest*',
      headers: [{ key: 'X-Robots-Tag', value: 'noindex' }],
    },
  ],
  transpilePackages: ['@pm/types', '@pm/config'],
  webpack: (config, { dev, isServer }) => {
    if (isServer && !dev && config.output) {
      config.output.chunkFilename = (pathData: WebpackPathData) => {
        const chunkName = String(pathData.chunk?.name ?? '[name]');

        if (chunkName.startsWith('vendor-chunks/')) {
          return '[name].js';
        }

        return 'chunks/[name].js';
      };
    }
    return config;
  },
});

export default createNextConfig;
