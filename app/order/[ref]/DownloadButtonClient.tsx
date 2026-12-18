"use client";

import React, { useState } from "react";
import { Download, FileArchive, Loader2 } from "lucide-react";
import { useRouter } from "next/navigation";

interface DownloadButtonClientProps {
  orderRef: string;
  isEnabled: boolean;
  fileType?: "wav" | "stems";
}

export default function DownloadButtonClient({
  orderRef,
  isEnabled,
  fileType = "wav",
}: DownloadButtonClientProps) {
  const [loading, setLoading] = useState(false);
  const router = useRouter();

  const isStems = fileType === "stems";

  const handleDownload = () => {
    if (!isEnabled || loading) return;
    setLoading(true);

    try {
      const query = isStems ? "?file=stems" : "";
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

  return (
    <button
      onClick={handleDownload}
      disabled={!isEnabled || loading}
      className={`${
        isStems ? "btn-secondary" : "btn-primary"
      } h-12 w-full max-w-[360px] flex items-center justify-center gap-2.5 text-[12px] uppercase font-syne font-medium transition-transform active:scale-98 disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer`}
    >
      {loading ? (
        <>
          <Loader2 className={`w-4 h-4 animate-spin ${isStems ? "text-text-primary" : "text-accent-fg"}`} />
          {isStems ? "Requesting stems archive..." : "Requesting master WAV..."}
        </>
      ) : isStems ? (
        <>
          <FileArchive className="w-4.5 h-4.5" />
          Download Stems (ZIP)
        </>
      ) : (
        <>
          <Download className="w-4.5 h-4.5 text-accent-fg" />
          Download WAV Master
        </>
      )}
    </button>
  );
}
