import { NextRequest, NextResponse } from "next/server";
import { auth, clerkClient } from "@clerk/nextjs/server";
import prisma from "@/lib/prisma";
import { extractStorageKey, supabaseAdmin } from "@/lib/supabase";

type RequestedFile = "wav" | "mp3" | "stems" | "agreement";

function parseRequestedFile(raw: string | null): RequestedFile {
  if (raw === "mp3") return "mp3";
  if (raw === "stems") return "stems";
  if (raw === "agreement") return "agreement";
  return "wav";
}

export async function GET(
  req: NextRequest,
  props: { params: Promise<{ ref: string }> }
) {
  const params = await props.params;
  try {
    const { ref } = params;
    const requestedFile = parseRequestedFile(req.nextUrl.searchParams.get("file"));

    if (!ref) {
      return NextResponse.json({ error: "Order reference is required." }, { status: 400 });
    }

    // 1. Fetch the order
    const order = await prisma.order.findUnique({
      where: { reference: ref },
      include: {
        beat: true,
        customer: true,
      },
    });

    if (!order) {
      return NextResponse.json({ error: "Order not found." }, { status: 404 });
    }

    // Check if the caller is the authenticated owner (grants permanent re-download access)
    const { userId } = await auth();
    let isAuthenticatedOwner = Boolean(
      userId && order.customer.clerkId && order.customer.clerkId === userId
    );

    if (userId && !isAuthenticatedOwner && !order.customer.clerkId) {
      try {
        const client = await clerkClient();
        const clerkUser = await client.users.getUser(userId);
        const primaryEmail = clerkUser.primaryEmailAddress?.emailAddress?.toLowerCase();
        if (primaryEmail && primaryEmail === order.customer.email.toLowerCase()) {
          await prisma.customer.update({
            where: { id: order.customer.id },
            data: { clerkId: userId },
          });
          isAuthenticatedOwner = true;
        }
      } catch (clerkErr) {
        console.error("Clerk lookup failed during download auth check:", clerkErr);
      }
    }

    const safeTitle = order.beat.title.replace(/[^a-zA-Z0-9.-]/g, "_");
    const isAgreement = requestedFile === "agreement";

    // 2. Enforce license & availability rules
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

    if (requestedFile === "mp3" && !order.beat.cleanMp3Url) {
      return NextResponse.json(
        { error: "No untagged MP3 is available for this beat." },
        { status: 404 }
      );
    }

    if (isAgreement && !order.agreementUrl) {
      return NextResponse.json(
        { error: "No license agreement PDF is attached to this order." },
        { status: 404 }
      );
    }

    // 3. Enforce 48hr expiry and 3-attempt limit on guest/unauthenticated audio downloads
    // Authenticated owners and agreement PDFs have permanent access
    if (!isAgreement && !isAuthenticatedOwner) {
      const isExpired = new Date(order.linkExpiresAt) < new Date();
      if (isExpired) {
        return NextResponse.json(
          { error: "Download link has expired. The link is valid for 48 hours only." },
          { status: 410 }
        );
      }

      if (order.downloadAttempts >= 3) {
        return NextResponse.json(
          { error: "Download limit reached. You have already downloaded this order 3 times." },
          { status: 403 }
        );
      }
    }

    // 4. Resolve bucket, key, and download filename
    let bucket: string;
    let sourceUrl: string;
    let downloadName: string;

    if (requestedFile === "stems") {
      bucket = "stems";
      sourceUrl = order.beat.stemsUrl!;
      downloadName = `${safeTitle}_Stems.zip`;
    } else if (requestedFile === "mp3") {
      bucket = "clean-mp3s";
      sourceUrl = order.beat.cleanMp3Url!;
      downloadName = `${safeTitle}.mp3`;
    } else if (isAgreement) {
      bucket = "license-agreements";
      sourceUrl = order.agreementUrl!;
      const label = order.licenseType === "EXCLUSIVE" ? "Exclusive" : "Non-Exclusive";
      downloadName = `${safeTitle}_${label}_Agreement.pdf`;
    } else {
      bucket = "clean-wavs";
      sourceUrl = order.beat.wavUrl;
      downloadName = `${safeTitle}.wav`;
    }

    const fileKey = extractStorageKey(sourceUrl, bucket);

    // 5. Generate Private Signed URL from Supabase Storage (5 min expiry)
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
        { error: `Failed to locate requested file in storage (${bucket}).` },
        { status: 500 }
      );
    }

    // 6. Increment download attempts count for guest audio downloads only
    if (!isAgreement && !isAuthenticatedOwner) {
      await prisma.order.update({
        where: { id: order.id },
        data: {
          downloadAttempts: { increment: 1 },
        },
      });
    }

    return NextResponse.redirect(data.signedUrl);
  } catch (error) {
    console.error("Error retrieving download link:", error);
    return NextResponse.json(
      { error: "Internal server error during download process." },
      { status: 500 }
    );
  }
}
