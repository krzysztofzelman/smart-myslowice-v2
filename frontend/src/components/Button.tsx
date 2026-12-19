import type { AnchorHTMLAttributes, ButtonHTMLAttributes, ReactNode } from 'react';
import { Link, type LinkProps } from 'react-router-dom';
import type { LucideIcon } from 'lucide-react';
import styles from './Button.module.css';

type ButtonVariant = 'primary' | 'secondary' | 'ghost' | 'danger' | 'subtle';
type ButtonSize = 'sm' | 'md' | 'lg';

interface BaseProps {
  variant?: ButtonVariant;
  size?: ButtonSize;
  icon?: LucideIcon;
  iconRight?: LucideIcon;
  children?: ReactNode;
  className?: string;
  fullWidth?: boolean;
}

interface ButtonProps
  extends BaseProps,
    Omit<ButtonHTMLAttributes<HTMLButtonElement>, 'className' | 'children'> {
  href?: undefined;
  to?: undefined;
}

interface LinkButtonProps
  extends BaseProps,
    Omit<AnchorHTMLAttributes<HTMLAnchorElement>, 'className' | 'children'> {
  href: string;
  to?: undefined;
}

interface RouterLinkProps
  extends BaseProps,
    Omit<LinkProps, 'className' | 'children' | 'to'> {
  to: string;
  href?: undefined;
}

type Props = ButtonProps | LinkButtonProps | RouterLinkProps;

export default function Button({
  variant = 'secondary',
  size = 'md',
  icon: Icon,
  iconRight: IconRight,
  children,
  className = '',
  fullWidth = false,
  ...rest
}: Props) {
  const classes = [
    styles.button,
    styles[variant],
    styles[size],
    fullWidth ? styles.fullWidth : '',
    className,
  ]
    .filter(Boolean)
    .join(' ');

  const content = (
    <>
      {Icon && <Icon size={size === 'sm' ? 15 : 17} strokeWidth={2} aria-hidden="true" />}
      {children && <span>{children}</span>}
      {IconRight && <IconRight size={size === 'sm' ? 15 : 17} strokeWidth={2} aria-hidden="true" />}
    </>
  );

  if ('to' in rest && typeof rest.to === 'string') {
    const linkProps = rest as RouterLinkProps;
    return (
      <Link className={classes} {...linkProps}>
        {content}
      </Link>
    );
  }

  if ('href' in rest && typeof rest.href === 'string') {
    const anchorProps = rest as LinkButtonProps;
    return (
      <a className={classes} {...anchorProps}>
        {content}
      </a>
    );
  }

  const buttonProps = rest as ButtonProps;
  return (
    <button type="button" className={classes} {...buttonProps}>
      {content}
    </button>
  );
}
