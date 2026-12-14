"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { createContext, useContext, useState } from "react";
import { useBrand } from "@/components/studio/BrandContext";
import { Icon } from "@/components/studio/icons";
import { RailLabel, StudioNav } from "@/components/studio/StudioNav";
import { MENU_COOKIE, isEditorPath, type MenuState } from "@/lib/menu";

const MenuContext = createContext({ collapsed: false });
/** Whether the studio menu is collapsed (desktop), so layouts can use the extra room. */
export const useStudioMenu = () => useContext(MenuContext);

export function StudioShell({
  initial,
  children,
}: {
  initial: { editor?: MenuState; other?: MenuState };
  children: React.ReactNode;
}) {
  const { brand } = useBrand();
  const pathname = usePathname();
  const editor = isEditorPath(pathname);
  const [prefs, setPrefs] = useState(initial);
  const state = (editor ? prefs.editor : prefs.other) ?? (editor ? "closed" : "open");
  const collapsed = state === "closed";

  function toggle() {
    const next: MenuState = collapsed ? "open" : "closed";
    const key = editor ? "editor" : "other";
    setPrefs((p) => ({ ...p, [key]: next }));
    document.cookie = `${MENU_COOKIE[key]}=${next}; path=/; max-age=31536000; samesite=lax`;
  }

  const signOut = (
    <form method="post" action="/api/logout">
      <button className="text-[0.8rem] text-white/70 underline underline-offset-4 hover:text-white">Sign out</button>
    </form>
  );
  const railItem = "group relative flex h-11 w-11 items-center justify-center rounded-xl text-white/75 hover:bg-white/10 hover:text-white";

  return (
    <MenuContext.Provider value={{ collapsed }}>
      <div className={`lg:grid lg:min-h-screen lg:transition-[grid-template-columns] lg:duration-200 ${collapsed ? "lg:grid-cols-[84px_minmax(0,1fr)]" : "lg:grid-cols-[248px_minmax(0,1fr)]"}`}>
        <aside className={`bg-espresso text-white lg:sticky lg:top-0 lg:z-40 lg:flex lg:h-screen lg:flex-col lg:rounded-r-panel lg:py-8 ${collapsed ? "lg:items-center lg:px-0" : "lg:px-5"}`}>
          <div className={`flex items-center justify-between gap-4 px-5 py-4 lg:py-0 ${collapsed ? "lg:flex-col lg:px-0" : "lg:px-3"}`}>
            <Link href={`/b/${brand.id}`} className="flex min-w-0 items-center gap-3" aria-label={collapsed ? `${brand.name} overview` : undefined}>
              <BrandMark collapsed={collapsed} />
              <span className={`min-w-0 ${collapsed ? "lg:hidden" : ""}`}>
                <span className="block truncate font-semibold leading-tight">{brand.name}</span>
                <span className="block text-[0.72rem] text-white/70">Brand Studio</span>
              </span>
            </Link>
            <div className="lg:hidden">{signOut}</div>
            <button
              type="button"
              onClick={toggle}
              aria-expanded={!collapsed}
              aria-label={collapsed ? undefined : "Collapse menu"}
              title={collapsed ? undefined : "Collapse menu"}
              className={`${railItem} hidden lg:flex ${collapsed ? "" : "-mr-2 h-9 w-9"}`}
            >
              <Icon name={collapsed ? "expand" : "collapse"} />
              {collapsed && <RailLabel collapsed>Expand menu</RailLabel>}
            </button>
          </div>
          <div className="px-3 pb-3 lg:mt-10 lg:px-0 lg:pb-0">
            <div className="lg:hidden">
              <StudioNav />
            </div>
            <div className="hidden lg:block">
              <StudioNav vertical collapsed={collapsed} />
            </div>
          </div>
          {collapsed ? (
            <div className="mt-auto hidden flex-col items-center gap-1 lg:flex">
              {!brand.locked && (
                <Link href="/" className={railItem}>
                  <Icon name="overview" />
                  <RailLabel collapsed>All brands</RailLabel>
                </Link>
              )}
              <form method="post" action="/api/logout">
                <button className={railItem}>
                  <Icon name="signout" />
                  <RailLabel collapsed>Sign out</RailLabel>
                </button>
              </form>
            </div>
          ) : (
            <div className="mt-auto hidden space-y-3 px-3 lg:block">
              {!brand.locked && (
                <Link href="/" className="block text-[0.8rem] text-white/70 hover:text-white">
                  ← All brands
                </Link>
              )}
              {brand.site && (
                <a href={`https://${brand.site}`} target="_blank" rel="noopener noreferrer" className="block text-[0.8rem] text-white/70 hover:text-white">
                  {brand.site} ↗
                </a>
              )}
              {signOut}
            </div>
          )}
        </aside>
        <main id="main" className={`min-w-0 px-5 py-8 sm:px-8 ${editor ? "lg:px-8 lg:py-6" : "lg:px-12 lg:py-12"}`}>
          {children}
        </main>
      </div>
    </MenuContext.Provider>
  );
}

/** The brand's colours as a small swatch tile (the logo itself is drawn on canvases, not here). */
function BrandMark({ collapsed }: { collapsed: boolean }) {
  const { brand } = useBrand();
  const c = brand.theme.colors;
  return (
    <span
      aria-hidden
      className={`grid shrink-0 place-items-center rounded-xl font-bold ring-1 ring-white/20 ${collapsed ? "h-11 w-11 text-base" : "h-12 w-12 text-lg"}`}
      style={{ background: `linear-gradient(135deg, ${c.accentMid} 0 50%, ${c.page} 50% 100%)`, color: c.dark }}
    >
      {brand.name.trim().charAt(0).toUpperCase()}
    </span>
  );
}
