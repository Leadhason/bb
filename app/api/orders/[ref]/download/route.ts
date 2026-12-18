import { NextRequest, NextResponse } from "next/server";
import prisma from "@/lib/prisma";
import { extractStorageKey, supabaseAdmin } from "@/lib/supabase";

export async function GET(
  req: NextRequest,
  props: { params: Promise<{ ref: string }> }
) {
  const params = await props.params;
  try {
    const { ref } = params;
    const requestedFile = req.nextUrl.searchParams.get("file") === "stems" ? "stems" : "wav";

    if (!ref) {
      return NextResponse.json({ error: "Order reference is required." }, { status: 400 });
    }

    // 1. Fetch the order
    const order = await prisma.order.findUnique({
      where: { reference: ref },
      include: {
        beat: true,
      },
    });

    if (!order) {
      return NextResponse.json({ error: "Order not found." }, { status: 404 });
    }

    // 2. Enforce license & availability rules for stems
    if (requestedFile === "stems") {
      if (order.licenseType !== "EXCLUSIVE") {
        return NextResponse.json(
          { error: "Stems are only included with Exclusive licenses." },
          { status: 403 }
        );
      }
      if (!order.beat.stemsUrl) {
        return NextResponse.json(
          { error: "No stems archive is available for this beat." },
          { status: 404 }
        );
      }
    }

    // 3. Validate link expiry (48 hours)
    const isExpired = new Date(order.linkExpiresAt) < new Date();
    if (isExpired) {
      return NextResponse.json(
        { error: "Download link has expired. The link is valid for 48 hours only." },
        { status: 410 }
      );
    }

    // 4. Validate download attempts (maximum 3)
    if (order.downloadAttempts >= 3) {
      return NextResponse.json(
        { error: "Download limit reached. You have already downloaded this order 3 times." },
        { status: 403 }
      );
    }

    // 5. Resolve bucket, key, and download filename
    const safeTitle = order.beat.title.replace(/[^a-zA-Z0-9.-]/g, "_");
    const bucket = requestedFile === "stems" ? "stems" : "clean-wavs";
    const sourceUrl = requestedFile === "stems" ? order.beat.stemsUrl! : order.beat.wavUrl;
    const fileKey = extractStorageKey(sourceUrl, bucket);
    const downloadName = requestedFile === "stems" ? `${safeTitle}_Stems.zip` : `${safeTitle}.wav`;

    // 6. Generate Private Signed URL from Supabase Storage (5 min expiry)
    if (!supabaseAdmin) {
      console.error("SUPABASE_SERVICE_ROLE_KEY is not configured on the server.");
      return NextResponse.json(
        { error: "Internal server error: File storage client not initialized." },
        { status: 500 }
      );
    }

    const { data, error } = await supabaseAdmin.storage
      .from(bucket)
      .createSignedUrl(fileKey, 300, {
        download: downloadName,
      });

    if (error || !data?.signedUrl) {
      console.error("Supabase Storage signed URL generation failed:", error);
      return NextResponse.json(
        {
          error:
            requestedFile === "stems"
              ? "Failed to locate the stems archive in storage."
              : "Failed to locate the master WAV file in storage.",
        },
        { status: 500 }
      );
    }

    // 7. Increment download attempts count in database
    await prisma.order.update({
      where: { id: order.id },
      data: {
        downloadAttempts: { increment: 1 },
      },
    });

    // 8. Redirect user directly to the signed URL to trigger download
    return NextResponse.redirect(data.signedUrl);
  } catch (error) {
    console.error("Error retrieving download link:", error);
    return NextResponse.json(
      { error: "Internal server error during download process." },
      { status: 500 }
    );
  }
}
