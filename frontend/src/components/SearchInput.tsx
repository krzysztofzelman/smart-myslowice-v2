import { Search, X } from 'lucide-react';
import { useLanguage } from '../i18n/LanguageContext';
import styles from './SearchInput.module.css';

interface SearchInputProps {
  value: string;
  onChange: (value: string) => void;
  placeholder: string;
  ariaLabel?: string;
  className?: string;
}

export default function SearchInput({
  value,
  onChange,
  placeholder,
  ariaLabel,
  className = '',
}: SearchInputProps) {
  const { t } = useLanguage();
  return (
    <div className={`${styles.wrap} ${className}`}>
      <Search className={styles.icon} size={17} strokeWidth={2} aria-hidden="true" />
      <input
        type="search"
        className={styles.input}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder={placeholder}
        aria-label={ariaLabel ?? placeholder}
        autoComplete="off"
        spellCheck={false}
      />
      {value && (
        <button
          type="button"
          className={styles.clear}
          onClick={() => onChange('')}
          aria-label={t.common.clearSearch}
        >
          <X size={15} strokeWidth={2} aria-hidden="true" />
        </button>
      )}
    </div>
  );
}
