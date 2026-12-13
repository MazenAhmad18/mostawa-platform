'use client';
import React from 'react';

// Avatar crop: pick a photo, then frame it inside the circle the app actually shows, drag to
// move, pinch or use the slider to zoom, and only then save. Everything happens on the device:
// the file never leaves the page until the crop is confirmed, and what is stored is the crop,
// a 512×512 JPEG, so a phone photo never hits the size limit.

const STAGE = 280;      // the crop window, in CSS pixels (square)
const OUT = 512;        // the stored image, in pixels
const MAX_ZOOM = 4;
const STORE_LIMIT = 240 * 1024;

type Props = {
    file: File;
    onCancel: () => void;
    onPickAnother: () => void;
    onConfirm: (dataUrl: string) => void;
};

/** Decodes the file into a canvas with the EXIF orientation already applied. */
async function decode(file: File): Promise<HTMLCanvasElement> {
    const canvas = document.createElement('canvas');
    const context = canvas.getContext('2d');
    if (!context) throw new Error('canvas');

    // Chrome and the Android WebView honour imageOrientation on createImageBitmap; a portrait
    // photo stays upright instead of arriving sideways.
    let bitmap: ImageBitmap | null = null;
    try {
        bitmap = await createImageBitmap(file, { imageOrientation: 'from-image' } as ImageBitmapOptions);
    } catch {
        bitmap = null;
    }
    if (bitmap) {
        canvas.width = bitmap.width;
        canvas.height = bitmap.height;
        context.drawImage(bitmap, 0, 0);
        if (typeof bitmap.close === 'function') bitmap.close();
        return canvas;
    }

    const url = URL.createObjectURL(file);
    try {
        const image = await new Promise<HTMLImageElement>((resolve, reject) => {
            const element = new Image();
            element.onload = () => resolve(element);
            element.onerror = () => reject(new Error('decode'));
            element.src = url;
        });
        canvas.width = image.naturalWidth || image.width;
        canvas.height = image.naturalHeight || image.height;
        context.drawImage(image, 0, 0);
        return canvas;
    } finally {
        URL.revokeObjectURL(url);
    }
}

export function AvatarCrop({ file, onCancel, onPickAnother, onConfirm }: Props) {
    const [source, setSource] = React.useState<HTMLCanvasElement | null>(null);
    const [preview, setPreview] = React.useState<string>('');
    const [error, setError] = React.useState<string | null>(null);
    const [zoom, setZoom] = React.useState(1);
    const [offset, setOffset] = React.useState({ x: 0, y: 0 });

    const pointers = React.useRef<Map<number, { x: number; y: number }>>(new Map());
    const pinchStart = React.useRef<{ distance: number; zoom: number } | null>(null);
    const dragStart = React.useRef<{ x: number; y: number; ox: number; oy: number } | null>(null);

    React.useEffect(() => {
        let alive = true;
        setSource(null);
        setError(null);
        setZoom(1);
        setOffset({ x: 0, y: 0 });
        decode(file)
            .then((canvas) => {
                if (!alive) return;
                setSource(canvas);
                setPreview(canvas.toDataURL('image/jpeg', 0.92));
            })
            .catch(() => {
                if (alive) setError('مش قادرين نقرا الصورة دي. جرّب صورة تانية بصيغة JPG أو PNG.');
            });
        return () => { alive = false; };
    }, [file]);

    const baseScale = source ? STAGE / Math.min(source.width, source.height) : 1;
    const scale = baseScale * zoom;

    const clamp = React.useCallback((next: { x: number; y: number }, zoomValue: number) => {
        if (!source) return next;
        const k = baseScale * zoomValue;
        const maxX = Math.max(0, (source.width * k - STAGE) / 2);
        const maxY = Math.max(0, (source.height * k - STAGE) / 2);
        return {
            x: Math.min(maxX, Math.max(-maxX, next.x)),
            y: Math.min(maxY, Math.max(-maxY, next.y)),
        };
    }, [source, baseScale]);

    const changeZoom = (next: number, focus?: { x: number; y: number }) => {
        const zoomValue = Math.min(MAX_ZOOM, Math.max(1, next));
        setZoom(zoomValue);
        setOffset((current) => {
            if (!focus) return clamp(current, zoomValue);
            // Keep the point under the fingers where it is while the image grows.
            const ratio = zoomValue / zoom;
            return clamp({ x: current.x * ratio, y: current.y * ratio }, zoomValue);
        });
    };

    const onPointerDown = (event: React.PointerEvent<HTMLDivElement>) => {
        (event.target as Element).setPointerCapture?.(event.pointerId);
        pointers.current.set(event.pointerId, { x: event.clientX, y: event.clientY });
        if (pointers.current.size === 1) {
            dragStart.current = { x: event.clientX, y: event.clientY, ox: offset.x, oy: offset.y };
        } else if (pointers.current.size === 2) {
            const [a, b] = Array.from(pointers.current.values());
            pinchStart.current = { distance: Math.hypot(a.x - b.x, a.y - b.y), zoom };
            dragStart.current = null;
        }
    };

    const onPointerMove = (event: React.PointerEvent<HTMLDivElement>) => {
        if (!pointers.current.has(event.pointerId)) return;
        pointers.current.set(event.pointerId, { x: event.clientX, y: event.clientY });
        if (pointers.current.size === 2 && pinchStart.current) {
            const [a, b] = Array.from(pointers.current.values());
            const distance = Math.hypot(a.x - b.x, a.y - b.y);
            if (pinchStart.current.distance > 0) {
                changeZoom(pinchStart.current.zoom * (distance / pinchStart.current.distance));
            }
            return;
        }
        if (dragStart.current) {
            const dx = event.clientX - dragStart.current.x;
            const dy = event.clientY - dragStart.current.y;
            setOffset(clamp({ x: dragStart.current.ox + dx, y: dragStart.current.oy + dy }, zoom));
        }
    };

    const endPointer = (event: React.PointerEvent<HTMLDivElement>) => {
        pointers.current.delete(event.pointerId);
        if (pointers.current.size < 2) pinchStart.current = null;
        if (pointers.current.size === 0) dragStart.current = null;
    };

    const onWheel = (event: React.WheelEvent<HTMLDivElement>) => {
        event.preventDefault();
        changeZoom(zoom * (1 - event.deltaY * 0.0015));
    };

    const confirm = () => {
        if (!source) return;
        const k = baseScale * zoom;
        const canvas = document.createElement('canvas');
        canvas.width = OUT;
        canvas.height = OUT;
        const context = canvas.getContext('2d');
        if (!context) return;
        const centerX = source.width / 2 - offset.x / k;
        const centerY = source.height / 2 - offset.y / k;
        const half = (STAGE / 2) / k;
        context.imageSmoothingQuality = 'high';
        context.drawImage(source, centerX - half, centerY - half, half * 2, half * 2, 0, 0, OUT, OUT);

        let quality = 0.9;
        let dataUrl = canvas.toDataURL('image/jpeg', quality);
        while (dataUrl.length > STORE_LIMIT && quality > 0.5) {
            quality -= 0.1;
            dataUrl = canvas.toDataURL('image/jpeg', quality);
        }
        onConfirm(dataUrl);
    };

    return <div className="ms-crop" role="dialog" aria-modal="true" aria-label="تعديل الصورة">
        <div className="ms-crop__card">
            <div className="ms-crop__head">
                <h2 className="ms-h2">تعديل الصورة</h2>
                <p className="ms-muted ms-small">حرّك الصورة بصباعك، وكبّرها بصباعين أو بالشريط، لحد ما تظبط جوّه الدايرة.</p>
            </div>

            {error ? <div className="ms-crop__error">
                <p className="ms-error">{error}</p>
                <button type="button" className="ms-btn ms-btn--soft ms-btn--sm" onClick={onPickAnother}>اختيار صورة تانية</button>
            </div> : null}

            {!error ? <div
                className="ms-crop__stage"
                onPointerDown={onPointerDown}
                onPointerMove={onPointerMove}
                onPointerUp={endPointer}
                onPointerCancel={endPointer}
                onPointerLeave={endPointer}
                onWheel={onWheel}
            >
                {preview ? <img
                    className="ms-crop__image"
                    src={preview}
                    alt=""
                    draggable={false}
                    style={source ? {
                        width: source.width * scale,
                        height: source.height * scale,
                        transform: `translate(calc(-50% + ${offset.x}px), calc(-50% + ${offset.y}px))`,
                    } : undefined}
                /> : <span className="ms-crop__loading">بنحضّر الصورة…</span>}
                <span className="ms-crop__mask" aria-hidden="true" />
                <span className="ms-crop__ring" aria-hidden="true" />
            </div> : null}

            {!error ? <label className="ms-crop__zoom">
                <span className="ms-muted ms-small">تكبير</span>
                <input
                    type="range"
                    min={1}
                    max={MAX_ZOOM}
                    step={0.01}
                    value={zoom}
                    onChange={(event) => changeZoom(Number(event.target.value))}
                    aria-label="تكبير الصورة"
                />
            </label> : null}

            <div className="ms-crop__actions">
                <button type="button" className="ms-btn ms-btn--primary" onClick={confirm} disabled={!source || !!error}>استخدام الصورة</button>
                <button type="button" className="ms-btn ms-btn--soft" onClick={onPickAnother}>اختيار صورة تانية</button>
                <button type="button" className="ms-btn ms-btn--ghost" onClick={onCancel}>إلغاء</button>
            </div>
        </div>
    </div>;
}
