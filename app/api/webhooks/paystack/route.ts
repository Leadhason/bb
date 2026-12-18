import { NextRequest, NextResponse } from "next/server";
import crypto from "crypto";
import { fulfillPaystackOrder, getAppUrl, parsePaystackMetadata } from "@/lib/orders";

export async function POST(req: NextRequest) {
  try {
    const rawBody = await req.text();
    const paystackSignature = req.headers.get("x-paystack-signature");
    const paystackSecret = process.env.PAYSTACK_SECRET_KEY;

    if (!paystackSecret) {
      console.error("PAYSTACK_SECRET_KEY is not configured.");
      return NextResponse.json({ error: "Server misconfiguration" }, { status: 500 });
    }

    if (!paystackSignature) {
      return NextResponse.json({ error: "Missing Paystack signature" }, { status: 400 });
    }

    // Verify webhook signature
    const hash = crypto
      .createHmac("sha512", paystackSecret)
      .update(rawBody)
      .digest("hex");

    if (hash !== paystackSignature) {
      console.warn("Invalid webhook signature received.");
      return NextResponse.json({ error: "Invalid signature" }, { status: 401 });
    }

    const event = JSON.parse(rawBody);

    // Only process charge.success events
    if (event.event !== "charge.success") {
      return NextResponse.json({ received: true });
    }

    const transaction = event.data;
    const reference = transaction?.reference;
    const amount = transaction?.amount;
    const metadata = parsePaystackMetadata(transaction?.metadata);

    if (!reference || typeof amount !== "number" || !metadata) {
      console.warn("Paystack transaction metadata is incomplete. Reference:", reference);
      return NextResponse.json({ error: "Incomplete metadata" }, { status: 400 });
    }

    await fulfillPaystackOrder({
      reference,
      amount,
      metadata,
      appUrl: getAppUrl(req.headers),
    });

    return NextResponse.json({ received: true });
  } catch (error) {
    console.error("Error processing Paystack webhook:", error);
    return NextResponse.json({ error: "Webhook handler failed" }, { status: 500 });
  }
}
