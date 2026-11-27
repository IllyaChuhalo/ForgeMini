import nodemailer from "nodemailer";
import type { OrderLineItem, OrderRequest } from "@forgemini/shared";

const transporter = nodemailer.createTransport({
  host: process.env.SMTP_HOST || "127.0.0.1",
  port: Number(process.env.SMTP_PORT || 1025),
  secure: false,
});

function escapeHtml(val: string): string {
  return val
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function deliveryLabel(method: string | undefined, isUk: boolean): string {
  if (method === "workshop_pickup") return isUk ? "Самовивіз з майстерні" : "Workshop Pickup";
  if (method === "digital_stl") return isUk ? "Цифрова доставка (.STL)" : "Digital .STL Delivery";
  return isUk ? "Нова Пошта" : "Nova Poshta Shipping";
}

function paymentLabel(method: string | undefined, isUk: boolean): string {
  if (method === "invoice_email") return isUk ? "Рахунок на e-mail" : "Invoice via E-mail";
  return isUk ? "Оплата при отриманні" : "Cash on Delivery";
}

export async function sendOrderEmail(orderId: number, order: OrderRequest): Promise<boolean> {
  const isUk = order.lang === "uk";
  const workshopEmail = process.env.WORKSHOP_EMAIL || "orders@forgemini.local";
  const recipients = Array.from(
    new Set([order.customerEmail, workshopEmail, ...(order.additionalRecipients || [])].filter(Boolean))
  );

  const items: OrderLineItem[] =
    order.items && order.items.length > 0
      ? order.items
      : [
          {
            miniatureSlug: order.miniatureSlug || "custom",
            miniatureTitle: order.miniatureTitle || "Custom Miniature",
            scaleMm: order.scaleMm || 32,
            resinType: order.resinType || "grey_8k",
            magicSchool: order.magicSchool || "none",
            quantity: 1,
            unitPriceUah: order.totalUah,
            unitPriceUsd: order.totalUsd,
            characterSummary: order.characterSummary,
          },
        ];

  const primaryTitle =
    items.length === 1
      ? items[0].miniatureTitle
      : `${items[0].miniatureTitle} (+${items.length - 1})`;

  const subject = isUk
    ? `[ForgeMini #${orderId}] Замовлення з кошика: ${primaryTitle}`
    : `[ForgeMini #${orderId}] Forge Cart Order: ${primaryTitle}`;

  const itemRowsHtml = items
    .map(
      (item) => `
      <tr>
        <td style="padding:8px 6px; border-bottom:1px solid #D5CCC0;">
          <strong>${escapeHtml(item.miniatureTitle)}</strong><br/>
          <span style="font-size:12px; color:#6C665E;">
            ${item.scaleMm} mm · ${escapeHtml(item.resinType)} · 3D: ${escapeHtml(item.magicSchool)}
            ${item.characterSummary ? `<br/>DnD: ${escapeHtml(item.characterSummary)}` : ""}
          </span>
        </td>
        <td style="padding:8px 6px; border-bottom:1px solid #D5CCC0; text-align:center;">×${item.quantity}</td>
        <td style="padding:8px 6px; border-bottom:1px solid #D5CCC0; text-align:right;">
          ${item.unitPriceUah * item.quantity} ₴ / $${item.unitPriceUsd * item.quantity}
        </td>
      </tr>`
    )
    .join("");

  const html = `
  <div style="font-family: Georgia, serif; background:#F4F0E5; color:#242321; padding:28px; border:1px solid #D5CCC0; max-width:640px;">
    <h2 style="margin:0 0 8px; color:#AF634B;">ForgeMini — ${isUk ? "Підтвердження замовлення" : "Forge Order Confirmation"} #${orderId}</h2>
    <p style="margin:0 0 18px; color:#6C665E; font-family:'Segoe UI',sans-serif; font-size:14px;">
      ${isUk ? "Майстерня прийняла вашу партію мініатюр до 8K SLA друку." : "The workshop has queued your miniature batch for 8K SLA casting."}
    </p>

    <table style="width:100%; border-collapse:collapse; font-family:'Segoe UI',sans-serif; font-size:13.5px; margin-bottom:18px;">
      <tr><td style="padding:5px 0; color:#6C665E;">${isUk ? "Замовник" : "Customer"}:</td><td style="padding:5px 0;"><strong>${escapeHtml(order.customerName)}</strong> (${escapeHtml(order.customerEmail)})</td></tr>
      ${order.customerPhone ? `<tr><td style="padding:5px 0; color:#6C665E;">${isUk ? "Контакт" : "Phone"}:</td><td style="padding:5px 0;">${escapeHtml(order.customerPhone)}</td></tr>` : ""}
      <tr><td style="padding:5px 0; color:#6C665E;">${isUk ? "Доставка" : "Delivery"}:</td><td style="padding:5px 0;">${deliveryLabel(order.deliveryMethod, isUk)}</td></tr>
      <tr><td style="padding:5px 0; color:#6C665E;">${isUk ? "Оплата" : "Payment"}:</td><td style="padding:5px 0;">${paymentLabel(order.paymentMethod, isUk)}</td></tr>
      ${order.notes ? `<tr><td style="padding:5px 0; color:#6C665E;">${isUk ? "Коментар" : "Notes"}:</td><td style="padding:5px 0;">${escapeHtml(order.notes)}</td></tr>` : ""}
    </table>

    <table style="width:100%; border-collapse:collapse; font-family:'Segoe UI',sans-serif; font-size:13.5px; background:#FAF7F2; border:1px solid #D5CCC0;">
      <thead>
        <tr style="background:#EAE3D4; color:#242321;">
          <th style="padding:8px 6px; text-align:left;">${isUk ? "Модель та конфігурація" : "Model & Config"}</th>
          <th style="padding:8px 6px; text-align:center;">${isUk ? "К-сть" : "Qty"}</th>
          <th style="padding:8px 6px; text-align:right;">${isUk ? "Сума" : "Subtotal"}</th>
        </tr>
      </thead>
      <tbody>
        ${itemRowsHtml}
        <tr>
          <td colspan="2" style="padding:10px 6px;"><strong>${isUk ? "Разом до сплати" : "Grand Total"}:</strong></td>
          <td style="padding:10px 6px; text-align:right; color:#AF634B;"><strong>${order.totalUah} ₴ / $${order.totalUsd}</strong></td>
        </tr>
      </tbody>
    </table>
  </div>`;

  try {
    await transporter.sendMail({
      from: `"ForgeMini Workshop" <${workshopEmail}>`,
      to: recipients.join(", "),
      subject,
      html,
    });
    return true;
  } catch (err) {
    console.error("Failed to send order email:", err);
    return false;
  }
}
