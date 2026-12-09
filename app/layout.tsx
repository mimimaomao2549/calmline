import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "CalmLine — Neurodivergent-First Voice AI Action Hotline",
  description:
    "Twilio ConversationRelay + Gemini Voice AI hotline that turns stressful calls into EAA-compliant Single-Action Cards in real time.",
};

const themeInitScript = `
(function() {
  try {
    var saved = localStorage.getItem('calmline-theme');
    if (saved === 'warm-paper' || saved === 'sage-mist' || saved === 'calm-slate') {
      document.documentElement.setAttribute('data-theme', saved);
    } else {
      document.documentElement.setAttribute('data-theme', 'warm-paper');
    }
  } catch (e) {}
})();
`;

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en" data-theme="warm-paper" suppressHydrationWarning>
      <head>
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link rel="preconnect" href="https://fonts.gstatic.com" crossOrigin="anonymous" />
        <link
          rel="stylesheet"
          href="https://fonts.googleapis.com/css2?family=Atkinson+Hyperlegible:wght@400;700&family=Inter:wght@400;500;600;700&family=Noto+Sans+TC:wght@400;500;700&display=swap"
        />
        <script dangerouslySetInnerHTML={{ __html: themeInitScript }} />
      </head>
      <body>{children}</body>
    </html>
  );
}
