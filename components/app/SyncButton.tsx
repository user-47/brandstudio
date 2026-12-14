"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { useBrand } from "@/components/studio/BrandContext";

/** Pulls the kit, logo and photos from the brand's source, then reloads the page's data. */
export function SyncButton({ brandId }: { brandId: string }) {
  const router = useRouter();
  const { refreshMedia } = useBrand();
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState("");

  async function sync() {
    setBusy(true);
    setNote("");
    const r = await fetch(`/api/brands/${brandId}/sync`, { method: "POST" });
    const j = await r.json().catch(() => ({}));
    setBusy(false);
    if (!r.ok) {
      setNote(j.error ?? "Couldn't sync.");
      return;
    }
    setNote(`Synced: revision ${j.kit.revision}.`);
    await refreshMedia();
    router.refresh();
  }

  return (
    <div className="flex items-center gap-3">
      {note && (
        <span className="text-[0.82rem] text-stone" aria-live="polite">
          {note}
        </span>
      )}
      <button type="button" className="btn btn-outline btn-sm" onClick={sync} disabled={busy}>
        {busy ? "Syncing…" : "Sync from source"}
      </button>
    </div>
  );
}
