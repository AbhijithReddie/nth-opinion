/**
 * The fact-checker's notes (backend factcheck.py), shown before the verdict.
 * Each line starts with ✓, ✗ or ?, so the mark gets its own colour.
 * Only appears when the backend has a Tavily key and found something to check.
 */
export function FactCheckCard({ notes }: { notes: string }) {
  const lines = notes.split("\n").map((l) => l.trim()).filter(Boolean);

  function markColour(line: string) {
    if (line.startsWith("✓")) return "text-pro-deep";
    if (line.startsWith("✗")) return "text-con-deep";
    return "text-muted";
  }

  return (
    <section
      aria-labelledby="fact-check-title"
      className="animate-fade-up rounded-3xl border border-line bg-surface px-5 py-4 shadow-soft sm:px-8 sm:py-5"
    >
      <h2 id="fact-check-title" className="font-display text-lg font-semibold">
        Fact check
      </h2>
      <p className="font-mono text-[11px] tracking-wider text-faint uppercase">Key claims, checked with a web search</p>
      <ul className="mt-3 space-y-2 text-[15px] leading-6 text-ink">
        {lines.map((line) => (
          <li key={line} className="flex gap-2">
            <span aria-hidden className={`font-semibold ${markColour(line)}`}>
              {line[0]}
            </span>
            <span>{line.slice(1).trim()}</span>
          </li>
        ))}
      </ul>
    </section>
  );
}
