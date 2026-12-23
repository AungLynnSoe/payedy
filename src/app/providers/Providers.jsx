"use client";

import React from "react";
import { SessionProvider } from "next-auth/react";
import AppShell from "@/components/AppShell";

export default function Providers({ children }) {
  return (
    <SessionProvider>
      <AppShell>{children}</AppShell>
    </SessionProvider>
  );
}
