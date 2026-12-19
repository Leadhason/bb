"use server";

import prisma from "../../../../lib/prisma";
import { requireProducer } from "../../../../lib/auth";
import { revalidatePath } from "next/cache";

interface UploadBeatInput {
  title: string;
  bpm: number;
  key: string;
  genre: string;
  tags: string[];
  coverUrl: string;
  mp3Url: string;
  cleanMp3Url?: string | null;
  wavUrl: string;
  stemsUrl?: string | null;
  nonExclusiveEnabled: boolean;
  nonExclusivePrice: number;
  nonExclusiveCap: number | null;
  exclusiveEnabled: boolean;
  exclusivePrice: number;
  published: boolean;
}

export async function uploadBeatAction(data: UploadBeatInput) {
  const authResult = await requireProducer();
  if (!authResult.success) {
    return { success: false, error: "Unauthorized" };
  }

  try {
    const {
      title,
      bpm,
      key,
      genre,
      tags,
      coverUrl,
      mp3Url,
      cleanMp3Url,
      wavUrl,
      stemsUrl,
      nonExclusiveEnabled,
      nonExclusivePrice,
      nonExclusiveCap,
      exclusiveEnabled,
      exclusivePrice,
      published,
    } = data;

    // Create the beat in the database
    const beat = await prisma.beat.create({
      data: {
        title,
        bpm,
        key,
        genre,
        tags,
        coverUrl,
        mp3Url,
        cleanMp3Url: cleanMp3Url || null,
        wavUrl,
        stemsUrl: stemsUrl || null,
        nonExclusiveEnabled,
        nonExclusivePrice,
        nonExclusiveCap,
        exclusiveEnabled,
        exclusivePrice,
        published,
      }
    });

    revalidatePath("/");
    revalidatePath("/admin/beats");
    
    return { success: true, beatId: beat.id };

  } catch (error: any) {
    console.error("Error creating beat:", error);
    return { success: false, error: "Database error: Could not create beat." };
  }
}