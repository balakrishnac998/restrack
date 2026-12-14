import { useEffect, useState } from 'react';
import { COPY_CONFIRMATION_MS } from '@/shared/constants/limits';
import type {
  ButtonHTMLAttributes,
  InputHTMLAttributes,
  ReactNode,
  SelectHTMLAttributes,
  TextareaHTMLAttributes,
} from 'react';

const cx = (...classes: Array<string | false | undefined>): string => classes.filter(Boolean).join(' ');

export enum ButtonVariant {
  Primary = 'primary',
  Secondary = 'secondary',
  Ghost = 'ghost',
  Danger = 'danger',
}

const BUTTON_VARIANTS: Readonly<Record<ButtonVariant, string>> = {
  [ButtonVariant.Primary]: 'bg-brand-600 text-white hover:bg-brand-700 disabled:bg-brand-500/50',
  [ButtonVariant.Secondary]: 'bg-white text-slate-800 border border-slate-300 hover:bg-slate-50',
  [ButtonVariant.Ghost]: 'text-brand-700 hover:bg-brand-50',
  [ButtonVariant.Danger]: 'bg-white text-red-700 border border-red-200 hover:bg-red-50',
};

interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  readonly variant?: ButtonVariant;
  readonly busy?: boolean;
}

export const Button = ({
  variant = ButtonVariant.Primary,
  busy,
  className,
  children,
  disabled,
  ...rest
}: ButtonProps) => (
  <button
    type="button"
    className={cx(
      'inline-flex items-center justify-center gap-1 rounded-md px-3 py-1.5 text-sm font-medium transition disabled:cursor-not-allowed disabled:opacity-60',
      BUTTON_VARIANTS[variant],
      className,
    )}
    disabled={disabled || busy}
    aria-busy={busy || undefined}
    {...rest}
  >
    {busy && (
      <span
        aria-hidden="true"
        className="size-3 animate-spin rounded-full border-2 border-current border-t-transparent"
      />
    )}
    {children}
  </button>
);

export const CopyButton = ({ text, label = 'Copy' }: { text: string; label?: string }) => {
  const [copied, setCopied] = useState(false);
  useEffect(() => {
    if (!copied) return;
    const timer = setTimeout(() => setCopied(false), COPY_CONFIRMATION_MS);
    return () => clearTimeout(timer);
  }, [copied]);
  return (
    <Button
      variant={ButtonVariant.Ghost}
      disabled={!text}
      onClick={() => void navigator.clipboard.writeText(text).then(() => setCopied(true))}
    >
      {copied ? 'Copied' : label}
    </Button>
  );
};

export const Card = ({
  title,
  actions,
  children,
  className,
}: {
  title?: ReactNode;
  actions?: ReactNode;
  children: ReactNode;
  className?: string;
}) => (
  <section className={cx('rounded-lg border border-slate-200 bg-white p-4 shadow-sm', className)}>
    {(title || actions) && (
      <header className="mb-3 flex items-center justify-between gap-2">
        {title && <h2 className="text-base font-semibold">{title}</h2>}
        {actions && <div className="flex items-center gap-2">{actions}</div>}
      </header>
    )}
    {children}
  </section>
);

export const Label = ({ text, hint, children }: { text: string; hint?: string; children: ReactNode }) => (
  <label className="flex flex-col gap-1 text-sm">
    <span className="font-medium text-slate-700">{text}</span>
    {children}
    {hint && <span className="text-xs text-slate-500">{hint}</span>}
  </label>
);

const CONTROL =
  'w-full rounded-md border border-slate-300 bg-white px-2 py-1.5 text-sm focus:border-brand-500 focus:outline-none focus:ring-1 focus:ring-brand-500';

export const TextInput = ({ className, ...rest }: InputHTMLAttributes<HTMLInputElement>) => (
  <input className={cx(CONTROL, className)} {...rest} />
);

export const TextArea = ({ className, ...rest }: TextareaHTMLAttributes<HTMLTextAreaElement>) => (
  <textarea className={cx(CONTROL, 'min-h-20', className)} {...rest} />
);

export interface Choice<T extends string> {
  readonly value: T;
  readonly label: string;
}

interface SelectProps<T extends string> extends Omit<
  SelectHTMLAttributes<HTMLSelectElement>,
  'onChange' | 'value'
> {
  readonly value: T;
  readonly choices: readonly Choice<T>[];
  readonly onChange: (value: T) => void;
}

export const Select = <T extends string>({
  value,
  choices,
  onChange,
  className,
  ...rest
}: SelectProps<T>) => (
  <select
    className={cx(CONTROL, className)}
    value={value}
    onChange={(event) => onChange(event.target.value as T)}
    {...rest}
  >
    {choices.map((choice) => (
      <option key={choice.value} value={choice.value}>
        {choice.label}
      </option>
    ))}
  </select>
);

const ToggleButton = ({
  pressed,
  onClick,
  children,
}: {
  pressed: boolean;
  onClick: () => void;
  children: ReactNode;
}) => (
  <button
    type="button"
    aria-pressed={pressed}
    onClick={onClick}
    className={cx(
      'focus-visible:ring-2 focus-visible:ring-brand-500 focus-visible:ring-offset-1 focus-visible:outline-none',
      'rounded-md border px-3 py-1.5 text-sm font-medium transition',
      pressed
        ? 'border-brand-600 bg-brand-600 text-white'
        : 'border-slate-300 bg-white text-slate-700 hover:border-brand-500 hover:text-brand-700',
    )}
  >
    {children}
  </button>
);

export const ChoiceButtons = ({
  value,
  options,
  onChange,
  label,
}: {
  value: string;
  options: readonly string[];
  onChange: (value: string) => void;
  label: string;
}) => (
  <div role="group" aria-label={label} className="flex flex-wrap gap-1.5">
    {options.map((option) => (
      <ToggleButton key={option} pressed={value === option} onClick={() => onChange(option)}>
        {option}
      </ToggleButton>
    ))}
  </div>
);

export const MultiChoiceButtons = <T extends string>({
  values,
  choices,
  onChange,
  label,
}: {
  values: readonly T[];
  choices: readonly Choice<T>[];
  onChange: (values: T[]) => void;
  label: string;
}) => {
  const toggle = (value: T) =>
    onChange(values.includes(value) ? values.filter((v) => v !== value) : [...values, value]);
  return (
    <div role="group" aria-label={label} className="flex flex-wrap gap-1.5">
      {choices.map((choice) => (
        <ToggleButton
          key={choice.value}
          pressed={values.includes(choice.value)}
          onClick={() => toggle(choice.value)}
        >
          {choice.label}
        </ToggleButton>
      ))}
    </div>
  );
};

export enum Tone {
  Neutral = 'neutral',
  Info = 'info',
  Success = 'success',
  Warning = 'warning',
  Danger = 'danger',
}

const BADGE_TONES: Readonly<Record<Tone, string>> = {
  [Tone.Neutral]: 'bg-slate-100 text-slate-700',
  [Tone.Info]: 'bg-brand-50 text-brand-700',
  [Tone.Success]: 'bg-emerald-50 text-emerald-700',
  [Tone.Warning]: 'bg-amber-50 text-amber-800',
  [Tone.Danger]: 'bg-red-50 text-red-700',
};

export const Badge = ({ tone = Tone.Neutral, children }: { tone?: Tone; children: ReactNode }) => (
  <span
    className={cx('inline-flex items-center rounded px-1.5 py-0.5 text-xs font-medium', BADGE_TONES[tone])}
  >
    {children}
  </span>
);

export const Banner = ({
  tone = Tone.Info,
  children,
  onClose,
}: {
  tone?: Tone;
  children: ReactNode;
  onClose?: () => void;
}) => (
  <div
    role={tone === Tone.Danger ? 'alert' : 'status'}
    className={cx('flex items-start justify-between gap-2 rounded-md px-3 py-2 text-sm', BADGE_TONES[tone])}
  >
    <div>{children}</div>
    {onClose && (
      <button
        type="button"
        aria-label="Dismiss"
        className="text-xs opacity-70 hover:opacity-100"
        onClick={onClose}
      >
        ✕
      </button>
    )}
  </div>
);

export const ErrorText = ({ error }: { error?: string }) =>
  error ? <Banner tone={Tone.Danger}>{error}</Banner> : null;

export const Empty = ({ children }: { children: ReactNode }) => (
  <p className="rounded-md border border-dashed border-slate-300 p-4 text-center text-sm text-slate-500">
    {children}
  </p>
);

export interface TabItem<T extends string> {
  readonly id: T;
  readonly label: string;
}

export const Tabs = <T extends string>({
  tabs,
  active,
  onChange,
}: {
  tabs: readonly TabItem<T>[];
  active: T;
  onChange: (id: T) => void;
}) => (
  <nav className="flex gap-1 border-b border-slate-200">
    {tabs.map((tab) => (
      <button
        key={tab.id}
        type="button"
        onClick={() => onChange(tab.id)}
        className={cx(
          '-mb-px border-b-2 px-3 py-2 text-sm font-medium',
          tab.id === active
            ? 'border-brand-600 text-brand-700'
            : 'border-transparent text-slate-500 hover:text-slate-800',
        )}
      >
        {tab.label}
      </button>
    ))}
  </nav>
);

export const enumChoices = <T extends string>(
  values: Record<string, T>,
  labels?: Partial<Record<T, string>>,
): Choice<T>[] =>
  Object.values(values).map((value) => ({ value, label: labels?.[value] ?? humanize(value) }));

export const humanize = (value: string): string =>
  value
    .replace(/([a-z])([A-Z])/g, '$1 $2')
    .replace(/[-_]/g, ' ')
    .replace(/^\w/, (letter) => letter.toUpperCase());
