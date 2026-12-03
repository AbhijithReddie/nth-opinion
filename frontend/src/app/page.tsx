import { Footer } from "@/components/Footer";
import { HomeHero } from "@/components/home/HomeHero";
import { HowNthOpinionWorks } from "@/components/home/HowNthOpinionWorks";
import { RoomGrid } from "@/components/home/RoomGrid";

/** Home: hero, the room grid and how it works. Title/description come from the root layout. */
export default function Home() {
  return (
    <>
      <main id="main" className="relative mx-auto w-full max-w-6xl flex-1 px-4 sm:px-6">
        <HomeHero />
        <RoomGrid />
        <HowNthOpinionWorks />
      </main>
      <Footer />
    </>
  );
}
