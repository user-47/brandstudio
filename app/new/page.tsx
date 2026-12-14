import Link from "next/link";
import { NewBrand } from "@/components/app/NewBrand";

export const metadata = { title: "New brand" };

export default function Page() {
  return (
    <main id="main" className="mx-auto max-w-3xl px-5 py-12 sm:px-8">
      <Link href="/" className="text-sm text-stone hover:text-ink">
        ← Brands
      </Link>
      <h1 className="display mt-4 text-3xl md:text-4xl">New brand</h1>
      <p className="mt-2 max-w-2xl text-ink/70">
        Brand Studio reads the website (and the repo, if you add one), then writes a Brand kit: what they do, who for, how they sound, content pillars, colours, fonts and logo. You review it before making anything.
      </p>
      <NewBrand />
    </main>
  );
}
