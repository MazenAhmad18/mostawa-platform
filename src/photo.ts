export const PHOTO_TYPES = ['image/jpeg', 'image/png', 'image/webp'];
export const PHOTO_MAX_BYTES = 5 * 1024 * 1024;
export const PHOTO_MAX_STORED = 240 * 1024;

// Read a picked image in the browser, shrink it to a square thumbnail and return a data URL
// small enough to keep in the app store.
export function readPhoto(file: File): Promise<string> {
    return new Promise((resolve, reject) => {
        if (!PHOTO_TYPES.includes(file.type)) {
            reject(new Error('type'));
            return;
        }
        if (file.size > PHOTO_MAX_BYTES) {
            reject(new Error('size'));
            return;
        }
        const reader = new FileReader();
        reader.onerror = () => reject(new Error('read'));
        reader.onload = () => {
            const image = new Image();
            image.onerror = () => reject(new Error('decode'));
            image.onload = () => {
                try {
                    const side = 256;
                    const canvas = document.createElement('canvas');
                    const scale = Math.min(1, side / Math.max(image.width, image.height));
                    canvas.width = Math.max(1, Math.round(image.width * scale));
                    canvas.height = Math.max(1, Math.round(image.height * scale));
                    const context = canvas.getContext('2d');
                    if (!context) {
                        reject(new Error('canvas'));
                        return;
                    }
                    context.drawImage(image, 0, 0, canvas.width, canvas.height);
                    const dataUrl = canvas.toDataURL('image/jpeg', 0.85);
                    if (dataUrl.length > PHOTO_MAX_STORED) {
                        reject(new Error('size'));
                        return;
                    }
                    resolve(dataUrl);
                } catch {
                    reject(new Error('canvas'));
                }
            };
            image.src = String(reader.result);
        };
        reader.readAsDataURL(file);
    });
}

export function photoError(code: string): string {
    if (code === 'type') return 'الملف مش صورة مدعومة. المسموح: JPG أو PNG أو WebP.';
    if (code === 'size') return 'الصورة كبيرة. اختار صورة أقل من ٥ ميجابايت.';
    if (code === 'decode') return 'مش قادرين نقرأ الصورة. جرّب صورة تانية.';
    return 'حصل خطأ أثناء رفع الصورة. جرّب تاني.';
}
