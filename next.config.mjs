/** @type {import('next').NextConfig} */
const nextConfig = {
  // react-pdf berjalan di Node (route handler PDF); jangan di-bundle oleh Next.
  serverExternalPackages: [
    "@react-pdf/renderer",
    "@react-pdf/layout",
    "@react-pdf/pdfkit",
    "@react-pdf/reconciler",
    "yoga-layout",
  ],
  // Pastikan aset WASM (yoga-layout) & font PDFKit ikut terbawa di serverless bundle Vercel.
  outputFileTracingIncludes: {
    "/api/lpj/**": [
      "./node_modules/@react-pdf/**/*",
      "./node_modules/yoga-layout/**/*",
      "./public/logo-koperasi.*",
    ],
  },
};
export default nextConfig;
