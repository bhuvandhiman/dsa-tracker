import { forwardRef } from 'react';
import './Button.css';

export const Button = forwardRef(function Button({
  children,
  variant = 'primary',
  size = 'md',
  disabled = false,
  fullWidth = false,
  type = 'button',
  onClick,
  className = '',
  style,
  as: Component = 'button',
  href,
  ...props
}, ref) {
  const isLink = Component === 'a' || href;
  const classNames = [
    'btn',
    `btn--${variant}`,
    `btn--${size}`,
    fullWidth ? 'btn--full' : '',
    disabled ? 'btn--disabled' : '',
    className
  ].filter(Boolean).join(' ');

  const commonProps = {
    ref: isLink ? undefined : ref,
    className: classNames,
    style,
    disabled: isLink ? undefined : disabled,
    onClick: isLink ? undefined : onClick,
    ...props
  };

  if (isLink) {
    return (
      <a
        {...commonProps}
        href={href}
        aria-disabled={disabled}
        tabIndex={disabled ? -1 : 0}
        onClick={(e) => { if (disabled) e.preventDefault(); else if (onClick) onClick(e); }}
      >
        <span className="btn__text">{children}</span>
      </a>
    );
  }

  return (
    <button
      ref={ref}
      type={type}
      className={classNames}
      disabled={disabled}
      onClick={onClick}
      style={style}
      {...props}
    >
      <span className="btn__text">{children}</span>
    </button>
  );
});

Button.displayName = 'Button';