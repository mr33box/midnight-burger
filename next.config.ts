import os from 'node:os';
import type { NextConfig } from 'next';

function getLocalDevOrigins(): string[] {
  const origins = new Set<string>([
    'localhost',
    '127.0.0.1',
    '*.local',
    '10.*.*.*',
    '192.168.*.*',
    '172.*.*.*',
  ]);
  const nets = os.networkInterfaces();
  for (const entries of Object.values(nets)) {
    if (!entries) continue;
    for (const net of entries) {
      if (net.family === 'IPv4' && net.address) {
        origins.add(net.address);
      }
    }
  }
  return Array.from(origins);
}

const nextConfig: NextConfig = {
  cacheComponents: true,
  partialPrefetching: true,
  poweredByHeader: false,
  allowedDevOrigins: getLocalDevOrigins(),
  images: {
    unoptimized: true,
  },
  turbopack: {
    rules: {
      '*.css': {
        loaders: ['@tailwindcss/turbopack'],
        as: '*.css',
      },
    },
  },
};

export default nextConfig;
