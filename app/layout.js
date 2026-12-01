import './globals.css';

export const metadata = {
  title: 'Agendar · Olive Studio',
  description: 'Agende seu horário no Olive Studio · Edilene Oliveira, Samambaia Sul.',
};
export const viewport = { width: 'device-width', initialScale: 1, themeColor: '#4f5d2f' };

export default function RootLayout({ children }) {
  return (
    <html lang="pt-BR">
      <head>
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link rel="preconnect" href="https://fonts.gstatic.com" crossOrigin="" />
        <link href="https://fonts.googleapis.com/css2?family=Gilda+Display&family=Manrope:wght@400;500;600;700&display=swap" rel="stylesheet" />
      </head>
      <body>{children}</body>
    </html>
  );
}
