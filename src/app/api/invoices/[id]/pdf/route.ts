import { NextResponse } from 'next/server';
import { createServerSupabaseClient } from '@/lib/supabase/server';
import { createAdminSupabaseClient } from '@/lib/supabase/admin';
import { generateInvoicePdf } from '@/lib/certificates';

export async function GET(
  _req: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await context.params;
    const supabase = await createServerSupabaseClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();

    if (!user) {
      return NextResponse.json({ error: 'Authentication required' }, { status: 401 });
    }

    const admin = createAdminSupabaseClient();
    const [{ data: actor }, { data: invoice }] = await Promise.all([
      admin.from('profiles').select('role').eq('id', user.id).single(),
      admin
        .from('invoices')
        .select('*, orders(order_number)')
        .eq('id', id)
        .single(),
    ]);

    if (!invoice) {
      return NextResponse.json({ error: 'Invoice not found' }, { status: 404 });
    }
    if (invoice.user_id !== user.id && actor?.role !== 'admin') {
      return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
    }

    const order = invoice.orders as { order_number: string } | null;
    const pdfBytes = await generateInvoicePdf({
      invoiceNumber: invoice.invoice_number,
      orderNumber: order?.order_number || invoice.order_id,
      billingName: invoice.billing_name,
      billingEmail: invoice.billing_email,
      issuedAt: invoice.issued_at,
      lineItems: (invoice.line_items || []) as Array<{
        label: string;
        amountInr: number;
      }>,
      totalInr: invoice.total_inr,
    });

    return new NextResponse(Buffer.from(pdfBytes), {
      status: 200,
      headers: {
        'Content-Type': 'application/pdf',
        'Content-Disposition': `attachment; filename="${invoice.invoice_number}.pdf"`,
      },
    });
  } catch (err) {
    console.error('Invoice PDF error:', err);
    return NextResponse.json({ error: 'Failed to generate invoice PDF' }, { status: 500 });
  }
}
