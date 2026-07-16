import PDFDocument from "pdfkit";

export interface PODataForPdf {
  id: string;
  orderDate: Date;
  expectedDate: Date | null;
  status: string;
  vendor: {
    name: string;
    contactEmail: string | null;
    contactPhone: string | null;
    address: string | null;
  };
  items: Array<{
    sku: { internalSKU: string; name: string };
    quantity: number;
    unitPrice: number;
    totalPrice: number;
  }>;
  organizationName?: string;
}

export function generatePOPdfBuffer(data: PODataForPdf): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    const doc = new PDFDocument({ size: "A4", margin: 50 });

    const chunks: Buffer[] = [];
    doc.on("data", (chunk: Buffer) => chunks.push(chunk));
    doc.on("end", () => resolve(Buffer.concat(chunks)));
    doc.on("error", reject);

    const orgName = data.organizationName ?? "SupplyWise";

    doc.fontSize(20).text("Purchase Order", { align: "center" });
    doc.moveDown(0.5);
    doc.fontSize(10).text(orgName, { align: "center" });
    doc.moveDown(1);

    doc.fontSize(10);
    doc.text(`PO ID: ${data.id.slice(-8)}`);
    doc.text(`Date: ${new Date(data.orderDate).toLocaleDateString()}`);
    if (data.expectedDate) {
      doc.text(
        `Expected: ${new Date(data.expectedDate).toLocaleDateString()}`
      );
    }
    doc.moveDown(1);

    doc.text("Vendor:");
    doc.text(data.vendor.name);
    if (data.vendor.contactEmail) {
      doc.text(data.vendor.contactEmail);
    }
    if (data.vendor.address) {
      doc.text(data.vendor.address);
    }
    doc.moveDown(1.5);

    const tableTop = doc.y;
    doc.font("Helvetica-Bold");
    doc.text("SKU", 50, tableTop);
    doc.text("Product", 150, tableTop);
    doc.text("Qty", 320, tableTop, { width: 40, align: "right" });
    doc.text("Unit", 370, tableTop, { width: 60, align: "right" });
    doc.text("Total", 440, tableTop, { width: 80, align: "right" });
    doc.font("Helvetica");
    doc.moveDown(0.5);

    let y = doc.y;
    let grandTotal = 0;

    for (const item of data.items) {
      grandTotal += item.totalPrice;
      doc.text(item.sku.internalSKU, 50, y, { width: 90 });
      doc.text(item.sku.name, 150, y, { width: 160 });
      doc.text(String(item.quantity), 320, y, { width: 40, align: "right" });
      doc.text(
        item.unitPrice.toFixed(2),
        370,
        y,
        { width: 60, align: "right" }
      );
      doc.text(
        item.totalPrice.toFixed(2),
        440,
        y,
        { width: 80, align: "right" }
      );
      y += 20;
    }

    doc.moveDown(1);
    doc.font("Helvetica-Bold");
    doc.text(`Grand Total: ${grandTotal.toFixed(2)}`, 370, doc.y, {
      width: 150,
      align: "right",
    });
    doc.font("Helvetica");

    doc.end();
  });
}
