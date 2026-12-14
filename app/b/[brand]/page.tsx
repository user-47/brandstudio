import Link from "next/link";
import { notFound } from "next/navigation";
import { loadKit } from "@/lib/brand/source";
import { listMedia } from "@/lib/brand/store";
import { themeFromKit } from "@/lib/brand/theme";

export const metadata = { title: "Overview" };

const TOOLS = [
  { href: "/ideas", title: "Idea engine", body: "A rough idea in, platform-native content out: hooks, carousel, caption, Reel, LinkedIn and more, in the brand's voice." },
  { href: "/carousel", title: "Carousels", body: "Cover, tips, Q&A, giveaway and end slides in the brand's colours, fonts and logo. PNG or MP4." },
  { href: "/thumbnails", title: "Thumbnails", body: "Photo + title + logo for YouTube, Instagram, Stories and Pinterest from one design." },
  { href: "/questions", title: "Question cards", body: "Ask me anything, this or that, polls and answer slides." },
  { href: "/giveaway", title: "Giveaway cards", body: "Prize, entry steps, end date and the fine print." },
];

export default async function Overview({ params }: { params: Promise<{ brand: string }> }) {
  const { brand } = await params;
  const kit = await loadKit(brand);
  if (!kit) notFound();
  const media = await listMedia(brand);
  const t = themeFromKit(kit);
  const base = `/b/${kit.id}`;
  const review = kit.notes.filter((n) => n.confidence !== "high");

  return (
    <div className="max-w-6xl">
      <p className="eyebrow text-bronze">{kit.status === "approved" ? "Approved kit" : "Draft kit"}</p>
      <h1 className="display mt-2 text-3xl md:text-4xl">{kit.name}</h1>
      <p className="mt-2 max-w-2xl text-ink/70">{kit.identity.oneLiner}</p>

      {kit.status !== "approved" && (
        <div className="mt-6 flex flex-wrap items-center justify-between gap-4 rounded-sheet bg-champagne/20 px-6 py-4 ring-1 ring-champagne/50">
          <p className="text-[0.9rem]">
            <strong>Review the Brand kit before you publish anything made with it.</strong> {review.length ? `${review.length} point${review.length === 1 ? "" : "s"} need a human check.` : ""}
          </p>
          <Link href={`${base}/kit`} className="btn btn-gloss btn-sm">
            Review the kit
          </Link>
        </div>
      )}

      <ul className="mt-10 grid gap-5 sm:grid-cols-2 xl:grid-cols-3">
        {TOOLS.map((tool) => (
          <li key={tool.href}>
            <Link href={base + tool.href} className="group block h-full overflow-hidden rounded-sheet bg-white shadow-card ring-1 ring-rule transition-shadow hover:shadow-soft">
              <div className="h-2" style={{ background: `linear-gradient(90deg, ${t.colors.dark}, ${t.colors.accent})` }} />
              <div className="p-6">
                <p className="display text-xl">{tool.title}</p>
                <p className="mt-2 text-[0.88rem] leading-relaxed text-ink/70">{tool.body}</p>
              </div>
            </Link>
          </li>
        ))}
      </ul>

      <section className="mt-12 grid gap-6 lg:grid-cols-2">
        <div className="rounded-sheet bg-white/70 p-6 ring-1 ring-rule">
          <div className="flex items-center justify-between">
            <h2 className="display text-lg">The kit at a glance</h2>
            <a href={`/api/brands/${kit.id}/bible`} className="text-link text-sm">
              Download brand bible (.md)
            </a>
          </div>
          <div className="mt-4 flex h-10 overflow-hidden rounded-xl ring-1 ring-rule">
            {kit.visual.palette.map((p) => (
              <span key={p.hex + p.role} className="flex-1" style={{ background: p.hex }} title={`${p.name} ${p.hex} (${p.role})`} />
            ))}
          </div>
          <dl className="mt-4 grid grid-cols-[7rem_1fr] gap-y-2 text-[0.88rem]">
            <dt className="text-stone">Voice</dt>
            <dd>{kit.voice.summary}</dd>
            <dt className="text-stone">Fonts</dt>
            <dd>
              {kit.visual.display.family} / {kit.visual.body.family}
            </dd>
            <dt className="text-stone">Pillars</dt>
            <dd>{kit.pillars.map((p) => p.title).join(" · ")}</dd>
            <dt className="text-stone">Platforms</dt>
            <dd>{kit.platforms.join(", ") || "Not set"}</dd>
          </dl>
        </div>
        <div className="rounded-sheet bg-white/70 p-6 ring-1 ring-rule">
          <div className="flex items-center justify-between">
            <h2 className="display text-lg">Media library</h2>
            <Link href={`${base}/library`} className="text-link text-sm">
              Manage →
            </Link>
          </div>
          <p className="mt-1 text-sm text-ink/70">{media.length} photo{media.length === 1 ? "" : "s"} from the site and uploads.</p>
          <ul className="mt-4 grid grid-cols-5 gap-2">
            {media.slice(0, 10).map((m) => (
              <li key={m.src} className="relative aspect-square overflow-hidden rounded-xl bg-taupe/40">
                {/* eslint-disable-next-line @next/next/no-img-element -- private brand file */}
                <img src={m.src} alt={m.name} loading="lazy" className="absolute inset-0 h-full w-full object-cover" />
              </li>
            ))}
          </ul>
        </div>
      </section>
    </div>
  );
}
