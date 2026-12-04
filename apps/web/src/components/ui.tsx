import type { ButtonHTMLAttributes, InputHTMLAttributes, ReactNode } from 'react';

export const cx = (...c: (string | false | null | undefined)[]) => c.filter(Boolean).join(' ');

type ButtonVariant = 'primary' | 'secondary' | 'danger';

export function buttonClass(variant: ButtonVariant = 'primary', className?: string) {
  return cx(
    'inline-flex h-12 min-w-0 items-center justify-center gap-2 rounded-control px-4 text-base font-semibold whitespace-nowrap transition-opacity duration-150 disabled:cursor-not-allowed disabled:opacity-60 [&_svg]:shrink-0',
    variant === 'primary' && 'bg-brand text-on-brand hover:opacity-[0.92]',
    variant === 'secondary' && 'bg-surface-muted text-ink text-sm hover:bg-line',
    variant === 'danger' && 'bg-danger-soft text-danger text-sm',
    className,
  );
}

/** Indicador de carregamento; herda a cor do texto */
export function Spinner({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" fill="none" aria-hidden className={cx('size-4 shrink-0 animate-spin', className)}>
      <circle cx="12" cy="12" r="9" stroke="currentColor" strokeWidth="3" opacity="0.25" />
      <path d="M21 12a9 9 0 0 0-9-9" stroke="currentColor" strokeWidth="3" strokeLinecap="round" />
    </svg>
  );
}

/**
 * Botão padrão. Com `loading`, mostra o spinner no lugar do ícone, fica desativado
 * (evita clique duplo) e avisa leitores de tela.
 */
export function Button({
  variant = 'primary',
  className,
  loading = false,
  disabled,
  children,
  ...props
}: ButtonHTMLAttributes<HTMLButtonElement> & { variant?: ButtonVariant; loading?: boolean }) {
  return (
    <button
      {...props}
      disabled={disabled || loading}
      aria-busy={loading || undefined}
      className={buttonClass(variant, cx(className, loading && 'cursor-wait [&>svg:not(.animate-spin)]:hidden'))}
    >
      {loading && <Spinner />}
      {children}
    </button>
  );
}

export function Field({ label, hint, children }: { label: string; hint?: string; children: ReactNode }) {
  return (
    <label className="flex flex-col gap-1">
      <span className="text-[13px] font-medium text-ink">{label}</span>
      {hint && <span className="text-xs text-muted">{hint}</span>}
      {children}
    </label>
  );
}

export const inputClass =
  'h-12 w-full rounded-control border border-transparent bg-surface-muted px-3 text-base text-ink outline-none transition-colors duration-150 placeholder:text-disabled focus:border-brand disabled:opacity-50';

export function Input({
  label,
  hint,
  className,
  ...props
}: InputHTMLAttributes<HTMLInputElement> & { label: string; hint?: string }) {
  return (
    <Field label={label} hint={hint}>
      <input {...props} className={cx(inputClass, className)} />
    </Field>
  );
}

export function Card({ children, className }: { children: ReactNode; className?: string }) {
  return <div className={cx('rounded-card border border-line bg-surface p-4', className)}>{children}</div>;
}

export function ErrorText({ children }: { children: ReactNode }) {
  if (!children) return null;
  return (
    <p role="alert" className="rounded-control bg-danger-soft px-3 py-2.5 text-sm text-danger">
      {children}
    </p>
  );
}

/** Chip de seleção (mesmo estilo da navegação de categorias do cardápio) */
export function Chip({
  selected,
  className,
  ...props
}: ButtonHTMLAttributes<HTMLButtonElement> & { selected?: boolean }) {
  return (
    <button
      type="button"
      aria-pressed={selected}
      {...props}
      className={cx(
        'rounded-chip text-sm text-ink transition-colors duration-150',
        // chip-on: no painel da plataforma (tinta) vira preenchido em vez de contorno, ver globals.css
        selected ? 'chip-on bg-brand-soft font-semibold ring-1 ring-brand' : 'bg-surface-muted font-medium',
        className,
      )}
    />
  );
}

export function EmptyState({ icon, title, children }: { icon: ReactNode; title: string; children?: ReactNode }) {
  return (
    <div className="flex flex-col items-center gap-2 px-6 py-10 text-center">
      <div className="mb-1 flex size-12 items-center justify-center rounded-full bg-surface-muted text-muted">{icon}</div>
      <p className="font-semibold">{title}</p>
      {children && <p className="text-sm text-muted">{children}</p>}
    </div>
  );
}

/** Iniciais para avatar/logo sem imagem */
export function initials(name: string) {
  return name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((w) => w[0]!.toUpperCase())
    .join('');
}
