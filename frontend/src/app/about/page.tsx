import type { Metadata } from "next";
import { LogoMark } from "@/components/brand/LogoMark";
import { Wordmark } from "@/components/brand/Wordmark";
import { Footer } from "@/components/Footer";
import { HeartIcon } from "@/components/icons";
import { ButtonLink } from "@/components/ui/Button";
import { SectionHeading } from "@/components/ui/SectionHeading";
import { DISCLAIMER, SITE_EXPLAINER, SITE_NAME, SITE_TAGLINE } from "@/config/site";

export const metadata: Metadata = {
  title: "About",
  description: "What Nth Opinion is, what you can do in each room, and how your privacy and safety are looked after.",
  openGraph: { title: `About · ${SITE_NAME}`, url: "/about" },
};

/** About: what Nth Opinion is, what you can do with it, how it keeps you safe, and the disclaimer. */
export default function AboutPage() {
  return (
    <>
      <main id="main" className="mx-auto w-full max-w-5xl flex-1 space-y-16 px-4 py-14 sm:px-6 sm:py-20">
        <section className="animate-fade-up text-center">
          <LogoMark className="mx-auto size-16" />
          <h1 className="mt-5 font-display text-4xl font-semibold tracking-tight sm:text-5xl">
            About <Wordmark />
          </h1>
          <p className="mt-2 font-display text-xl text-primary-deep italic">{SITE_TAGLINE}</p>
          <p className="mt-1 text-base text-muted">{SITE_EXPLAINER}</p>
          <div className="mx-auto mt-6 max-w-2xl space-y-4 text-left text-base leading-relaxed text-muted sm:text-lg">
            <p>
              Most AI chat gives you one careful answer. Real advice rarely works like that. You ask your friends, and
              one roasts you, one hypes you up, one points out the risk you were ignoring.
            </p>
            <p>
              Nth Opinion brings that to you. Why stop at a second opinion? Every room puts several AI friends with
              different personalities around your problem: friends in a group chat, debaters in front of a judge,
              investors grilling your pitch, a panel roasting your resume, interviewers testing you, future versions of
              you, and a study group that quizzes you.
            </p>
          </div>
        </section>

        <section aria-labelledby="features-title" className="space-y-8">
          <SectionHeading id="features-title" eyebrow="What you can do" title="Made for real conversations" />
          <div className="grid gap-4 sm:grid-cols-2">
            <Explainer title="Build your own friend">
              On the My Friends page, describe a type of person (a strict but caring dad, a calm mentor) and get an AI
              friend with their own personality and avatar, saved in your browser. Real people can&apos;t be built.
            </Explainer>
            <Explainer title="Invite a guest">
              Bring a friend from another room, or one of your own, into any room: a friend in the audience at your
              pitch, a coach in your corner at an interview. Guests chip in, but investors still decide and
              interviewers still score.
            </Explainer>
            <Explainer title="Your documents">
              Upload a resume, a job description, a pitch deck or notes in the rooms that use them. The file is read
              once and never stored. Only a short summary is shared with the room.
            </Explainer>
            <Explainer title="PDF reports">
              At the end of every room, download a PDF report with the scores, feedback, checklists and quizzes. It
              never includes your uploaded documents.
            </Explainer>
            <Explainer title="Voice and captions">
              Talk instead of typing with the mic, and have replies read aloud, each friend in their own voice, with
              the words highlighted as they&apos;re spoken.
            </Explainer>
            <Explainer title="Call mode">
              Switch any room to a group video call (the Debate Arena calls it Stage mode), with friends who react and
              talk on screen. Your camera view is optional, only you see it, and it&apos;s never recorded.
            </Explainer>
          </div>
        </section>

        <section aria-labelledby="safety-title" className="space-y-8">
          <SectionHeading id="safety-title" eyebrow="Your safety" title="Honest, but always on your side" />
          <div className="grid gap-4 sm:grid-cols-2">
            <Explainer title="Looked after">
              If you seem to be going through something serious, the jokes stop, everyone becomes gentle, and you&apos;re
              shown a free helpline you can call.
            </Explainer>
            <Explainer title="Private by default">
              You don&apos;t need an account. Without one, your chats stay in your browser. Read the{" "}
              <a href="/privacy" className="text-primary-deep underline underline-offset-4">
                privacy page
              </a>{" "}
              for the details.
            </Explainer>
          </div>
        </section>

        <section aria-labelledby="disclaimer-title" className="rounded-3xl border border-support/30 bg-support-soft p-6 sm:p-8">
          <h2 id="disclaimer-title" className="flex items-center gap-2 font-display text-xl font-semibold text-support">
            <HeartIcon className="size-5" /> Please read
          </h2>
          <p className="mt-3 text-base leading-relaxed text-ink">{DISCLAIMER}</p>
        </section>

        <div className="flex flex-col justify-center gap-3 sm:flex-row">
          <ButtonLink href="/rooms/group-chat" size="lg">
            Start a Group Chat
          </ButtonLink>
          <ButtonLink href="/debate" variant="secondary" size="lg">
            Try the Debate Arena
          </ButtonLink>
        </div>
      </main>
      <Footer />
    </>
  );
}

function Explainer({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <div className="rounded-2xl border border-line bg-surface p-5 shadow-soft">
      <h3 className="font-display text-lg font-semibold">{title}</h3>
      <p className="mt-1.5 text-sm leading-relaxed text-muted">{children}</p>
    </div>
  );
}
