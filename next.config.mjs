/** @type {import('next').NextConfig} */
const nextConfig = {
  // react-pdf berjalan di Node (route handler PDF); jangan di-bundle oleh Next.
  serverExternalPackages: ["@react-pdf/renderer"],
};
export default nextConfig;
