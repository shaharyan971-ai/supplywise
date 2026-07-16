import { ClerkProvider } from "@clerk/nextjs";
import type { Metadata } from "next";
import { TRPCProvider } from "@/lib/trpc/Provider";
import { TooltipProvider } from "@/components/ui/tooltip";
import { Toaster } from "@/components/ui/sonner";
import "./globals.css";
import { Inter, Space_Grotesk, IBM_Plex_Mono } from "next/font/google";
import { cn } from "@/lib/utils";
import { TooltipSystemInitializer } from "@/components/TooltipSystemInitializer";

const inter = Inter({
  subsets: ["latin"],
  variable: "--font-inter",
});

const spaceGrotesk = Space_Grotesk({
  subsets: ["latin"],
  variable: "--font-space-grotesk",
  weight: ["400", "500", "600", "700"],
});

const ibmPlexMono = IBM_Plex_Mono({
  subsets: ["latin"],
  variable: "--font-ibm-plex-mono",
  weight: ["400", "500", "600"],
});

export const metadata: Metadata = {
  title: "SupplyWise - AI-Powered Inventory Intelligence",
  description: "Inventory optimization platform with predictive intelligence",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <ClerkProvider>
      <html
        lang="en"
        className={cn(
          inter.variable,
          spaceGrotesk.variable,
          ibmPlexMono.variable,
          "font-sans"
        )}
      >
        <body className="min-h-screen bg-paper font-sans antialiased">
          <TRPCProvider>
            <TooltipProvider>
              {children}
            </TooltipProvider>
          </TRPCProvider>
          <Toaster richColors />
          <TooltipSystemInitializer />
        </body>
      </html>
    </ClerkProvider>
  );
}
