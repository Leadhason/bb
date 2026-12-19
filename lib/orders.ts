import prisma from "@/lib/prisma";
import { resend, RESEND_FROM_EMAIL } from "@/lib/resend";
import { clerkClient } from "@clerk/nextjs/server";
import { getProducerClerkIds } from "@/lib/producers";
import { fetchAgreementPdfBuffer, getLicenseTemplateByType } from "@/lib/licenses";
import crypto from "crypto";

export interface PaystackMetadataItem {
  beatId: string;
  licenseType: string;
  price: number;
}

export interface PaystackOrderMetadata {
  isCart?: boolean;
  email: string;
  name: string;
  createAccount?: boolean;
  password?: string | null;
  discountCode?: string | null;
  items: PaystackMetadataItem[];
}

export function parsePaystackMetadata(rawMetadata: unknown): PaystackOrderMetadata | null {
  let metadata: Record<string, unknown> | null = null;
  if (typeof rawMetadata === "string") {
    try {
      const parsed: unknown = JSON.parse(rawMetadata);
      if (parsed && typeof parsed === "object") {
        metadata = parsed as Record<string, unknown>;
      }
    } catch {
      return null;
    }
  } else if (rawMetadata && typeof rawMetadata === "object") {
    metadata = rawMetadata as Record<string, unknown>;
  }

  if (
    !metadata ||
    typeof metadata.email !== "string" ||
    typeof metadata.name !== "string" ||
    !Array.isArray(metadata.items) ||
    metadata.items.length === 0
  ) {
    return null;
  }

  return metadata as unknown as PaystackOrderMetadata;
}

function isPrismaUniqueError(err: unknown): boolean {
  return (
    typeof err === "object" &&
    err !== null &&
    "code" in err &&
    (err as { code?: unknown }).code === "P2002"
  );
}

export function getAppUrl(headers: Headers): string {
  const host = headers.get("host") || "localhost:3000";
  const protocol = headers.get("x-forwarded-proto") || "http";
  return process.env.NEXT_PUBLIC_APP_URL || `${protocol}://${host}`;
}

function generateOrderRef(): string {
  return "ORD-" + crypto.randomInt(100000, 1000000).toString();
}

/**
 * Idempotently fulfills a confirmed Paystack payment by creating customer/order records,
 * updating exclusive beat availability, incrementing coupon usage, and sending emails.
 */
export async function fulfillPaystackOrder(params: {
  reference: string;
  amount: number;
  metadata: PaystackOrderMetadata;
  appUrl: string;
}) {
  const { reference, amount, metadata, appUrl } = params;
  const { email, name, createAccount, password, discountCode, items } = metadata;

  // 1. Find or create the Customer (race-safe)
  let customer = await prisma.customer.findUnique({
    where: { email },
  });

  if (!customer) {
    try {
      customer = await prisma.customer.create({
        data: { email, name },
      });
    } catch (err: unknown) {
      if (isPrismaUniqueError(err)) {
        customer = await prisma.customer.findUnique({ where: { email } });
      } else {
        throw err;
      }
    }
  }

  if (!customer) {
    throw new Error("Failed to resolve customer record.");
  }

  // 2. Create Clerk Account if requested and not already registered
  let clerkUserId = customer.clerkId;
  if (createAccount && password && !clerkUserId) {
    try {
      const client = await clerkClient();
      const clerkUser = await client.users.createUser({
        emailAddress: [email],
        firstName: name.split(" ")[0],
        lastName: name.split(" ").slice(1).join(" ") || undefined,
        password: password,
      });
      clerkUserId = clerkUser.id;

      await prisma.customer.update({
        where: { id: customer.id },
        data: { clerkId: clerkUserId },
      });
    } catch (clerkError) {
      console.error("Failed to create Clerk user account during fulfillment:", clerkError);
    }
  }

  // 3. Create database Orders and update Beat statuses idempotently
  const createdOrders = [];
  const allOrders = [];

  for (const item of items) {
    const paystackItemRef = `${reference}-${item.beatId}`;

    const existingOrder = await prisma.order.findUnique({
      where: { paystackReference: paystackItemRef },
      include: { beat: true },
    });

    if (existingOrder) {
      allOrders.push(existingOrder);
      continue;
    }

    const licenseTypeEnum = item.licenseType
      .replace("-", "_")
      .toUpperCase() as "NON_EXCLUSIVE" | "EXCLUSIVE";
    const amountUsd = Number(item.price);
    const licenseTemplate = await getLicenseTemplateByType(licenseTypeEnum);
    const snapshotAgreementUrl = licenseTemplate?.agreementUrl ?? null;

    let createdOrder = null;
    for (let attempt = 0; attempt < 5; attempt++) {
      try {
        createdOrder = await prisma.order.create({
          data: {
            reference: generateOrderRef(),
            customerId: customer.id,
            beatId: item.beatId,
            licenseType: licenseTypeEnum,
            amountUsd,
            paystackReference: paystackItemRef,
            linkExpiresAt: new Date(Date.now() + 48 * 60 * 60 * 1000),
            downloadAttempts: 0,
            agreementUrl: snapshotAgreementUrl,
          },
          include: {
            beat: true,
          },
        });
        break;
      } catch (err: unknown) {
        if (isPrismaUniqueError(err)) {
          const racedOrder = await prisma.order.findUnique({
            where: { paystackReference: paystackItemRef },
            include: { beat: true },
          });
          if (racedOrder) {
            allOrders.push(racedOrder);
            createdOrder = null;
            break;
          }
          // Otherwise ORD-XXXXXX reference collided; retry with a new one
          continue;
        }
        throw err;
      }
    }

    if (!createdOrder) {
      continue;
    }

    createdOrders.push(createdOrder);
    allOrders.push(createdOrder);

    if (licenseTypeEnum === "EXCLUSIVE") {
      await prisma.beat.update({
        where: { id: item.beatId },
        data: {
          exclusiveSold: true,
          published: false,
        },
      });
    }
  }

  // Only increment coupons and send emails if this call actually created new orders
  if (createdOrders.length > 0) {
    if (discountCode) {
      try {
        await prisma.discountCode.update({
          where: { code: discountCode.toUpperCase() },
          data: {
            usageCount: { increment: 1 },
          },
        });
      } catch (err) {
        console.error("Failed to increment discount code usage:", err);
      }
    }

    if (resend) {
      try {
        for (const order of createdOrders) {
          const downloadUrl = `${appUrl}/api/orders/${order.reference}/download`;
          const mp3DownloadUrl = order.beat.cleanMp3Url
            ? `${appUrl}/api/orders/${order.reference}/download?file=mp3`
            : null;
          const stemsDownloadUrl =
            order.licenseType === "EXCLUSIVE" && order.beat.stemsUrl
              ? `${appUrl}/api/orders/${order.reference}/download?file=stems`
              : null;
          const agreementDownloadUrl = order.agreementUrl
            ? `${appUrl}/api/orders/${order.reference}/download?file=agreement`
            : null;
          const agreementAttachment = await fetchAgreementPdfBuffer(
            order.agreementUrl,
            order.beat.title,
            order.licenseType
          );
          const licenseText = order.licenseType === "EXCLUSIVE" ? "Exclusive" : "Non-Exclusive";
          const formattedDate = new Date(order.createdAt).toLocaleDateString("en-US", {
            year: "numeric",
            month: "short",
            day: "numeric",
          });

          // Email 1: Purchase Confirmation to Customer (with agreement PDF attachment)
          await resend.emails.send({
            from: RESEND_FROM_EMAIL,
            to: email,
            subject: `Your beat is ready — ${order.beat.title}`,
            ...(agreementAttachment ? { attachments: [agreementAttachment] } : {}),
            html: `
              <div style="background:#0a0a0a;padding:40px 24px;font-family:'Helvetica Neue',Helvetica,Arial,sans-serif;">
                <div style="max-width:480px;margin:0 auto;background:#111111;border-radius:8px;padding:32px;border:1px solid #1e1e1e;">
                  <p style="font-size:13px;font-weight:700;color:#ffffff;letter-spacing:0.12em;margin:0 0 28px;">BLINGSBEATS</p>
                  <h2 style="font-size:22px;font-weight:700;color:#ffffff;margin:0 0 16px;">You're all set.</h2>
                  <p style="font-size:14px;color:#888888;line-height:1.65;margin:0 0 24px;">
                    Here's your download link for <strong>${order.beat.title}</strong> (${licenseText} License).${agreementAttachment ? " Your license agreement PDF is attached to this email." : ""}
                  </p>
                  <div style="margin:0 0 28px;text-align:center;">
                    <a href="${downloadUrl}" style="background:#ffffff;color:#000000;padding:12px 24px;border-radius:4px;font-weight:600;text-decoration:none;display:inline-block;font-size:14px;">
                      Download ${order.beat.title} (WAV)
                    </a>
                    ${
                      mp3DownloadUrl
                        ? `<div style="margin-top:12px;"><a href="${mp3DownloadUrl}" style="background:transparent;color:#ffffff;border:1px solid #2a2a2a;padding:10px 20px;border-radius:4px;font-weight:600;text-decoration:none;display:inline-block;font-size:13px;">Download Clean MP3</a></div>`
                        : ""
                    }
                    ${
                      stemsDownloadUrl
                        ? `<div style="margin-top:12px;"><a href="${stemsDownloadUrl}" style="background:transparent;color:#ffffff;border:1px solid #2a2a2a;padding:10px 20px;border-radius:4px;font-weight:600;text-decoration:none;display:inline-block;font-size:13px;">Download Stems (ZIP)</a></div>`
                        : ""
                    }
                    ${
                      agreementDownloadUrl
                        ? `<div style="margin-top:12px;"><a href="${agreementDownloadUrl}" style="background:transparent;color:#888888;border:1px solid #2a2a2a;padding:9px 18px;border-radius:4px;font-weight:500;text-decoration:none;display:inline-block;font-size:12px;">Download License Agreement (PDF)</a></div>`
                        : ""
                    }
                  </div>
                  <p style="font-family:'DM Mono',monospace;font-size:11px;color:#444444;margin:0 0 24px;">
                    Link expires in 48 hours · 3 downloads available
                  </p>
                  <div style="background:#1a1a1a;border:1px solid #2a2a2a;border-radius:6px;padding:16px;margin:0 0 24px;color:#ffffff;font-size:13px;">
                    <div style="display:flex;justify-content:between;margin-bottom:8px;">
                      <span style="color:#888888;">Order Ref:</span>
                      <span style="font-family:'DM Mono',monospace;margin-left:auto;">${order.reference}</span>
                    </div>
                    <div style="display:flex;justify-content:between;margin-bottom:8px;">
                      <span style="color:#888888;">Beat:</span>
                      <span style="margin-left:auto;">${order.beat.title}</span>
                    </div>
                    <div style="display:flex;justify-content:between;margin-bottom:8px;">
                      <span style="color:#888888;">License:</span>
                      <span style="margin-left:auto;">${licenseText}</span>
                    </div>
                    <div style="display:flex;justify-content:between;margin-bottom:8px;">
                      <span style="color:#888888;">Amount Paid:</span>
                      <span style="margin-left:auto;">$${Number(order.amountUsd).toFixed(2)} USD</span>
                    </div>
                    <div style="display:flex;justify-content:between;">
                      <span style="color:#888888;">Date:</span>
                      <span style="margin-left:auto;">${formattedDate}</span>
                    </div>
                  </div>
                  <p style="font-size:12px;color:#666666;line-height:1.65;margin:0 0 12px;">
                    Save your order reference — you'll need it to request a new link if yours expires.
                  </p>
                  ${
                    order.licenseType === "NON_EXCLUSIVE"
                      ? '<p style="font-size:12px;color:#666666;line-height:1.65;margin:0;">You hold a non-exclusive license. Credit the producer as: <strong>Prod. BlingsBeats</strong></p>'
                      : ""
                  }
                  <div style="border-top:1px solid #1e1e1e;margin-top:28px;padding-top:20px;">
                    <p style="font-size:11px;color:#444444;margin:0;">blingsbeats.com</p>
                  </div>
                </div>
              </div>
            `,
          });
        }

        // Email 3: New Sale Alert to Producer(s)
        const producerIds = getProducerClerkIds();
        let producerEmails: string[] = [];
        if (producerIds.length > 0) {
          try {
            const client = await clerkClient();
            for (const pid of producerIds) {
              try {
                const prodUser = await client.users.getUser(pid);
                const prodEmail = prodUser.primaryEmailAddress?.emailAddress;
                if (prodEmail && !producerEmails.includes(prodEmail)) {
                  producerEmails.push(prodEmail);
                }
              } catch (e) {
                console.error(`Failed to fetch producer email for ${pid}:`, e);
              }
            }
          } catch (e) {
            console.error("Failed to fetch producer email for sale notification:", e);
          }
        }

        if (producerEmails.length === 0) {
          producerEmails = ["producer@yourbeats.com"];
        }

        const USD_TO_GHS_RATE = Number(process.env.USD_TO_GHS_RATE || "15.0");
        const totalAmountGhs = amount / 100;
        const totalAmountUsd = totalAmountGhs / USD_TO_GHS_RATE;
        const beatNames = createdOrders.map((o) => o.beat.title).join(", ");
        const licenseTypes = createdOrders.map((o) => o.licenseType).join(", ");

        await resend.emails.send({
          from: RESEND_FROM_EMAIL,
          to: producerEmails.length === 1 ? producerEmails[0] : producerEmails,
          subject: `New sale — ${beatNames} · ${licenseTypes} · GHS ${totalAmountGhs.toFixed(2)}`,
          html: `
            <div style="background:#0a0a0a;padding:40px 24px;font-family:'Helvetica Neue',Helvetica,Arial,sans-serif;">
              <div style="max-width:480px;margin:0 auto;background:#111111;border-radius:8px;padding:32px;border:1px solid #1e1e1e;">
                <p style="font-size:13px;font-weight:700;color:#ffffff;letter-spacing:0.12em;margin:0 0 28px;">PRODUCER ALERT</p>
                <h2 style="font-size:22px;font-weight:700;color:#ffffff;margin:0 0 16px;">You made a sale!</h2>
                <p style="font-size:14px;color:#888888;line-height:1.65;margin:0 0 24px;">
                  A successful payment has been processed for <strong>${beatNames}</strong>.
                </p>
                <div style="background:#1a1a1a;border:1px solid #2a2a2a;border-radius:6px;padding:16px;margin:0 0 24px;color:#ffffff;font-size:13px;">
                  <div style="display:flex;justify-content:between;margin-bottom:8px;">
                    <span style="color:#888888;">Customer:</span>
                    <span style="margin-left:auto;">${name} (${email})</span>
                  </div>
                  <div style="display:flex;justify-content:between;margin-bottom:8px;">
                    <span style="color:#888888;">Beats:</span>
                    <span style="margin-left:auto;">${beatNames}</span>
                  </div>
                  <div style="display:flex;justify-content:between;margin-bottom:8px;">
                    <span style="color:#888888;">Licenses:</span>
                    <span style="margin-left:auto;">${licenseTypes}</span>
                  </div>
                  <div style="display:flex;justify-content:between;margin-bottom:8px;">
                    <span style="color:#888888;">Paystack Ref:</span>
                    <span style="font-family:'DM Mono',monospace;margin-left:auto;">${reference}</span>
                  </div>
                  <div style="display:flex;justify-content:between;">
                    <span style="color:#888888;">Price settled:</span>
                    <span style="margin-left:auto;">GHS ${totalAmountGhs.toFixed(2)} (~$${totalAmountUsd.toFixed(2)} USD)</span>
                  </div>
                </div>
                <div style="text-align:center;margin-top:24px;">
                  <a href="${appUrl}/admin/orders" style="background:#ffffff;color:#000000;padding:10px 20px;border-radius:4px;font-weight:600;text-decoration:none;display:inline-block;font-size:13px;">
                    View Orders in Dashboard
                  </a>
                </div>
                <div style="border-top:1px solid #1e1e1e;margin-top:28px;padding-top:20px;">
                  <p style="font-size:11px;color:#444444;margin:0;">blingsbeats.com</p>
                </div>
              </div>
            </div>
          `,
        });
      } catch (mailError) {
        console.error("Resend email dispatch error during fulfillment:", mailError);
      }
    }
  }

  return {
    orders: allOrders,
    createdCount: createdOrders.length,
    firstOrderRef: allOrders[0]?.reference ?? null,
  };
}
