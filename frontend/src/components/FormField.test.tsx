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
});
