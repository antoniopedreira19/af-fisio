import type { Metadata } from "next";

import "./globals.css";

export const metadata: Metadata = {
  title: "AF Fisio",
  description: "Operação clínica e financeira da AF Fisio",
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="pt-BR">
      <body>{children}</body>
    </html>
  );
}
