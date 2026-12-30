import type { Metadata } from 'next';
import { Geist, Geist_Mono } from 'next/font/google';
import './globals.css';
import './interfacePolish.css';
import './planetInteriors.css';
import './sceneFirst.css';
import './menuPolish.css';
import './heliosSurfaces.css';
import './heliosEdgePanels.css';
import './phoneHub.css';

const geistSans = Geist({
  variable: '--font-geist-sans',
  subsets: ['latin'],
});

const geistMono = Geist_Mono({
  variable: '--font-geist-mono',
  subsets: ['latin'],
});

const title = 'Helios 2.0: Explore the Universe in 3D';
const description =
  'Explore planet interiors, nearby stars, galaxies, nebulae, and black holes in 3D, with guided lessons and links to scientific sources.';

export const metadata: Metadata = {
  title,
  description,
  icons: { icon: { url: '/favicon.svg', type: 'image/svg+xml', sizes: 'any' } },
  metadataBase: new URL(
    process.env.NEXT_PUBLIC_SITE_URL ?? 'https://helios-solar-explorer.eager-ape-4538.chatgpt.site/',
  ),
  openGraph: {
    title,
    description,
    images: [
      {
        url: '/og.png',
        width: 1200,
        height: 630,
        alt: 'HELIOS Solar System Explorer',
      },
    ],
  },
  twitter: {
    card: 'summary_large_image',
    title,
    description,
    images: ['/og.png'],
  },
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en">
      <body
        className={`${geistSans.variable} ${geistMono.variable} antialiased`}
      >
        {children}
      </body>
    </html>
  );
}
