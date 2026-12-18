import React from "react";
import prisma from "../../../../lib/prisma";
import { notFound } from "next/navigation";
import BeatEditForm from "./BeatEditForm";
import { Breadcrumb } from "@/components/Breadcrumb";

interface PageProps {
  params: Promise<{ id: string }>;
}

export default async function EditBeatPage({ params }: PageProps) {
  const { id } = await params;

  // Authorization is handled by layout middleware


  const beat = await prisma.beat.findUnique({
    where: { id },
  });

  if (!beat) {
    notFound();
  }

  const serializedBeat = {
    ...beat,
    nonExclusivePrice: Number(beat.nonExclusivePrice),
    exclusivePrice: Number(beat.exclusivePrice),
    createdAt: beat.createdAt.toISOString(),
  };

  return (
    <div className="max-w-3xl mx-auto space-y-6">
      <Breadcrumb items={[
        { label: "Admin", href: "/admin" },
        { label: "Beats", href: "/admin/beats" },
        { label: beat.title },
      ]} />

      <div>
        <h1 className="font-syne text-3xl font-bold text-text-primary">Edit Beat</h1>
        <p className="font-mono text-sm text-text-muted mt-2">{beat.title}</p>
      </div>

      <BeatEditForm beat={serializedBeat} />
    </div>
  );
}
