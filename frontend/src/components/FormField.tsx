import { Children, cloneElement, isValidElement } from "react";
import type { ReactElement, ReactNode } from "react";

interface FormFieldProps {
  id: string;
  label: string;
  hint?: string;
  error?: string;
  children: ReactNode;
}

export function FormField({ id, label, hint, error, children }: FormFieldProps) {
  const hintId = hint ? `${id}-hint` : undefined;
  const errorId = error ? `${id}-error` : undefined;
  const describedBy = fieldDescriptionIds(id, hint, error);
  const accessibleChildren = Children.map(children, (child) => {
    if (
      !isValidElement(child) ||
      typeof child.type !== "string" ||
      !["input", "select", "textarea"].includes(child.type)
    ) {
      return child;
    }

    const props = child.props as Record<string, unknown>;
    const existingIds = typeof props["aria-describedby"] === "string"
      ? (props["aria-describedby"] as string).split(/\s+/).filter(Boolean)
      : [];
    const descriptionIds = [...new Set([...existingIds, ...(describedBy?.split(" ") ?? [])])];
    return cloneElement(child as ReactElement<Record<string, unknown>>, {
      id: typeof props.id === "string" ? props.id : id,
      "aria-describedby": descriptionIds.length ? descriptionIds.join(" ") : undefined,
      "aria-errormessage": errorId ?? props["aria-errormessage"],
      "aria-invalid": error ? true : props["aria-invalid"],
    });
  });

  return (
    <div className={`form-field${error ? " form-field--error" : ""}`}>
      <label className="form-field__label" htmlFor={id}>{label}</label>
      {accessibleChildren}
      {hint && <p className="form-field__hint" id={hintId}>{hint}</p>}
      {error && <p className="form-field__error" id={errorId} role="alert">{error}</p>}
    </div>
  );
}

export function fieldDescriptionIds(id: string, hint?: string, error?: string): string | undefined {
  const ids = [hint ? `${id}-hint` : null, error ? `${id}-error` : null].filter(Boolean);
  return ids.length ? ids.join(" ") : undefined;
}
