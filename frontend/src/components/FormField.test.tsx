import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { FormField } from "./FormField";

describe("FormField accessibility", () => {
  it("connects hint and validation text to the control", () => {
    render(
      <FormField id="operator-name" label="Operator name" hint="Use your configured username." error="Username is required.">
        <input id="operator-name" />
      </FormField>,
    );

    const control = screen.getByRole("textbox", { name: "Operator name" });
    expect(control).toHaveAttribute("aria-describedby", "operator-name-hint operator-name-error");
    expect(control).toHaveAttribute("aria-errormessage", "operator-name-error");
    expect(control).toHaveAttribute("aria-invalid", "true");
  });

  it("preserves existing descriptions and applies the field id when missing", () => {
    render(
      <FormField id="barcode" label="Barcode" hint="Scan or type the EAN.">
        <input aria-describedby="format-help" />
      </FormField>,
    );

    const control = screen.getByRole("textbox", { name: "Barcode" });
    expect(control).toHaveAttribute("id", "barcode");
    expect(control).toHaveAttribute("aria-describedby", "format-help barcode-hint");
  });

  it("keeps a field action in its own layout slot alongside the control", () => {
    render(
      <FormField id="supplier-file" label="Supplier file" hint="CSV header format." action={<button type="submit">Preview</button>}>
        <input id="supplier-file" type="file" />
      </FormField>,
    );

    const control = screen.getByLabelText("Supplier file");
    const field = screen.getByText("Supplier file").closest(".form-field");
    expect(control).toHaveAttribute("aria-describedby", "supplier-file-hint");
    expect(field).toHaveClass("form-field--with-action");
    expect(screen.getByRole("button", { name: "Preview" }).parentElement).toHaveClass("form-field__action");
    expect(screen.getByText("CSV header format.").parentElement).toHaveClass("form-field__support");
  });
});
