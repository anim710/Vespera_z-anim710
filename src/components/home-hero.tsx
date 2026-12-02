"use client";

import { ArrowRight } from "lucide-react";
import { motion } from "motion/react";
import Link from "next/link";
import { Button } from "@/components/ui/button";

const rise = {
  hidden: { opacity: 0, y: 20 },
  show: { opacity: 1, y: 0 },
};

/** Welcome banner for signed-out visitors. */
export function HomeHero() {
  return (
    <section className="relative isolate overflow-hidden border-b">
      {/* Decorative drifting light; CSS-only and paused under reduce-motion. */}
      <div aria-hidden className="hero-glow -z-10">
        <span />
        <span />
        <span />
      </div>
      <motion.div
        className="mx-auto grid max-w-3xl justify-items-center gap-6 px-4 py-20 text-center sm:py-28"
        initial="hidden"
        animate="show"
        transition={{ staggerChildren: 0.12 }}
      >
        <motion.p
          variants={rise}
          className="rounded-full border bg-background/60 px-3 py-1 text-sm text-muted-foreground backdrop-blur"
        >
          A home for developers who write
        </motion.p>
        <motion.h1
          variants={rise}
          className="font-heading text-5xl leading-[1.05] font-semibold sm:text-7xl"
        >
          Write to think.{" "}
          <span className="bg-gradient-to-r from-primary to-fuchsia-500 bg-clip-text text-transparent italic">
            Read to grow.
          </span>
        </motion.h1>
        <motion.p
          variants={rise}
          className="max-w-xl text-lg text-muted-foreground"
        >
          Tutorials, deep dives and honest lessons from people building things.
          Share what you learn, follow the writers you love.
        </motion.p>
        <motion.div
          variants={rise}
          className="flex flex-wrap justify-center gap-3"
        >
          <Button asChild size="lg" className="group rounded-full px-6">
            <Link href="/sign-up">
              Start writing
              <ArrowRight className="size-4 transition-transform group-hover:translate-x-1" />
            </Link>
          </Button>
          <Button
            asChild
            size="lg"
            variant="outline"
            className="rounded-full px-6"
          >
            <Link href="#latest">Explore stories</Link>
          </Button>
        </motion.div>
      </motion.div>
    </section>
  );
}
