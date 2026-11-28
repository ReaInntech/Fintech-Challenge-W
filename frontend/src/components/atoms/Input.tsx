import { InputHTMLAttributes, ReactNode } from 'react';
import './Input.css';

export interface InputProps extends InputHTMLAttributes<HTMLInputElement> {
  readonly hasError?: boolean;
  readonly endAdornment?: ReactNode;
}

export function Input({ hasError = false, endAdornment, className = '', ...rest }: InputProps) {
  const controlClasses = [
    'text-input__control',
    hasError ? 'text-input__control--error' : '',
    endAdornment ? 'text-input__control--with-adornment' : '',
    className,
  ]
    .filter(Boolean)
    .join(' ');

  return (
    <div className="text-input">
      <input className={controlClasses} aria-invalid={hasError} {...rest} />
      {endAdornment && <div className="text-input__adornment">{endAdornment}</div>}
    </div>
  );
}
