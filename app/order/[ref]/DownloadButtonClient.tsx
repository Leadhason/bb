"use client";

import React, { useState } from "react";
import { Download, FileArchive, FileAudio, FileText, Loader2 } from "lucide-react";
import { useRouter } from "next/navigation";

export type DownloadFileType = "wav" | "mp3" | "stems" | "agreement";

interface DownloadButtonClientProps {
  orderRef: string;
  isEnabled: boolean;
  fileType?: DownloadFileType;
}

const FILE_META: Record<
  DownloadFileType,
  { label: string; loadingLabel: string; primary: boolean }
> = {
  wav: {
    label: "Download WAV Master",
    loadingLabel: "Requesting master WAV...",
    primary: true,
  },
  mp3: {
    label: "Download Clean MP3",
    loadingLabel: "Requesting clean MP3...",
    primary: false,
  },
  stems: {
    label: "Download Stems (ZIP)",
    loadingLabel: "Requesting stems archive...",
    primary: false,
  },
  agreement: {
    label: "Download License Agreement (PDF)",
    loadingLabel: "Requesting agreement PDF...",
    primary: false,
  },
};

export default function DownloadButtonClient({
  orderRef,
  isEnabled,
  fileType = "wav",
}: DownloadButtonClientProps) {
  const [loading, setLoading] = useState(false);
  const router = useRouter();
  const meta = FILE_META[fileType];

  const handleDownload = () => {
    if (!isEnabled || loading) return;
    setLoading(true);

    try {
      const query = fileType === "wav" ? "" : `?file=${fileType}`;
      window.location.href = `/api/orders/${orderRef}/download${query}`;

      setTimeout(() => {
        router.refresh();
        setLoading(false);
      }, 3000);
    } catch (error) {
      console.error("Download failed to initiate:", error);
      setLoading(false);
    }
  };

  const Icon =
    fileType === "stems"
      ? FileArchive
      : fileType === "mp3"
      ? FileAudio
      : fileType === "agreement"
      ? FileText
      : Download;

  return (
    <button
      onClick={handleDownload}
      disabled={!isEnabled || loading}
      className={`${
        meta.primary ? "btn-primary" : "btn-secondary"
      } h-12 w-full max-w-[360px] flex items-center justify-center gap-2.5 text-[12px] uppercase font-syne font-medium transition-transform active:scale-98 disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer`}
    >
      {loading ? (
        <>
          <Loader2
            className={`w-4 h-4 animate-spin ${meta.primary ? "text-accent-fg" : "text-text-primary"}`}
          />
          {meta.loadingLabel}
        </>
      ) : (
        <>
          <Icon className={`w-4.5 h-4.5 ${meta.primary ? "text-accent-fg" : ""}`} />
          {meta.label}
        </>
      )}
    </button>
  );
}
