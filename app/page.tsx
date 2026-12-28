import Aurora from "@/components/Aurora";
import Nav from "@/components/Nav";
import Hero from "@/components/Hero";
import Problem from "@/components/Problem";
import Solution from "@/components/Solution";
import Demo from "@/components/Demo";
import Data from "@/components/Data";
import Process from "@/components/Process";
import Team from "@/components/Team";
import Footer from "@/components/Footer";

export default function Home() {
  return (
    <>
      <Aurora />
      <Nav />
      <main>
        <Hero />
        <Problem />
        <Solution />
        <Demo />
        <Data />
        <Process />
        <Team />
      </main>
      <Footer />
    </>
  );
}
