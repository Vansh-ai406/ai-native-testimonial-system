import type { Metadata } from "next";
import { Inter, JetBrains_Mono } from "next/font/google";
import "./globals.css";

const inter = Inter({
  subsets: ["latin"],
  variable: "--font-inter",
  display: "swap",
});

const jetbrainsMono = JetBrains_Mono({
  subsets: ["latin"],
  variable: "--font-mono",
  display: "swap",
});

export const metadata: Metadata = {
  title: "VoxaReel — AI-Native Autonomous Testimonial System",
  description:
    "Conduct dynamic AI video interviews and transform raw webcam footage into polished, Instagram-ready 9:16 vertical testimonial reels.",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en" className={`dark ${inter.variable} ${jetbrainsMono.variable}`}>
      <body className="app-backdrop min-h-screen font-sans antialiased text-slate-100">
        {children}
      </body>
    </html>
  );
}
