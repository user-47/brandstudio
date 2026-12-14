"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useBrand } from "@/components/studio/BrandContext";
import { Icon, type IconName } from "@/components/studio/icons";

/** Paths inside a brand (/b/<id>…). */
export const STUDIO_NAV: { href: string; label: string; icon: IconName }[] = [
  { href: "", label: "Overview", icon: "overview" },
  { href: "/kit", label: "Brand kit", icon: "kit" },
  { href: "/ideas", label: "Idea engine", icon: "ideas" },
  { href: "/carousel", label: "Carousels", icon: "carousel" },
  { href: "/thumbnails", label: "Thumbnails", icon: "thumbnail" },
  { href: "/giveaway", label: "Giveaway cards", icon: "giveaway" },
  { href: "/questions", label: "Question cards", icon: "question" },
  { href: "/inspiration", label: "Inspiration", icon: "inspiration" },
  { href: "/library", label: "Media library", icon: "library" },
];

/**
 * A label that becomes a hover/focus tooltip when the menu is collapsed. It stays in the
 * accessibility tree either way, so it's still the link's name.
 */
export function RailLabel({ collapsed, children }: { collapsed: boolean; children: React.ReactNode }) {
  return collapsed ? (
    <span className="pointer-events-none absolute left-full top-1/2 z-50 ml-3 -translate-y-1/2 whitespace-nowrap rounded-lg bg-espresso px-2.5 py-1.5 text-[0.78rem] font-medium text-white opacity-0 shadow-lg ring-1 ring-white/10 transition-opacity group-hover:opacity-100 group-focus-visible:opacity-100">
      {children}
    </span>
  ) : (
    <span>{children}</span>
  );
}

export function StudioNav({ vertical = false, collapsed = false }: { vertical?: boolean; collapsed?: boolean }) {
  const pathname = usePathname();
  const base = `/b/${useBrand().brand.id}`;
  return (
    <nav aria-label="Studio">
      <ul className={vertical ? "space-y-1" : "no-scrollbar flex gap-1 overflow-x-auto"}>
        {STUDIO_NAV.map((n) => {
          const href = base + n.href;
          const active = n.href === "" ? pathname === base : pathname.startsWith(href);
          return (
            <li key={n.label} className="shrink-0">
              <Link
                href={href}
                aria-current={active ? "page" : undefined}
                className={`group relative flex items-center whitespace-nowrap rounded-xl text-[0.88rem] font-medium transition-colors ${
                  vertical ? (collapsed ? "h-11 w-11 justify-center" : "gap-3 px-4 py-2.5") : "px-4 py-2.5"
                } ${active ? "bg-white/15 text-white ring-1 ring-white/15" : "text-white/80 hover:bg-white/10 hover:text-white"}`}
              >
                {vertical && <Icon name={n.icon} className="h-[1.15rem] w-[1.15rem] shrink-0 opacity-90" />}
                {vertical ? <RailLabel collapsed={collapsed}>{n.label}</RailLabel> : n.label}
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
