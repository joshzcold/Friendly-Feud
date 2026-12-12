import { ReactNode } from "react";

interface PanelProps {
  title?: ReactNode;
  icon?: ReactNode;
  actions?: ReactNode;
  className?: string;
  children: ReactNode;
  id?: string;
}

export default function Panel({ title, icon, actions, className = "", children, id }: PanelProps) {
  return (
    <section
      id={id}
      className={`rounded-2xl border-2 border-secondary-500 bg-secondary-200 p-4 shadow-sm ${className}`}
    >
      {(title || actions) && (
        <div className="mb-3 flex flex-row items-center justify-between gap-2">
          <h2 className="flex flex-row items-center gap-2 text-lg font-bold text-foreground">
            {icon}
            {title}
          </h2>
          {actions}
        </div>
      )}
      {children}
    </section>
  );
}
