"use client";
import { motion } from "framer-motion";
import { seconds, useStore } from "@/components/store/StoreProvider";

/** Page transition on navigation. Opacity only, so sticky children keep working. */
export default function Template({ children }: { children: React.ReactNode }) {
  const { anim } = useStore();
  if (!anim.enabled || !anim.pageTransition) return <>{children}</>;
  return <motion.div initial={{ opacity: 0.001 }} animate={{ opacity: 1 }} transition={{ duration: seconds(anim) }}>{children}</motion.div>;
}
