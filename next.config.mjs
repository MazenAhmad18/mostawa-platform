/** @type {import('next').NextConfig} */
const nextConfig = {
    serverExternalPackages: ['pg', '@electric-sql/pglite', 'pdfkit'],
    // The PDF report reads its fonts from disk, so the route needs them in its function bundle.
    outputFileTracingIncludes: {
        '/api/reports/class-pdf': ['./assets/fonts/**'],
    },
};
export default nextConfig;
