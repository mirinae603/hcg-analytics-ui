import './globals.css';

import type { Metadata } from 'next';
import { Figtree } from 'next/font/google';
import { SidebarProvider } from '@/context/SidebarContext';
import { RegionProvider } from '@/context/RegionContext'; // ✅ import your new RegionProvider
import { BasisProvider } from '@/context/BasisContext';
import GlobalLoader from '@/components/common/GlobalLoader';
import { APP_NAME } from '@/lib/appName';
import MuiThemeRoot from '@/components/common/MuiThemeRoot';

// Every route in the product shipped with NO browser tab title — browsers fell back to
// the bare URL, so a user with the dashboard open in several tabs could not tell them
// apart. The only two pages that did set one (signin, signup) announced "BidEasy
// Analytics AI", which is the vendor's product name on a deliverable badged HCG
// Hospitals throughout. The template here gives every page a real title and keeps the
// client's name first; pages that want their own set `title` and it fills the %s.
export const metadata: Metadata = {
  title: {
    default: `HCG Hospitals · ${APP_NAME}`,
    template: `%s · HCG ${APP_NAME}`,
  },
  description: 'Formulary compliance, spend analysis and IP & OP revenue for HCG Hospitals.',
};

// Figtree, the one family (DESIGN.md Typography): its own ₹ and real tabular figures. next/font
// downloads it at build time and serves it with the app, so the browser never calls Google, and
// writes a metric-matched "Figtree Fallback" so nothing reflows when it arrives. latin-ext holds ₹
// (U+20B9). If a build machine cannot reach Google, swap this for next/font/local with the
// committed woff2 under the same variable.
const figtree = Figtree({
  subsets: ['latin', 'latin-ext'],
  display: 'swap',
  variable: '--font-figtree',
  adjustFontFallback: true,
});

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en" className={figtree.variable}>
      <body>
        <GlobalLoader />
        <MuiThemeRoot>
          <SidebarProvider>
            <RegionProvider>
              <BasisProvider>
                {children}
              </BasisProvider>
            </RegionProvider>
          </SidebarProvider>
        </MuiThemeRoot>
      </body>
    </html>
  );
}
