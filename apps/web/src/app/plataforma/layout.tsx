import type { Metadata } from 'next';

export const metadata: Metadata = {
  title: 'Plataforma | Agenda Barbearia',
  robots: { index: false, follow: false },
};

export default function PlataformaLayout({ children }: { children: React.ReactNode }) {
  return children;
}
