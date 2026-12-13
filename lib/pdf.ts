import path from 'node:path';
import Helvetica from 'pdfkit/standard-fonts/Helvetica';
import HelveticaBold from 'pdfkit/standard-fonts/HelveticaBold';
import HelveticaOblique from 'pdfkit/standard-fonts/HelveticaOblique';
import HelveticaBoldOblique from 'pdfkit/standard-fonts/HelveticaBoldOblique';
import Courier from 'pdfkit/standard-fonts/Courier';
import CourierBold from 'pdfkit/standard-fonts/CourierBold';
import CourierOblique from 'pdfkit/standard-fonts/CourierOblique';
import CourierBoldOblique from 'pdfkit/standard-fonts/CourierBoldOblique';
import TimesRoman from 'pdfkit/standard-fonts/TimesRoman';
import TimesBold from 'pdfkit/standard-fonts/TimesBold';
import TimesItalic from 'pdfkit/standard-fonts/TimesItalic';
import TimesBoldItalic from 'pdfkit/standard-fonts/TimesBoldItalic';


type PdfDoc = any;
let pdfkitModule: any = null;
async function loadPdfkit(): Promise<any> {
    if (!pdfkitModule) {
        // Loaded at run time so the package keeps its own directory (and its standard fonts).
        pdfkitModule = await import('pdfkit');
    }
    return pdfkitModule;
}

let stdFontsReady = false;
function ensureStdFonts(mod: any) {
    if (stdFontsReady) return;
    // registerStdFonts takes the font objects as separate arguments, not a map.
    mod.registerStdFonts(
        Helvetica, HelveticaBold, HelveticaOblique, HelveticaBoldOblique,
        Courier, CourierBold, CourierOblique, CourierBoldOblique,
        TimesRoman, TimesBold, TimesItalic, TimesBoldItalic,
    );
    stdFontsReady = true;
}

export type ReportColumn = { key: string; label: string; width: number; align?: 'right' | 'center' };

export type ClassReportData = {
    title: string;
    subtitle: string;
    className: string;
    dateLine: string;
    columns: ReportColumn[];
    rows: string[][];
    summary: string;
};

const FONT_DIR = path.join(process.cwd(), 'assets/fonts');
// One face for the whole document: it carries Arabic, Latin, both digit sets and the
// punctuation the report uses, so nothing in the table can fall back to an empty box.
const ARABIC = path.join(FONT_DIR, 'DejaVuSans.ttf');
const ARABIC_BOLD = path.join(FONT_DIR, 'DejaVuSans-Bold.ttf');
const LATIN = ARABIC;
const LATIN_BOLD = ARABIC_BOLD;

const MARGIN = 30;
const HEADER_H = 26;
const ROW_H = 22;
const TITLE_BLOCK = 78;
const FOOTER_H = 26;

const hasLatin = (text: string) => /[A-Za-z]/.test(text);

/** The Arabic face has no em dash or middle dot, so those would print as empty boxes. */
const clean = (text: string) => String(text ?? '')
    .replace(/\u2014|\u2013/g, '،')
    .replace(/\u00b7/g, '،')
    .replace(/ - /g, '، ')
    // The Arabic shaper drops a plain space between two Arabic words, so pin it.
    .replace(/ ([\u0600-\u06FF])/g, '\u00a0$1')
    .replace(/([\u0600-\u06FF]) /g, '$1\u00a0');

const isNumeric = (text: string) => /^[\u0660-\u0669\u06f0-\u06f9\d-]+$/.test(text.trim());

const arabicDigits = (value: number | string) => String(value).replace(/[0-9]/g, (d) => '٠١٢٣٤٥٦٧٨٩'[Number(d)]);

/** Draws a single line, positioned by measured width, so spaces survive untouched. */
const DIGIT_RUN = /^[\u0660-\u0669]+$/;
const SEGMENTS = /[\u0660-\u0669]+|\s+|[^\s\u0660-\u0669]+/g;

/**
 * Draws one line right to left, placing each run of Arabic-Indic digits on its own so the
 * number keeps the order it was typed. Handing pdfkit a number next to Arabic text lets it
 * flip the digits, and a lone run is flipped too, so each run is reversed once here.
 */
function drawCell(doc: PdfDoc, text: string, left: number, top: number, width: number, align: 'right' | 'center', size = 8.5) {
    if (!text) return;
    const parts = (text.match(SEGMENTS) || []).filter(Boolean).map((part) => (
        DIGIT_RUN.test(part) ? part.split('').reverse().join('') : part
    ));
    // Nothing on the page is cut short: a long cell steps its type size down until it fits.
    let fontSize = size;
    doc.fontSize(fontSize);
    let widths = parts.map((part) => doc.widthOfString(part));
    let total = widths.reduce((sum, w) => sum + w, 0);
    while (total > width && fontSize > 6.2) {
        fontSize = Math.round((fontSize - 0.3) * 10) / 10;
        doc.fontSize(fontSize);
        widths = parts.map((part) => doc.widthOfString(part));
        total = widths.reduce((sum, w) => sum + w, 0);
    }
    // x walks from the right edge of the line leftwards, one run at a time.
    let x = align === 'center' ? left + (width + total) / 2 : left + width;
    parts.forEach((part, index) => {
        x -= widths[index];
        doc.text(part, x, top, { lineBreak: false });
    });
}

function fit(doc: PdfDoc, text: string, width: number): string {
    if (!text) return '';
    if (doc.widthOfString(text) <= width) return text;
    let cut = text;
    while (cut.length > 1 && doc.widthOfString(`${cut}…`) > width) cut = cut.slice(0, -1);
    return `${cut}…`;
}

export async function buildClassReportPdf(data: ClassReportData): Promise<Buffer> {
    const mod = await loadPdfkit();
    const PDFDocument = mod.default || mod;
    ensureStdFonts(mod);
    return new Promise((resolve, reject) => {
        try {
            const doc = new PDFDocument({ size: 'A4', layout: 'landscape', margin: 0, bufferPages: true, autoFirstPage: true });
            doc.registerFont('ar', ARABIC);
            doc.registerFont('ar-bold', ARABIC_BOLD);
            doc.registerFont('latin', LATIN);
            doc.registerFont('latin-bold', LATIN_BOLD);

            const chunks: Buffer[] = [];
            doc.on('data', (chunk: Buffer) => chunks.push(chunk));
            doc.on('end', () => resolve(Buffer.concat(chunks)));
            doc.on('error', reject);

            const pageW = doc.page.width;
            const pageH = doc.page.height;
            const usableW = pageW - MARGIN * 2;
            const totalWidth = data.columns.reduce((sum, column) => sum + column.width, 0);
            const scale = usableW / totalWidth;
            const widths = data.columns.map((column) => column.width * scale);

            const drawTitle = () => {
                doc.font('ar-bold').fontSize(17).fillColor('#0B1728');
                drawCell(doc, clean(data.title), MARGIN, MARGIN, usableW, 'right');
                doc.font('ar').fontSize(10).fillColor('#4A5C6A');
                drawCell(doc, clean(data.subtitle), MARGIN, MARGIN + 24, usableW, 'right');
                drawCell(doc, clean(data.className), MARGIN, MARGIN + 38, usableW, 'right');
                drawCell(doc, clean(data.dateLine), MARGIN, MARGIN + 51, usableW - doc.widthOfString(clean(data.className)) - 14, 'right');
                doc.moveTo(MARGIN, MARGIN + 68).lineTo(pageW - MARGIN, MARGIN + 68).strokeColor('#C9D6DE').stroke();
            };

            const drawHeaderRow = (top: number) => {
                doc.rect(MARGIN, top, usableW, HEADER_H).fill('#0B1728');
                let x = pageW - MARGIN;
                doc.fontSize(8).fillColor('#FFFFFF');
                data.columns.forEach((column, index) => {
                    const w = widths[index];
                    x -= w;
                    doc.font(hasLatin(column.label) ? 'latin-bold' : 'ar-bold');
                    drawCell(doc, clean(column.label), x + 4, top + 8, w - 8, column.align || 'center', 8);
                });
                return top + HEADER_H;
            };

            drawTitle();
            let y = drawHeaderRow(MARGIN + TITLE_BLOCK);

            data.rows.forEach((row, rowIndex) => {
                if (y + ROW_H > pageH - FOOTER_H - MARGIN) {
                    doc.addPage();
                    drawTitle();
                    y = drawHeaderRow(MARGIN + TITLE_BLOCK);
                }
                if (rowIndex % 2 === 1) doc.rect(MARGIN, y, usableW, ROW_H).fill('#F2F6F8');
                let x = pageW - MARGIN;
                doc.fontSize(8.5).fillColor('#12222F');
                row.forEach((cell, index) => {
                    const w = widths[index];
                    x -= w;
                    const text = clean(cell);
                    doc.font(hasLatin(text) || isNumeric(text) ? 'latin' : 'ar');
                    drawCell(doc, text, x + 4, y + 7, w - 8, data.columns[index].align || 'center', 8.5);
                });
                doc.moveTo(MARGIN, y + ROW_H).lineTo(pageW - MARGIN, y + ROW_H).strokeColor('#E2EAEF').stroke();
                y += ROW_H;
            });

            if (data.summary) {
                if (y + 44 > pageH - FOOTER_H - MARGIN) { doc.addPage(); y = MARGIN; drawTitle(); }
                doc.font('ar').fontSize(9).fillColor('#4A5C6A');
                drawCell(doc, clean(data.summary), MARGIN, y + 14, usableW, 'right');
            }

            const range = doc.bufferedPageRange();
            for (let i = 0; i < range.count; i += 1) {
                doc.switchToPage(range.start + i);
                doc.font('ar').fontSize(8.5).fillColor('#6B7B87');
                drawCell(doc, `صفحة ${arabicDigits(i + 1)} من ${arabicDigits(range.count)}`, MARGIN, pageH - MARGIN + 2, usableW, 'center');
                drawCell(doc, 'مستوى', MARGIN, pageH - MARGIN + 2, usableW, 'right');
            }

            doc.end();
        } catch (error) {
            reject(error);
        }
    });
}
