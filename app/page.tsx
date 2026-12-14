import Link from "next/link";
import { listBrands } from "@/lib/brand/store";
import { themeFromKit } from "@/lib/brand/theme";

export const dynamic = "force-dynamic";

export default async function Brands() {
  const brands = await listBrands();
  return (
    <main id="main" className="mx-auto max-w-6xl px-5 py-12 sm:px-8">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="eyebrow text-bronze">Brand Studio</p>
          <h1 className="display mt-2 text-3xl md:text-4xl">Brands</h1>
          <p className="mt-2 max-w-xl text-ink/70">Each brand gets its own kit (voice, pillars, colours, fonts, logo) built from its website, and a studio that creates content in it.</p>
        </div>
        <div className="flex items-center gap-3">
          <form method="post" action="/api/logout">
            <button className="text-[0.82rem] text-stone underline underline-offset-4">Sign out</button>
          </form>
          <Link href="/new" className="btn btn-gloss">
            + New brand
          </Link>
        </div>
      </div>

      {brands.length === 0 ? (
        <div className="mt-12 rounded-sheet bg-white/70 p-10 text-center ring-1 ring-rule">
          <h2 className="display text-xl">No brands yet</h2>
          <p className="mx-auto mt-2 max-w-md text-sm text-ink/70">Start from a website address. Add the site&rsquo;s GitHub repo too if there is one: exact colours, fonts and logo files make a better kit.</p>
          <Link href="/new" className="btn btn-gloss mt-6">
            Add the first brand
          </Link>
        </div>
      ) : (
        <ul className="mt-10 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
          {brands.map((k) => {
            const c = themeFromKit(k).colors;
            return (
              <li key={k.id}>
                <Link href={`/b/${k.id}`} className="group block overflow-hidden rounded-sheet bg-white shadow-card ring-1 ring-rule transition-shadow hover:shadow-soft">
                  <div className="flex h-28 items-center justify-center px-8" style={{ background: c.page }}>
                    {k.logo ? (
                      // eslint-disable-next-line @next/next/no-img-element -- private brand file
                      <img src={k.logo.src} alt={`${k.name} logo`} className="max-h-16 max-w-full object-contain" />
                    ) : (
                      <span className="text-2xl font-bold" style={{ color: c.dark }}>
                        {k.name}
                      </span>
                    )}
                  </div>
                  <div className="flex h-2">
                    {k.visual.palette.map((p) => (
                      <span key={p.hex + p.role} className="flex-1" style={{ background: p.hex }} />
                    ))}
                  </div>
                  <div className="p-5">
                    <div className="flex items-center justify-between gap-3">
                      <p className="display text-lg">{k.name}</p>
                      <span className={`rounded-full px-2.5 py-0.5 text-[0.7rem] font-medium ${k.status === "approved" ? "bg-ok/10 text-ok" : "bg-champagne/25 text-bronze"}`}>{k.status === "approved" ? "Approved" : "Draft kit"}</span>
                    </div>
                    <p className="mt-1 line-clamp-2 text-sm text-ink/70">{k.identity.oneLiner}</p>
                    <p className="mt-3 truncate text-[0.75rem] text-stone">{k.sources.website?.replace(/^https?:\/\//, "") ?? k.sources.repo}</p>
                  </div>
                </Link>
              </li>
            );
          })}
        </ul>
      )}
    </main>
  );
}
