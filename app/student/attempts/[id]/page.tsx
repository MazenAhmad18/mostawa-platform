'use client';
import { useParams } from 'next/navigation';
import { Feedback } from '@/src/screens/Feedback';

export default function Page() {
    const params = useParams();
    return <Feedback attemptId={String(params?.id || '')} reviewOnly />;
}
