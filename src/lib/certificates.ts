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
 * Generates a tamper-evident, landscape A4 PDF certificate on the server.
 */
export async function generateCertificatePdf(
  input: CertificatePdfInput
): Promise<Uint8Array> {
  const pdfDoc = await PDFDocument.create();
  const page = pdfDoc.addPage([841.89, 595.28]); // A4 Landscape
  const { width, height } = page.getSize();

  const fontBold = await pdfDoc.embedFont(StandardFonts.HelveticaBold);
  const fontRegular = await pdfDoc.embedFont(StandardFonts.Helvetica);
  const fontMono = await pdfDoc.embedFont(StandardFonts.CourierBold);

  // Warm paper background
  page.drawRectangle({
    x: 0,
    y: 0,
    width,
    height,
    color: rgb(0.98, 0.976, 0.969),
  });

  // Outer border frame
  page.drawRectangle({
    x: 28,
    y: 28,
    width: width - 56,
    height: height - 56,
    borderColor: rgb(0.06, 0.09, 0.16),
    borderWidth: 2,
  });

  // Accent top bar (burnt orange #EA580C)
  page.drawRectangle({
    x: 28,
    y: height - 40,
    width: width - 56,
    height: 12,
    color: rgb(0.918, 0.345, 0.047),
  });

  // Header brand
  page.drawText('PT LEARN ACADEMY', {
    x: 64,
    y: height - 92,
    size: 14,
    font: fontBold,
    color: rgb(0.918, 0.345, 0.047),
  });

  page.drawText('CERTIFICATE OF COMPLETION', {
    x: 64,
    y: height - 138,
    size: 30,
    font: fontBold,
    color: rgb(0.06, 0.09, 0.16),
  });

  page.drawText('This certifies that', {
    x: 64,
    y: height - 195,
    size: 14,
    font: fontRegular,
    color: rgb(0.35, 0.4, 0.48),
  });

  // Recipient Name
  page.drawText(input.recipientName, {
    x: 64,
    y: height - 242,
    size: 34,
    font: fontBold,
    color: rgb(0.06, 0.09, 0.16),
  });

  // Divider under name
  page.drawLine({
    start: { x: 64, y: height - 258 },
    end: { x: width - 64, y: height - 258 },
    thickness: 1,
    color: rgb(0.85, 0.85, 0.88),
  });

  page.drawText(
    `has successfully completed all required lessons, auto-graded assessments, and`,
    {
      x: 64,
      y: height - 295,
      size: 13,
      font: fontRegular,
      color: rgb(0.25, 0.3, 0.38),
    }
  );
  page.drawText(
    `peer-reviewed capstone submissions for the ${input.trackName} track:`,
    {
      x: 64,
      y: height - 315,
      size: 13,
      font: fontRegular,
      color: rgb(0.25, 0.3, 0.38),
    }
  );

  // Course Title
  page.drawText(input.courseTitle, {
    x: 64,
    y: height - 362,
    size: 22,
    font: fontBold,
    color: rgb(0.918, 0.345, 0.047),
  });

  // Metadata footer
  const formattedDate = new Date(input.issuedAt).toLocaleDateString('en-US', {
    year: 'numeric',
    month: 'long',
    day: 'numeric',
  });

  page.drawText(`ISSUED ON`, {
    x: 64,
    y: 112,
    size: 9,
    font: fontBold,
    color: rgb(0.45, 0.5, 0.58),
  });
  page.drawText(formattedDate, {
    x: 64,
    y: 94,
    size: 12,
    font: fontBold,
    color: rgb(0.06, 0.09, 0.16),
  });

  page.drawText(`DELIVERY`, {
    x: 260,
    y: 112,
    size: 9,
    font: fontBold,
    color: rgb(0.45, 0.5, 0.58),
  });
  page.drawText(input.cohortCode || 'Self-Paced Track', {
    x: 260,
    y: 94,
    size: 12,
    font: fontBold,
    color: rgb(0.06, 0.09, 0.16),
  });

  page.drawText(`VERIFICATION ID`, {
    x: width - 270,
    y: 112,
    size: 9,
    font: fontBold,
    color: rgb(0.45, 0.5, 0.58),
  });
  page.drawText(input.verificationId, {
    x: width - 270,
    y: 94,
    size: 13,
    font: fontMono,
    color: rgb(0.06, 0.09, 0.16),
  });

  page.drawText(`Verify authenticity anytime at /verify/${input.verificationId}`, {
    x: 64,
    y: 52,
    size: 9,
    font: fontRegular,
    color: rgb(0.45, 0.5, 0.58),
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
