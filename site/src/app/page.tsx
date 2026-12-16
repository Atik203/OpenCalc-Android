import { Credits } from "@/components/Credits";
import { FeatureTour } from "@/components/FeatureTour";
import { Features } from "@/components/Features";
import { Footer } from "@/components/Footer";
import { Header } from "@/components/Header";
import { Hero } from "@/components/Hero";
import { Improved } from "@/components/Improved";
import { Install } from "@/components/Install";
import { ReleaseProvider } from "@/components/ReleaseProvider";
import { Screens } from "@/components/Screens";
import { WebApp } from "@/components/WebApp";

export default function HomePage() {
  const initialYear = new Date().getFullYear();

  return (
    <ReleaseProvider>
      <Header />
      <main id="top">
        <Hero />
        <Screens />
        <FeatureTour />
        <Features />
        <Improved />
        <WebApp />
        <Install />
        <Credits />
      </main>
      <Footer initialYear={initialYear} />
    </ReleaseProvider>
  );
}
