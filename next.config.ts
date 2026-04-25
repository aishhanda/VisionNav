import type { NextConfig } from "next";

const fallbackOrigins = ["10.202.26.193", "192.168.137.1", "localhost", "127.0.0.1", "0.0.0.0"];
const envOrigins = (process.env.ALLOWED_DEV_ORIGINS || "")
  .split(",")
  .map((value) => value.trim())
  .filter(Boolean);
const originList = [...new Set([...fallbackOrigins, ...envOrigins])];

const nextConfig: NextConfig = {
  allowedDevOrigins: originList,
};

export default nextConfig;
