import type { ButtonHTMLAttributes, InputHTMLAttributes, ReactNode } from "react";

export function BrandMark({ size = 40 }: { size?: number }) {
  return (
    <div
      aria-label="Quepii"
      style={{
        width: size,
        height: size,
        borderRadius: size * 0.28,
        background: "var(--qp-accent)",
      }}
    />
  );
}

export function Button({
  children,
  variant = "primary",
  ...props
}: ButtonHTMLAttributes<HTMLButtonElement> & {
  variant?: "primary" | "ghost" | "danger";
}) {
  const backgrounds = {
    primary: "linear-gradient(180deg, var(--qp-accent), var(--qp-accent-dim))",
    ghost: "transparent",
    danger: "linear-gradient(180deg, #f07878, var(--qp-danger))",
  };
  return (
    <button
      {...props}
      style={{
        border: variant === "ghost" ? "1px solid rgba(255,255,255,0.15)" : "none",
        background: backgrounds[variant],
        color: variant === "ghost" ? "var(--qp-ink)" : "var(--qp-accent-ink)",
        borderRadius: 999,
        padding: "0.7rem 1.15rem",
        minHeight: 44,
        fontWeight: 650,
        fontFamily: "var(--qp-font-body)",
        cursor: props.disabled ? "not-allowed" : "pointer",
        opacity: props.disabled ? 0.6 : 1,
        transition: "transform var(--qp-motion-fast, 140ms) ease",
        ...((props.style as object) ?? {}),
      }}
    >
      {children}
    </button>
  );
}

export function TextField({
  label,
  id,
  ...props
}: InputHTMLAttributes<HTMLInputElement> & { label?: string }) {
  const inputId = id ?? (label ? `qp-${label.replace(/\s+/g, "-").toLowerCase()}` : undefined);
  return (
    <label
      style={{
        display: "grid",
        gap: "0.35rem",
        fontSize: "0.9rem",
        color: "var(--qp-ink-muted)",
      }}
    >
      {label ? <span>{label}</span> : null}
      <input
        id={inputId}
        {...props}
        style={{
          width: "100%",
          borderRadius: varRadius(),
          border: "1px solid rgba(255,255,255,0.12)",
          background: "rgba(255,255,255,0.04)",
          color: "var(--qp-ink)",
          padding: "0.85rem 1rem",
          fontSize: "1rem",
          fontFamily: "var(--qp-font-body)",
          outline: "none",
          minHeight: "44px",
          ...((props.style as object) ?? {}),
        }}
      />
    </label>
  );
}

export function Panel({
  title,
  children,
  wide = false,
}: {
  title?: string;
  children: ReactNode;
  wide?: boolean;
}) {
  return (
    <section
      style={{
        width: wide ? "min(880px, 100%)" : "min(440px, 100%)",
        padding: "var(--qp-space-5)",
        borderRadius: "calc(var(--qp-radius) + 4px)",
        background: "var(--qp-bg-1)",
        border: "1px solid var(--qp-border)",
        boxShadow: "var(--qp-shadow-card)",
      }}
    >
      {title ? (
        <h2
          style={{
            margin: "0 0 1rem",
            fontFamily: "var(--qp-font-display)",
            fontWeight: 550,
            fontSize: "1.6rem",
          }}
        >
          {title}
        </h2>
      ) : null}
      {children}
    </section>
  );
}

function varRadius() {
  return "var(--qp-radius)" as unknown as number;
}
