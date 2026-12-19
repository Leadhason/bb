import { NextResponse } from "next/server";
import { getLicenseTemplates } from "@/lib/licenses";

export const dynamic = "force-dynamic";

export async function GET() {
  try {
    const templates = await getLicenseTemplates();
    return NextResponse.json({ templates });
  } catch (error) {
    console.error("Error fetching license templates:", error);
    return NextResponse.json(
      { error: "Failed to load license templates." },
      { status: 500 }
    );
  }
}
