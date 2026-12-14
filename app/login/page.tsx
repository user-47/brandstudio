export const metadata = { title: "Sign in" };

const MESSAGES: Record<string, string> = {
  "1": "That password isn't right.",
  setup: "Brand Studio isn't set up yet: add STUDIO_PASSWORD and STUDIO_SESSION_SECRET to .env.local (see README).",
};

export default async function LoginPage({ searchParams }: { searchParams: Promise<{ error?: string; next?: string }> }) {
  const { error, next } = await searchParams;
  return (
    <main id="main" className="grid min-h-screen place-items-center px-5 py-16">
      <div className="w-full max-w-sm rounded-sheet bg-espresso p-8 text-white shadow-soft">
        <p className="eyebrow text-champagne">Brand Studio</p>
        <h1 className="display mt-3 text-2xl">Sign in</h1>
        <p className="mt-1 text-sm text-white/70">On-brand social content for every client.</p>
        {error && MESSAGES[error] && (
          <p role="alert" className="mt-6 rounded-xl bg-white/10 px-4 py-3 text-sm text-champagne">
            {MESSAGES[error]}
          </p>
        )}
        <form method="post" action="/api/login" className="mt-6 space-y-4">
          <input type="hidden" name="next" value={next ?? "/"} />
          <label className="block space-y-1.5">
            <span className="text-[0.8rem] text-white/80">Password</span>
            <input name="password" type="password" autoComplete="current-password" required autoFocus className="field-pill" />
          </label>
          <button className="btn btn-gloss btn-lg mt-2 w-full">Sign in</button>
        </form>
      </div>
    </main>
  );
}
