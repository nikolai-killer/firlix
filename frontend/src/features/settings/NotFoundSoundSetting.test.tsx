import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { LocaleProvider } from "../../i18n/LocaleContext";
import { NotFoundSoundSetting } from "./NotFoundSoundSetting";

function jsonResponse(body: unknown) {
  return new Response(JSON.stringify(body), { headers: { "Content-Type": "application/json" } });
}

describe("NotFoundSoundSetting", () => {
  beforeEach(() => vi.stubGlobal("fetch", vi.fn()));

  it("loads the stored choice and saves an allowlisted sound selection", async () => {
    vi.mocked(fetch)
      .mockResolvedValueOnce(jsonResponse({ soundKey: "fail1" }))
      .mockResolvedValueOnce(jsonResponse({ soundKey: "fail3" }));
    const user = userEvent.setup();
    render(<LocaleProvider initialLocale="en"><NotFoundSoundSetting csrfToken="csrf" /></LocaleProvider>);

    const select = await screen.findByRole("combobox", { name: /scan failure sound/i });
    expect(select).toHaveValue("fail1");
    await user.selectOptions(select, "fail3");

    await waitFor(() => expect(fetch).toHaveBeenCalledTimes(2));
    expect(fetch).toHaveBeenLastCalledWith(
      expect.stringMatching(/\/api\/v1\/preferences\/not-found-sound$/),
      expect.objectContaining({
        method: "PUT",
        body: JSON.stringify({ soundKey: "fail3" }),
      }),
    );
    expect(new Headers(vi.mocked(fetch).mock.calls.at(-1)?.[1]?.headers).get("X-CSRF-Token")).toBe("csrf");
    expect(await screen.findByText(/sound saved/i)).toBeInTheDocument();
  });

  it.each(["de", "en"] as const)("uses the same sound names in %s", async (locale) => {
    vi.mocked(fetch).mockResolvedValueOnce(jsonResponse({ soundKey: "fail1" }));
    render(<LocaleProvider initialLocale={locale}><NotFoundSoundSetting csrfToken="csrf" /></LocaleProvider>);

    expect(await screen.findByRole("option", { name: "Windows Error" })).toBeInTheDocument();
    expect(screen.getByRole("option", { name: "Buzzer" })).toBeInTheDocument();
    expect(screen.getByRole("option", { name: "Failure" })).toBeInTheDocument();
  });
});
