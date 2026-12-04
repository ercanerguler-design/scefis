/** @type {import('next').NextConfig} */
const nextConfig = {
  serverExternalPackages: ['pg', '@electric-sql/pglite', 'exceljs'],
  poweredByHeader: false,
};

export default nextConfig;
