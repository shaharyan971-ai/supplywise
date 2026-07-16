import { NextResponse } from "next/server";
import { db } from "@/server/db";
import { generatePOPdfBuffer } from "@/lib/pdf/generate-po-pdf";
import { requireRole } from "@/lib/rbac-server";

/**
 * GET /api/purchase-orders/[id]/pdf
 *
 * Protected by RBAC middleware — only OWNER, ADMIN, and MEMBER roles may
 * download purchase-order PDFs. Unauthenticated requests receive 401,
 * insufficient-role requests receive 403.
 */
async function handler(
  _req: Request,
  context?: { params?: Promise<Record<string, string>>; [key: string]: unknown }
) {
  const params = await context!.params!;
  const id = params["id"]!;

  // requireRole already verified the session; fetch the org for scoping.
  const { auth } = await import("@clerk/nextjs/server");
  const { userId } = await auth();

  const user = await db.user.findUnique({
    where: { clerkId: userId! },
    select: { organizationId: true },
  });

  if (!user?.organizationId) {
    return NextResponse.json({ error: "Organization required" }, { status: 403 });
  }

  const po = await db.purchaseOrder.findFirst({
    where: {
      id,
      organizationId: user.organizationId,
    },
    include: {
      vendor: {
        select: {
          name: true,
          contactEmail: true,
          contactPhone: true,
          address: true,
        },
      },
      items: {
        include: {
          sku: {
            select: { internalSKU: true, name: true },
          },
        },
      },
      organization: {
        select: { name: true },
      },
    },
  });

  if (!po) {
    return NextResponse.json({ error: "Purchase order not found" }, { status: 404 });
  }

  const pdfData = {
    id: po.id,
    orderDate: po.orderDate,
    expectedDate: po.expectedDate,
    status: po.status,
    vendor: po.vendor,
    items: po.items.map((i) => ({
      sku: i.sku,
      quantity: i.quantity,
      unitPrice: Number(i.unitPrice),
      totalPrice: Number(i.totalPrice),
    })),
    organizationName: po.organization.name,
  };

  const buffer = await generatePOPdfBuffer(pdfData);

  return new NextResponse(new Uint8Array(buffer), {
    headers: {
      "Content-Type": "application/pdf",
      "Content-Disposition": `attachment; filename="PO-${po.id.slice(-8)}.pdf"`,
      "Content-Length": String(buffer.length),
    },
  });
}

// Apply RBAC middleware: OWNER, ADMIN, and MEMBER may download PO PDFs
export const GET = requireRole("OWNER", "ADMIN", "MEMBER")(handler);
