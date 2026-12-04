'use client';

import type { InputHTMLAttributes } from 'react';
import { maskPhone } from '@/lib/format';
import { Input } from './ui';

/**
 * Campo de telefone com máscara (11) 99999-9999. O valor fica formatado;
 * a API guarda só os dígitos.
 */
export function PhoneInput({
  value,
  onChange,
  label,
  hint,
  ...props
}: Omit<InputHTMLAttributes<HTMLInputElement>, 'value' | 'onChange' | 'type'> & {
  value: string;
  onChange: (value: string) => void;
  label: string;
  hint?: string;
}) {
  return (
    <Input
      {...props}
      label={label}
      hint={hint}
      type="tel"
      inputMode="tel"
      autoComplete={props.autoComplete ?? 'tel'}
      placeholder={props.placeholder ?? '(11) 99999-9999'}
      maxLength={16}
      value={maskPhone(value)}
      onChange={(e) => {
        const next = e.target.value;
        // Apagar um caractere da máscara ("-", ")" ou espaço) apaga também o dígito antes dele
        const prevDigits = value.replace(/\D/g, '');
        const nextDigits = next.replace(/\D/g, '');
        const deletedMaskChar = next.length < maskPhone(value).length && nextDigits === prevDigits;
        onChange(maskPhone(deletedMaskChar ? nextDigits.slice(0, -1) : next));
      }}
      pattern="\(\d{2}\) \d{4,5}-\d{4}"
      title="Telefone com DDD, ex.: (11) 99999-9999"
    />
  );
}
