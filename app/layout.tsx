import type { Metadata } from 'next';
import '@fontsource-variable/manrope';
import '@fontsource-variable/geist';
import '@fontsource/geist-mono/400.css';
import './globals.css';
export const metadata: Metadata = {
  title: { default: 'Talklith — Speak with impact.', template: '%s | Talklith' },
  description:
    'Practice interviews, presentations, and everyday communication with personalized AI feedback.',
  applicationName: 'Talklith',
};
export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body>
        <a href="#main" className="skip-link">
          Skip to content
        </a>
        {children}
      </body>
    </html>
  );
}
