import type { Metadata, Viewport } from 'next';
import './globals.css';
import { StoreProvider } from '@/src/store';
import { Shell } from '@/components/shell';

export const metadata: Metadata = {
    title: 'مستوى — منصة الاختبارات الذكية',
    description: 'منصة الاختبارات التفاعلية المتتابعة: مسار إجباري، تغذية راجعة فورية، وتقارير نقاط ضعف.',
};

export const viewport: Viewport = { width: 'device-width', initialScale: 1, themeColor: '#0B1728' };

export default function RootLayout({ children }: { children: React.ReactNode }) {
    return <html lang="ar" dir="rtl">
        <body><StoreProvider><Shell>{children}</Shell></StoreProvider></body>
    </html>;
}
