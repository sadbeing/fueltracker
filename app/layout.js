import { Schibsted_Grotesk, DotGothic16, IBM_Plex_Mono, Noto_Naskh_Arabic } from "next/font/google";
import "./globals.css";

const sans = Schibsted_Grotesk({ subsets: ["latin"], variable: "--font" });
const dot = DotGothic16({ subsets: ["latin"], weight: "400", variable: "--dot" });
const mono = IBM_Plex_Mono({ subsets: ["latin"], weight: ["400", "500", "600"], variable: "--mono" });
const urdu = Noto_Naskh_Arabic({ subsets: ["arabic"], weight: "600", variable: "--ur" });

export const metadata = {
  title: "Fuel log",
  description: "Fill-ups, oil changes and monthly mileage for your cars and bikes.",
  manifest: "/manifest.webmanifest",
  appleWebApp: { capable: true, title: "Fuel log" },
};
export const viewport = { width: "device-width", initialScale: 1, viewportFit: "cover", themeColor: "#1E3A29" };

export default function RootLayout({ children }) {
  return (
    <html lang="en" className={`${sans.variable} ${dot.variable} ${mono.variable} ${urdu.variable}`}>
      <body>{children}</body>
    </html>
  );
}
