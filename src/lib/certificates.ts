import { PDFDocument, StandardFonts, rgb } from 'pdf-lib';

export interface CertificatePdfInput {
  verificationId: string;
  recipientName: string;
  trackName: string;
  courseTitle: string;
  cohortCode?: string | null;
  issuedAt: string;
}

/**
 * Generates the standardized cohort directory name required by PRD Section 07:
 * `CohortID_Track_Date_Output`
 */
export function buildCohortOutputDir(
  cohortCode: string | null | undefined,
  trackSlug: string,
  date = new Date()
): string {
  const safeCohort = (cohortCode || 'SELF-PACED').replace(/[^A-Za-z0-9_-]/g, '');
  const safeTrack = trackSlug.toUpperCase().replace(/[^A-Za-z0-9_-]/g, '');
  const yyyyMmDd = date.toISOString().slice(0, 10).replace(/-/g, '');
  return `${safeCohort}_${safeTrack}_${yyyyMmDd}_Output`;
}

/**
 * Builds a subtle guilloche rosette SVG path (concentric star-wave rings)
 * for an authentic Coursera-style security watermark background.
 */
function buildGuillocheRosettePath(
  cx: number,
  cy: number,
  baseR: number,
  amp: number,
  lobes: number,
  steps = 180
): string {
  const pts: string[] = [];
  for (let i = 0; i <= steps; i++) {
    const t = (i / steps) * Math.PI * 2;
    const r = baseR + amp * Math.cos(lobes * t);
    const x = (cx + r * Math.cos(t)).toFixed(2);
    const y = (cy + r * Math.sin(t)).toFixed(2);
    pts.push(`${i === 0 ? 'M' : 'L'} ${x} ${y}`);
  }
  return `${pts.join(' ')} Z`;
}

/**
 * Generates a Coursera-inspired, landscape A4 PDF certificate on the server
 * with guilloche rosette security watermarks, double corner-ornamented border,
 * vertical credential ribbon with dotted seal, vector ink signature, and serif typography.
 */
export async function generateCertificatePdf(
  input: CertificatePdfInput
): Promise<Uint8Array> {
  const pdfDoc = await PDFDocument.create();
  const page = pdfDoc.addPage([841.89, 595.28]); // A4 Landscape
  const { width, height } = page.getSize();

  const fontSansBold = await pdfDoc.embedFont(StandardFonts.HelveticaBold);
  const fontSans = await pdfDoc.embedFont(StandardFonts.Helvetica);
  const fontSerifBold = await pdfDoc.embedFont(StandardFonts.TimesRomanBold);
  const fontSerif = await pdfDoc.embedFont(StandardFonts.TimesRoman);
  const fontMono = await pdfDoc.embedFont(StandardFonts.CourierBold);

  const ink = rgb(0.06, 0.09, 0.16);
  const muted = rgb(0.38, 0.43, 0.52);
  const accent = rgb(0.918, 0.345, 0.047); // Burnt orange #EA580C
  const borderGray = rgb(0.74, 0.76, 0.79);
  const watermarkPeach = rgb(0.89, 0.73, 0.58);

  // Crisp ivory-white background
  page.drawRectangle({
    x: 0,
    y: 0,
    width,
    height,
    color: rgb(0.996, 0.994, 0.99),
  });

  // Subtle guilloche security rosette watermarks (behind ribbon & signature)
  const ribbonX = width - 224;
  const ribbonW = 152;
  const sealCx = ribbonX + ribbonW / 2;
  const sealCy = 268;

  for (let ring = 0; ring < 8; ring++) {
    page.drawSvgPath(
      buildGuillocheRosettePath(
        sealCx,
        height - sealCy,
        82 + ring * 18,
        8 + ring * 1.2,
        12
      ),
      {
        x: 0,
        y: height,
        borderColor: watermarkPeach,
        borderWidth: 0.6,
        borderOpacity: 0.25,
      }
    );
  }
  for (let ring = 0; ring < 6; ring++) {
    page.drawSvgPath(
      buildGuillocheRosettePath(175, height - 135, 58 + ring * 16, 6, 10),
      {
        x: 0,
        y: height,
        borderColor: watermarkPeach,
        borderWidth: 0.5,
        borderOpacity: 0.2,
      }
    );
  }

  // Outer & inner classic double border
  page.drawRectangle({
    x: 24,
    y: 24,
    width: width - 48,
    height: height - 48,
    borderColor: borderGray,
    borderWidth: 1.5,
  });
  page.drawRectangle({
    x: 32,
    y: 32,
    width: width - 64,
    height: height - 64,
    borderColor: rgb(0.86, 0.87, 0.9),
    borderWidth: 0.8,
  });

  // Corner square ornaments
  const corners = [
    [24, 24],
    [width - 32, 24],
    [24, height - 32],
    [width - 32, height - 32],
  ];
  for (const [cx, cy] of corners) {
    page.drawRectangle({
      x: cx,
      y: cy,
      width: 8,
      height: 8,
      borderColor: borderGray,
      borderWidth: 1,
      color: rgb(0.996, 0.994, 0.99),
    });
  }

  // Right-side vertical Coursera-style ribbon
  const ribbonBottomY = 175;
  const ribbonTipY = 132;
  const ribbonColor = rgb(0.915, 0.93, 0.95);
  const ribbonBorder = rgb(0.76, 0.79, 0.84);

  page.drawRectangle({
    x: ribbonX,
    y: ribbonBottomY,
    width: ribbonW,
    height: height - 24 - ribbonBottomY,
    color: ribbonColor,
    borderColor: ribbonBorder,
    borderWidth: 1,
  });

  // Pointed chevron tip at bottom of ribbon
  page.drawSvgPath(
    `M ${ribbonX} ${height - ribbonBottomY} L ${ribbonX + ribbonW / 2} ${
      height - ribbonTipY
    } L ${ribbonX + ribbonW} ${height - ribbonBottomY} Z`,
    {
      x: 0,
      y: height,
      color: ribbonColor,
      borderColor: ribbonBorder,
      borderWidth: 1,
    }
  );

  // Ribbon header text
  page.drawText('C O U R S E', {
    x: ribbonX + 36,
    y: height - 92,
    size: 12,
    font: fontSansBold,
    color: ink,
  });
  page.drawText('C E R T I F I C A T E', {
    x: ribbonX + 16,
    y: height - 110,
    size: 11.5,
    font: fontSansBold,
    color: ink,
  });

  // Circular Seal with dotted security ring inside ribbon
  page.drawCircle({
    x: sealCx,
    y: sealCy,
    size: 58,
    color: rgb(0.97, 0.975, 0.985),
    borderColor: rgb(0.45, 0.5, 0.58),
    borderWidth: 1.4,
  });
  for (let d = 0; d < 40; d++) {
    const angle = (d / 40) * Math.PI * 2;
    page.drawCircle({
      x: sealCx + 53 * Math.cos(angle),
      y: sealCy + 53 * Math.sin(angle),
      size: 0.9,
      color: rgb(0.42, 0.47, 0.55),
    });
  }
  page.drawCircle({
    x: sealCx,
    y: sealCy,
    size: 46,
    borderColor: rgb(0.55, 0.6, 0.68),
    borderWidth: 0.9,
  });
  page.drawCircle({
    x: sealCx,
    y: sealCy,
    size: 31,
    borderColor: rgb(0.7, 0.74, 0.8),
    borderWidth: 0.6,
  });
  page.drawText('PT LEARN', {
    x: sealCx - 28,
    y: sealCy + 2,
    size: 10.5,
    font: fontSansBold,
    color: accent,
  });
  page.drawText('VERIFIED', {
    x: sealCx - 20,
    y: sealCy - 11,
    size: 7.5,
    font: fontSansBold,
    color: muted,
  });

  // Top-left Academy Crest Logo + Serif Wordmark
  page.drawRectangle({
    x: 68,
    y: height - 104,
    width: 36,
    height: 36,
    color: accent,
  });
  page.drawRectangle({
    x: 71,
    y: height - 101,
    width: 30,
    height: 30,
    borderColor: rgb(1, 1, 1),
    borderWidth: 0.8,
  });
  page.drawText('PT', {
    x: 76,
    y: height - 92,
    size: 14,
    font: fontSansBold,
    color: rgb(1, 1, 1),
  });
  page.drawText('PT Learn', {
    x: 114,
    y: height - 84,
    size: 27,
    font: fontSerifBold,
    color: ink,
  });
  page.drawText('A C A D E M Y', {
    x: 115,
    y: height - 101,
    size: 8.5,
    font: fontSansBold,
    color: muted,
  });

  // Issue Date
  const formattedDate = new Date(input.issuedAt).toLocaleDateString('en-US', {
    year: 'numeric',
    month: 'long',
    day: 'numeric',
  });
  page.drawText(formattedDate, {
    x: 68,
    y: height - 156,
    size: 11,
    font: fontSerif,
    color: muted,
  });

  // Recipient Name
  page.drawText(input.recipientName, {
    x: 68,
    y: height - 200,
    size: 32,
    font: fontSerifBold,
    color: ink,
  });

  page.drawText('has successfully completed', {
    x: 68,
    y: height - 230,
    size: 12,
    font: fontSerif,
    color: muted,
  });

  // Course Title
  page.drawText(input.courseTitle, {
    x: 68,
    y: height - 268,
    size: 20,
    font: fontSerifBold,
    color: ink,
    maxWidth: ribbonX - 96,
    lineHeight: 26,
  });

  // Program Subtitle
  const deliveryLabel = input.cohortCode
    ? `Cohort ${input.cohortCode}`
    : 'Self-Paced Program';
  page.drawText(
    `an intensive ${input.trackName} program (${deliveryLabel}) authorized and offered through PT Learn Academy`,
    {
      x: 68,
      y: height - 322,
      size: 10.5,
      font: fontSerif,
      color: muted,
      maxWidth: ribbonX - 96,
      lineHeight: 15,
    }
  );

  // Handwritten Vector Signature for "R. Deshmukh"
  page.drawSvgPath(
    'M 74 470 L 74 446 C 74 442, 92 442, 92 451 C 92 458, 74 458, 74 458 L 94 470 M 100 468 L 102 468 M 112 470 L 112 446 C 112 444, 134 446, 134 458 C 134 470, 112 470, 112 470 M 136 462 C 142 456, 148 466, 152 460 C 156 456, 160 465, 166 460 L 166 448 L 166 466 C 170 458, 178 458, 180 466 C 184 458, 190 458, 194 466 C 198 460, 206 466, 212 460 L 214 448 L 214 466 C 220 458, 228 460, 236 464 M 76 476 C 122 473, 185 472, 240 470',
    {
      x: 0,
      y: height,
      borderColor: ink,
      borderWidth: 1.7,
    }
  );

  // Subtle dotted signature line
  for (let dx = 68; dx <= 284; dx += 4) {
    page.drawCircle({
      x: dx,
      y: 112,
      size: 0.5,
      color: borderGray,
    });
  }

  page.drawText('Rohan Deshmukh', {
    x: 68,
    y: 96,
    size: 10,
    font: fontSansBold,
    color: ink,
  });
  page.drawText('Program Director & Lead Instructor, PT Learn Academy', {
    x: 68,
    y: 82,
    size: 8.5,
    font: fontSans,
    color: muted,
  });

  // Verification ID Block (Bottom-Right)
  page.drawText('VERIFICATION ID', {
    x: ribbonX + 10,
    y: 104,
    size: 8,
    font: fontSansBold,
    color: muted,
  });
  page.drawText(input.verificationId, {
    x: ribbonX + 10,
    y: 88,
    size: 12,
    font: fontMono,
    color: ink,
  });
  page.drawText('Identity & completion verified by PT Learn.', {
    x: ribbonX - 24,
    y: 70,
    size: 8,
    font: fontSans,
    color: muted,
  });

  return pdfDoc.save();
}

export interface InvoicePdfInput {
  invoiceNumber: string;
  orderNumber: string;
  billingName: string;
  billingEmail: string;
  issuedAt: string;
  lineItems: Array<{ label: string; amountInr: number }>;
  totalInr: number;
}

/**
 * Generates an accounting-ready PDF tax invoice on the server.
 */
export async function generateInvoicePdf(input: InvoicePdfInput): Promise<Uint8Array> {
  const pdfDoc = await PDFDocument.create();
  const page = pdfDoc.addPage([595.28, 841.89]); // A4 Portrait
  const { width, height } = page.getSize();

  const fontBold = await pdfDoc.embedFont(StandardFonts.HelveticaBold);
  const fontRegular = await pdfDoc.embedFont(StandardFonts.Helvetica);

  page.drawText('PT LEARN ACADEMY', {
    x: 50,
    y: height - 60,
    size: 16,
    font: fontBold,
    color: rgb(0.918, 0.345, 0.047),
  });

  page.drawText('TAX INVOICE / RECEIPT', {
    x: 50,
    y: height - 92,
    size: 22,
    font: fontBold,
    color: rgb(0.06, 0.09, 0.16),
  });

  page.drawText(`Invoice #: ${input.invoiceNumber}`, {
    x: 50,
    y: height - 130,
    size: 11,
    font: fontBold,
  });
  page.drawText(`Order #: ${input.orderNumber}`, {
    x: 50,
    y: height - 148,
    size: 10,
    font: fontRegular,
  });
  page.drawText(`Date: ${new Date(input.issuedAt).toISOString().slice(0, 10)}`, {
    x: 50,
    y: height - 164,
    size: 10,
    font: fontRegular,
  });

  page.drawText(`Billed To: ${input.billingName} (${input.billingEmail})`, {
    x: 50,
    y: height - 196,
    size: 11,
    font: fontRegular,
  });

  page.drawLine({
    start: { x: 50, y: height - 216 },
    end: { x: width - 50, y: height - 216 },
    thickness: 1,
    color: rgb(0.8, 0.8, 0.84),
  });

  let y = height - 244;
  for (const item of input.lineItems) {
    page.drawText(item.label, { x: 50, y, size: 11, font: fontRegular });
    page.drawText(`INR ${item.amountInr.toLocaleString('en-IN')}`, {
      x: width - 150,
      y,
      size: 11,
      font: fontBold,
    });
    y -= 24;
  }

  page.drawLine({
    start: { x: 50, y: y - 8 },
    end: { x: width - 50, y: y - 8 },
    thickness: 1.5,
    color: rgb(0.06, 0.09, 0.16),
  });

  page.drawText('TOTAL PAID (TAX-INCLUSIVE)', {
    x: 50,
    y: y - 34,
    size: 12,
    font: fontBold,
  });
  page.drawText(`INR ${input.totalInr.toLocaleString('en-IN')}`, {
    x: width - 150,
    y: y - 34,
    size: 14,
    font: fontBold,
    color: rgb(0.918, 0.345, 0.047),
  });

  return pdfDoc.save();
}
