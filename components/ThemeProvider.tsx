"use client";
import { createContext, useContext, useEffect, useState } from "react";

const Ctx = createContext({ dark: false, toggle: () => {} });
export const useTheme = () => useContext(Ctx);

export default function ThemeProvider({ children }: { children: React.ReactNode }) {
  const [dark] = useState(false);

  useEffect(() => {
    document.documentElement.setAttribute("data-theme", "light");
    localStorage.setItem("theme", "light");
  }, []);

  const toggle = () => {};

  return <Ctx.Provider value={{ dark, toggle }}>{children}</Ctx.Provider>;
}
