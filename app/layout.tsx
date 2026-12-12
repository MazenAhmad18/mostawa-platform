import type { Metadata, Viewport } from 'next';
import './globals.css';
import { StoreProvider } from '@/src/store';
import { Shell } from '@/components/shell';
import { ServiceWorker } from '@/components/sw-register';

export const metadata: Metadata = {
    title: 'مستوى — منصة الاختبارات الذكية',
    description: 'منصة الاختبارات التفاعلية المتتابعة: مسار إجباري، تغذية راجعة فورية، وتقارير نقاط ضعف.',
    applicationName: 'مستوى',
    manifest: '/manifest.webmanifest',
    appleWebApp: { capable: true, title: 'مستوى', statusBarStyle: 'black-translucent' },
    icons: {
        icon: [
            { url: '/icons/icon-192.png', sizes: '192x192', type: 'image/png' },
            { url: '/icons/icon-512.png', sizes: '512x512', type: 'image/png' },
        ],
        apple: [{ url: '/icons/apple-touch-icon-180.png', sizes: '180x180', type: 'image/png' }],
    },
};

export const viewport: Viewport = {
    width: 'device-width',
    initialScale: 1,
    themeColor: '#0B1728',
    viewportFit: 'cover',
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
    return <html lang="ar" dir="rtl">
        <body><StoreProvider><Shell>{children}</Shell></StoreProvider><ServiceWorker /></body>
    </html>;
}
