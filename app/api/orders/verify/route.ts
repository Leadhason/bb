import { NextRequest, NextResponse } from "next/server";
import prisma from "@/lib/prisma";
import { verifyPaystackTransaction } from "@/lib/paystack";
import { fulfillPaystackOrder, getAppUrl, parsePaystackMetadata } from "@/lib/orders";

export async function GET(req: NextRequest) {
  try {
    const reference = req.nextUrl.searchParams.get("reference")?.trim();

    if (!reference) {
      return NextResponse.json({ error: "Reference parameter is required." }, { status: 400 });
    }

    // 1. Check if the webhook already created the order
    const existingOrder = await prisma.order.findFirst({
      where: {
        OR: [
          { paystackReference: reference },
          { paystackReference: { startsWith: `${reference}-` } },
        ],
      },
    });

    if (existingOrder) {
      return NextResponse.json({
        success: true,
        orderRef: existingOrder.reference,
      });
    }

    // 2. Fallback: verify directly with Paystack (handles local dev & delayed webhooks)
    let transaction;
    try {
      transaction = await verifyPaystackTransaction(reference);
    } catch (verifyError: any) {
      const msg = verifyError?.message || "Unable to verify Paystack transaction.";
      console.error("Paystack verify API error:", msg);

      // Stop polling immediately if Paystack reports the transaction does not exist
      if (msg.toLowerCase().includes("not found") || msg.toLowerCase().includes("invalid")) {
        return NextResponse.json(
          { success: false, failed: true, message: msg },
          { status: 404 }
        );
      }

      return NextResponse.json(
        { success: false, message: "Order is still processing. Please wait..." },
        { status: 202 }
      );
    }

    if (transaction.status === "success") {
      const metadata = parsePaystackMetadata(transaction.metadata);

      if (!metadata) {
        return NextResponse.json(
          { success: false, failed: true, message: "Transaction metadata is incomplete." },
          { status: 400 }
        );
      }

      const result = await fulfillPaystackOrder({
        reference: transaction.reference,
        amount: transaction.amount,
        metadata,
        appUrl: getAppUrl(req.headers),
      });

      if (result.firstOrderRef) {
        return NextResponse.json({
          success: true,
          orderRef: result.firstOrderRef,
        });
      }
    }

    if (transaction.status === "failed" || transaction.status === "abandoned") {
      return NextResponse.json({
        success: false,
        failed: true,
        message: transaction.gateway_response || `Payment ${transaction.status}.`,
      });
    }

    return NextResponse.json(
      {
        success: false,
        message: "Order is still processing. Please wait...",
      },
      { status: 202 }
    );
  } catch (error) {
    console.error("Error verifying order:", error);
    return NextResponse.json(
      { error: "Internal server error during order verification." },
      { status: 500 }
    );
  }
}
