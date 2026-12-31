"use client";
import { motion, type TargetAndTransition } from "framer-motion";
import { seconds, useStore } from "./StoreProvider";

const from: Record<string, TargetAndTransition> = { rise: { opacity: 0, y: 32 }, fade: { opacity: 0 }, mask: { opacity: 0, clipPath: "inset(0 0 100% 0)" } };

/** Central scroll-reveal. Type/duration/delay come from Admin > Animation, overridable per section. */
export function Reveal({ children, className, index = 0, type, duration, delay }: { children: React.ReactNode; className?: string; index?: number; type?: string; duration?: number | ""; delay?: number | "" }) {
  const { anim } = useStore();
  const kind = type || anim.reveal;
  if (!anim.enabled || !anim.scrollEffects || kind === "none") return <div className={className}>{children}</div>;
  return (
    <motion.div className={className} initial={from[kind] ?? from.rise}
      whileInView={{ opacity: 1, y: 0, ...(kind === "mask" ? { clipPath: "inset(0 0 0% 0)" } : {}) }}
      viewport={{ once: true, amount: 0.1 }}
      transition={{ duration: seconds(anim, Number(duration) || anim.duration * 1.3), delay: (Number(delay ?? anim.delay) || anim.delay) / 1000 + index * 0.05 }}>
      {children}
    </motion.div>
  );
}
