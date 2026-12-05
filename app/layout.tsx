import type { Metadata } from 'next';
import '@fontsource-variable/manrope';
import '@fontsource-variable/geist';
import '@fontsource/geist-mono/400.css';
import './globals.css';
export const metadata: Metadata = {
  title: { default: 'Talklith: practice interview answers out loud', template: '%s | Talklith' },
  description:
    'Answer common interview questions out loud and get AI feedback in about a minute: the one thing to fix, the moments to replay and a stronger version of your answer.',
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
