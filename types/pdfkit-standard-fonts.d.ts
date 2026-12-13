declare module 'pdfkit/standard-fonts/*' {
    const font: unknown;
    export default font;
}
declare module 'pdfkit' {
    export function registerStdFonts(fonts: Record<string, unknown>): void;
}
