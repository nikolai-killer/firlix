import type { MouseEventHandler } from "react";
import { Button } from "../../components/Button";

interface TableDeleteButtonProps {
  label: string;
  disabled: boolean;
  onClick: MouseEventHandler<HTMLButtonElement>;
}

export function TableDeleteButton({ label, disabled, onClick }: TableDeleteButtonProps) {
  return (
    <Button
      type="button"
      variant="danger"
      className="icon-button"
      aria-label={label}
      title={label}
      disabled={disabled}
      onClick={onClick}
    >
      <svg viewBox="0 0 24 24" aria-hidden="true" focusable="false">
        <path d="M3 6h18" />
        <path d="M8 6V4h8v2" />
        <path d="m19 6-1 14H6L5 6" />
        <path d="M10 11v5M14 11v5" />
      </svg>
    </Button>
  );
}
