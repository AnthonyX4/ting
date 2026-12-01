import type { Metadata } from "next";
import { Bricolage_Grotesque, IBM_Plex_Mono, IBM_Plex_Sans, Noto_Sans_SC } from "next/font/google";
import { AppNav } from "@/components/app-nav";
import { TutorProvider } from "@/components/tutor-context";
import { TutorPanel } from "@/components/tutor-panel";
import "./globals.css";

// Fonts from the prototype. next/font downloads them at build time and serves
// them from our own app, so the browser never calls Google Fonts.
const bricolage = Bricolage_Grotesque({ variable: "--font-bricolage", subsets: ["latin"], weight: ["500", "700"] });
const plexSans = IBM_Plex_Sans({ variable: "--font-plex-sans", subsets: ["latin"], weight: ["400", "500", "600"] });
const plexMono = IBM_Plex_Mono({ variable: "--font-plex-mono", subsets: ["latin"], weight: ["400", "500"] });
// Chinese glyphs are large, so don't preload them; the browser fetches only the characters a page uses.
const notoSc = Noto_Sans_SC({ variable: "--font-noto-sc", weight: ["400", "500"], preload: false });

export const metadata: Metadata = {
  title: { default: "Tīng", template: "%s · Tīng" },
  description: "Learn Mandarin vocabulary by ear.",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html
      lang="en"
      className={`${bricolage.variable} ${plexSans.variable} ${plexMono.variable} ${notoSc.variable} antialiased`}
    >
      <body>
        {/* The reviewer tells the tutor panel which word is on screen through this context. */}
        <TutorProvider>
          <div className="shell">
            <AppNav />
            <main id="main" className="overflow-auto px-[clamp(16px,3vw,40px)] pt-6 pb-10">
              {children}
            </main>
            <TutorPanel />
          </div>
        </TutorProvider>
      </body>
    </html>
  );
}
