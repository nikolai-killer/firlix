import { afterEach, describe, expect, it, vi } from "vitest";
import { playNotFoundSound } from "./soundPlayer";

describe("playNotFoundSound", () => {
  afterEach(() => vi.unstubAllGlobals());

  it("plays only an allowlisted asset path", () => {
    const play = vi.fn().mockResolvedValue(undefined);
    const audioInstances: { src: string; play: typeof play }[] = [];
    class FakeAudio {
      src: string;
      play = play;
      constructor(src: string) {
        this.src = src;
        audioInstances.push(this);
      }
    }
    vi.stubGlobal("Audio", FakeAudio);

    playNotFoundSound("fail2");
    playNotFoundSound("https://example.invalid/audio.mp3");

    expect(audioInstances).toHaveLength(1);
    expect(audioInstances[0].src).toBe("/sounds/fail2.mp3");
    expect(play).toHaveBeenCalledTimes(1);
  });
});
