import { ReactNode } from 'react';
import './FormField.css';

export interface FormFieldProps {
  readonly htmlFor: string;
  readonly label: string;
  readonly error?: string;
  readonly helperText?: string;
  readonly required?: boolean;
  readonly children: ReactNode;
}

export function FormField({
  htmlFor,
  label,
  error,
  helperText,
  required = false,
  children,
}: FormFieldProps) {
  return (
    <div className={`form-field ${error ? 'form-field--error' : ''}`}>
      <label className="form-field__label" htmlFor={htmlFor}>
        <span>{label}</span>
        {required && (
          <span className="form-field__required" aria-hidden="true">
            *
          </span>
        )}
      </label>
      <div className="form-field__control">{children}</div>
      {error ? (
        <p className="form-field__error" role="alert">
          {error}
        </p>
      ) : (
        helperText && <p className="form-field__helper">{helperText}</p>
      )}
    </div>
  );
}
