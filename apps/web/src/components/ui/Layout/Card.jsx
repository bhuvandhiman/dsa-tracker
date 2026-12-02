import './Card.css';

export function Card({
  children,
  className = '',
  style,
  padded = true,
  bordered = true,
  ...props
}) {
  const classNames = [
    'card',
    padded ? 'card--padded' : '',
    bordered ? 'card--bordered' : '',
    'card--radius-card',
    className
  ].filter(Boolean).join(' ');

  return (
    <article className={classNames} style={style} {...props}>
      {children}
    </article>
  );
}

export function CardHeader({
  children,
  className = '',
  style,
  ...props
}) {
  return (
    <header className={`card__header ${className}`} style={style} {...props}>
      <div className="card__header-content">{children}</div>
    </header>
  );
}

export function CardContent({
  children,
  className = '',
  style,
  ...props
}) {
  return (
    <div className={`card__content ${className}`} style={style} {...props}>
      {children}
    </div>
  );
}