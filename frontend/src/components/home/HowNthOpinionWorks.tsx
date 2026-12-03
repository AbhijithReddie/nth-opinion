import { SectionHeading } from "../ui/SectionHeading";

const STEPS = [
  {
    title: "Pick a room",
    body: "A group chat with friends, a debate, a pitch to investors, a mock interview, a study group and more.",
    color: "var(--color-lavender-deep)",
    tint: "var(--color-lavender-soft)",
  },
  {
    title: "Bring your problem",
    body: "A decision, a crush, a career move, a startup idea. Ask it in English, Hinglish, Tenglish and more.",
    color: "var(--color-sage-deep)",
    tint: "var(--color-sage-soft)",
  },
  {
    title: "Hear different takes",
    body: "Every friend has their own personality, so you get views that actually disagree, react and build on each other.",
    color: "var(--color-terracotta-deep)",
    tint: "var(--color-terracotta-soft)",
  },
  {
    title: "Walk away with an answer",
    body: "Under the banter, everyone gives honest advice. End with a vote, a score or a verdict.",
    color: "var(--color-butter-deep)",
    tint: "var(--color-butter-soft)",
  },
];

/** "How it works": four numbered steps from your problem to the room's answer. */
export function HowNthOpinionWorks() {
  return (
    <section aria-labelledby="how-title" className="py-16 sm:py-20">
      <SectionHeading id="how-title" eyebrow="How it works" title="Not one answer. A room full of opinions.">
        Ask once and hear several honest perspectives, like asking your whole friend group at the same time.
      </SectionHeading>
      <ol className="mt-10 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {STEPS.map((step, i) => (
          <li key={step.title} className="rounded-3xl border border-line bg-surface p-5 shadow-soft">
            <span
              className="grid size-10 place-items-center rounded-2xl font-mono text-sm font-semibold"
              style={{ color: step.color, backgroundColor: step.tint }}
            >
              0{i + 1}
            </span>
            <h3 className="mt-4 font-display text-lg font-semibold">{step.title}</h3>
            <p className="mt-1.5 text-sm leading-relaxed text-muted">{step.body}</p>
          </li>
        ))}
      </ol>
    </section>
  );
}
