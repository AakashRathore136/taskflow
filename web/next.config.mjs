export default { async rewrites() { return [{ source: '/api/:p*', destination: `${process.env.API_URL ?? 'http://localhost:4000'}/api/:p*` }]; } };
