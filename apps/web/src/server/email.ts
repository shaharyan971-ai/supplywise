import { Resend } from "resend";
import { env } from "@/env.mjs";
import { logger } from "utils";

const resend = env.RESEND_API_KEY ? new Resend(env.RESEND_API_KEY) : null;
const fromEmail = env.RESEND_FROM_EMAIL ?? "SupplyWise <onboarding@resend.dev>";

export interface POCreatedEmailParams {
  to: string;
  poId: string;
  vendorName: string;
  total: number;
  itemCount: number;
}

export async function sendPOCreatedEmail(params: POCreatedEmailParams): Promise<void> {
  if (!resend) return;

  const { to, poId, vendorName, total, itemCount } = params;

  const html = `
    <h2>Purchase Order Created</h2>
    <p>A new purchase order has been created.</p>
    <ul>
      <li><strong>PO ID:</strong> ${poId.slice(-8)}</li>
      <li><strong>Vendor:</strong> ${vendorName}</li>
      <li><strong>Total:</strong> $${total.toFixed(2)}</li>
      <li><strong>Items:</strong> ${itemCount}</li>
    </ul>
    <p>Log in to SupplyWise to view and manage this purchase order.</p>
  `;

  try {
    await resend.emails.send({
      from: fromEmail,
      to,
      subject: `Purchase Order ${poId.slice(-8)} - ${vendorName}`,
      html,
    });
  } catch (err) {
    logger.error({ err, poId }, "Failed to send PO created email");
  }
}
