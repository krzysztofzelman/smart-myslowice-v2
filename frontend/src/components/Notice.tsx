import type { ReactNode } from 'react';
import { CheckCircle2, CircleAlert, Info, TriangleAlert } from 'lucide-react';
import styles from './Notice.module.css';

type NoticeVariant = 'info' | 'warning' | 'danger' | 'success' | 'demo' | 'neutral';

interface NoticeProps {
  children: ReactNode;
  variant?: NoticeVariant;
  title?: string;
  action?: ReactNode;
  className?: string;
  role?: 'status' | 'alert' | 'note';
}

const ICONS = {
  info: Info,
  warning: TriangleAlert,
  danger: CircleAlert,
  success: CheckCircle2,
  demo: TriangleAlert,
  neutral: Info,
};

export default function Notice({
  children,
  variant = 'info',
  title,
  action,
  className = '',
  role,
}: NoticeProps) {
  const Icon = ICONS[variant];
  return (
    <div
      className={`${styles.notice} ${styles[variant]} ${className}`}
      role={role ?? (variant === 'danger' || variant === 'warning' ? 'alert' : 'status')}
    >
      <Icon className={styles.icon} size={18} strokeWidth={2} aria-hidden="true" />
      <div className={styles.body}>
        {title && <p className={styles.title}>{title}</p>}
        <div className={styles.text}>{children}</div>
      </div>
      {action && <div className={styles.action}>{action}</div>}
    </div>
  );
}
