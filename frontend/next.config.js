/** @type {import('next').NextConfig} */
const nextConfig = {
  reactStrictMode: true,
  // Local dev only: proxy /api/* → FastAPI backend on :8000
  // In production, NEXT_PUBLIC_API_URL is set and axios calls Render directly
  async rewrites() {
    if (process.env.NEXT_PUBLIC_API_URL) return []
    return [
      {
        source: '/api/:path*',
        destination: 'http://localhost:8000/api/:path*',
      },
    ]
  },
}

module.exports = nextConfig
