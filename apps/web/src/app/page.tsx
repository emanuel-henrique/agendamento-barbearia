import Link from 'next/link';
import { CalendarCheck, Scissors, Users, Wallet } from 'lucide-react';
import { buttonClass } from '@/components/ui';
import { ThemeToggle } from '@/components/theme-toggle';

const FEATURES = [
  { icon: CalendarCheck, title: 'Agenda online 24h', text: 'O cliente escolhe serviço, barbeiro e horário pelo celular.' },
  { icon: Users, title: 'Equipe e expediente', text: 'Cada barbeiro com seus dias e horários de atendimento.' },
  { icon: Wallet, title: 'Caixa na palma da mão', text: 'Faturamento do mês, ticket médio e valor por barbeiro.' },
];

export default function Home() {
  return (
    <main data-ink-scope className="mx-auto flex min-h-dvh max-w-[720px] flex-col px-5 py-6 md:px-8">
      <div className="flex items-center justify-between gap-3">
        <div className="flex items-center gap-2 text-base font-semibold">
          <span className="flex size-7 items-center justify-center rounded-tag bg-[#E11D48] text-white">
            <Scissors className="size-4" aria-hidden />
          </span>
          Agenda Barbearia
        </div>
        <ThemeToggle className="-mr-2" />
      </div>

      <section className="flex flex-1 flex-col justify-center py-12">
        <h1 className="text-[clamp(30px,1.5rem+3vw,56px)] font-bold leading-[1.1]">
          Sua barbearia com agenda online.
        </h1>
        <p className="mt-4 max-w-md text-muted">
          Link próprio para seus clientes agendarem pelo celular e um painel simples para organizar o dia.
        </p>
        <div className="mt-8 flex flex-col gap-3 sm:flex-row">
          <Link href="/admin/login" className={buttonClass('primary', 'px-6 whitespace-nowrap')}>
            Entrar no painel
          </Link>
          <Link href="/admin/cadastro" className={buttonClass('secondary', 'px-6 text-base whitespace-nowrap')}>
            Tenho um convite
          </Link>
        </div>

        <ul className="mt-14 grid gap-3 sm:grid-cols-3">
          {FEATURES.map(({ icon: Icon, title, text }) => (
            <li key={title} className="rounded-card bg-surface-muted p-4">
              <Icon className="size-5 text-[#E11D48] dark:text-[#F43F5E]" aria-hidden />
              <p className="mt-3 font-semibold">{title}</p>
              <p className="mt-1 text-[13px] text-muted">{text}</p>
            </li>
          ))}
        </ul>
      </section>
    </main>
  );
}
