"use client";

import { motion, useScroll, useSpring } from "motion/react";

/** Thin bar under the header that fills as the reader scrolls the page. */
export function ReadingProgress() {
  const { scrollYProgress } = useScroll();
  const scaleX = useSpring(scrollYProgress, {
    stiffness: 200,
    damping: 30,
    restDelta: 0.001,
  });
  return (
    <motion.div
      aria-hidden
      className="fixed inset-x-0 top-16 z-40 h-0.5 origin-left bg-gradient-to-r from-primary to-fuchsia-500"
      style={{ scaleX }}
    />
  );
}
