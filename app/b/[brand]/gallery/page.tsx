import { notFound } from "next/navigation";
import { Gallery } from "@/components/studio/Gallery";

export const metadata = { title: "Design gallery" };

/** Dev-only: every slide kind and layout in every design style (see components/studio/Gallery.tsx). */
export default function Page() {
  if (process.env.NODE_ENV === "production") notFound();
  return <Gallery />;
}
