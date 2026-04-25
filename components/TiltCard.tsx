"use client";
import { motion, useMotionValue, useTransform } from "framer-motion";
import { useMemo } from "react";

interface TiltCardProps {
  children: React.ReactNode;
  className?: string;
  maxTilt?: number;
}

export default function TiltCard({ children, className = "", maxTilt = 8 }: TiltCardProps) {
  const x = useMotionValue(0);
  const y = useMotionValue(0);

  const rotateX = useTransform(y, [-120, 120], [maxTilt, -maxTilt]);
  const rotateY = useTransform(x, [-120, 120], [-maxTilt, maxTilt]);
  const motionStyle = useMemo(
    () => ({ rotateX, rotateY, transformStyle: "preserve-3d" as const }),
    [rotateX, rotateY]
  );

  return (
    <motion.div
      style={motionStyle}
      className={className}
      onMouseMove={(e) => {
        const rect = (e.currentTarget as HTMLElement).getBoundingClientRect();
        x.set(e.clientX - rect.left - rect.width / 2);
        y.set(e.clientY - rect.top - rect.height / 2);
      }}
      onMouseLeave={() => {
        x.set(0);
        y.set(0);
      }}
      transition={{ type: "spring", stiffness: 180, damping: 18 }}
    >
      {children}
    </motion.div>
  );
}
