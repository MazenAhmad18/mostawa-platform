import React from 'react';

/**
 * The app's own loading state, used while the first snapshot of the session is on its way.
 * Routes render this instead of their signed-out branch, so a page never paints the logged-out
 * UI for a visitor who is in fact signed in.
 */
export function Loading({ label = 'جارٍ التحميل…' }: { label?: string }) {
    return <div className="ms-page ms-page--narrow"><div className="ms-card ms-card--center">
        <p className="ms-muted">{label}</p>
    </div></div>;
}
