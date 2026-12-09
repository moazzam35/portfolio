import { useCallback, useEffect, useRef, useState } from "react";
import Header from "./components/Header/header";
import Hero from "./components/Hero/hero-section";
import About from "./components/About/About";
import "./App.css";
import Projects from "./components/Projects/projects";
import { AnimatedBeamMultipleOutputDemo } from "./components/AnimatedBeam/animated-beam";
import InfiniteScroll from "./components/Icon-animation/iconscrool";

import Footer from "./components/Contact/contact";

import Skills from "./components/Circle-progress/Skills";
import UseReviews from "./components/Reviews/userreviews";
import Preloader from "./components/preloader/preloader";
import ScrollMarqueeHero from "./components/imagescrool/imagescrool";
import NotFound from "./components/NotFound/not-found";
import AllReviewsPage from "./reviews-page";
import { preloadReviews, trackVisit } from "./lib/reviews-api";
import { cleanupRestoredUrl, currentRoute, onRouteChange } from "./lib/router";
import ScrollLines from "./components/ScrollLineBackground/ScrollLineBackground";
import { SwarmProvider, CursorLayer, SwarmSection } from "./components/AgentSwarm";

function Home() {
  return (
    <SwarmProvider>
      <CursorLayer />
      <ScrollLines>
        <Header />
        <main>
          <div className="relative min-h-screen">
            <Hero />
          </div>
          <About />
          <ScrollMarqueeHero />
          <Projects />
          <AnimatedBeamMultipleOutputDemo />
          <SwarmSection name="tools" id="tech-stack">
            <InfiniteScroll />
          </SwarmSection>
          <SwarmSection name="skills" id="skills">
            <Skills />
          </SwarmSection>
          <UseReviews />
        </main>
        <Footer />
      </ScrollLines>
    </SwarmProvider>
  );
}

function App() {
  const [route, setRoute] = useState(() => {
    // If we arrived via the GitHub Pages 404.html SPA fallback, the real
    // path is in the query string (?portfolio/reviews) — restore it first.
    cleanupRestoredUrl();
    return currentRoute();
  });

  const [hasVisitedHome, setHasVisitedHome] = useState(route === "home");
  const prevRouteRef = useRef(route);
  const homeScrollPosRef = useRef(0);

  // Only show the preloader when landing on the home page — deep links
  // like /reviews or a 404 render instantly (derived state, no effect needed).
  const [showPreloader, setShowPreloader] = useState(route === "home");

  // Preload reviews and track visit safely in background
  useEffect(() => {
    try {
      preloadReviews();
      trackVisit();
    } catch {
      // background helpers must never break boot
    }
  }, []);

  useEffect(() => {
    return onRouteChange(() => {
      const nextRoute = currentRoute();
      // Remember that home has been mounted so it stays alive (hidden) while
      // other routes render. Done in the event callback, not in an effect, to
      // avoid a cascading render.
      if (nextRoute === "home") setHasVisitedHome(true);
      if (prevRouteRef.current === "home" && nextRoute !== "home") {
        homeScrollPosRef.current = window.scrollY;
      }
      setRoute(nextRoute);
    });
  }, []);

  // Keep the document title fresh per route (all client-side now).
  useEffect(() => {
    document.title =
      route === "reviews"
        ? "Reviews | Moazzam"
        : route === "home"
        ? "Moazzam | Portfolio"
        : "Page Not Found | Moazzam";
  }, [route]);

  // Scroll management
  useEffect(() => {
    if (route === "home") {
      const savedY = homeScrollPosRef.current;
      requestAnimationFrame(() => {
        window.scrollTo({ top: savedY, left: 0, behavior: "instant" });
      });
    } else {
      window.scrollTo({ top: 0, left: 0, behavior: "instant" });
    }
    prevRouteRef.current = route;
  }, [route]);

  const handlePreloaderComplete = useCallback(() => {
    setShowPreloader(false);
  }, []);

  return (
    <>
      {showPreloader && <Preloader onComplete={handlePreloaderComplete} />}
      {!showPreloader && (
        <>
          {hasVisitedHome && (
            <div style={{ display: route === "home" ? "block" : "none" }}>
              <Home />
            </div>
          )}
          {route === "reviews" && <AllReviewsPage />}
          {route !== "home" && route !== "reviews" && <NotFound />}
        </>
      )}
    </>
  );
}

export default App;
