/** @type {import('next').NextConfig} */
const nextConfig = {
  // react-pdf & pdfkit berjalan di Node (route handler PDF); jangan di-bundle oleh Next.
  serverExternalPackages: [
    "@react-pdf/renderer",
    "@react-pdf/layout",
    "@react-pdf/reconciler",
    "pdfkit",
    "yoga-layout",
  ],
  // Pastikan font standar pdfkit, WASM yoga-layout, aset @react-pdf, dan logo ikut terbawa di serverless bundle Vercel.
  outputFileTracingIncludes: {
    "/api/lpj/**": [
      "./node_modules/@react-pdf/**/*",
      "./node_modules/pdfkit/**/*",
      "./node_modules/yoga-layout/**/*",
      "./public/logo-koperasi.*",
    ],
  },
};
export default nextConfig;
