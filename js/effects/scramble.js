const GLITCH_GLYPHS = "@#%&*+=-_.:/\\|<>[]{}01█▓▒░";

function clamp(value, min, max) {
  return Math.max(min, Math.min(max, value));
}

function signalNoise(seed) {
  const value = Math.sin(seed) * 10000;
  return value - Math.floor(value);
}

function pickGlyph(seed) {
  const index = Math.floor(signalNoise(seed) * GLITCH_GLYPHS.length);
  return GLITCH_GLYPHS[index] || GLITCH_GLYPHS[0];
}

function scrambleRunText(run, frame, progress, layout) {
  const intensity = clamp(
    layout.minScrambleIntensity + (1 - progress) * layout.baseScrambleIntensity,
    0,
    1
  );

  let result = "";

  for (let index = 0; index < run.text.length; index += 1) {
    const char = run.text[index];

    if (char === " ") {
      result += " ";
      continue;
    }

    const seed = run.x * 17 + run.y * 131 + index * 37 + frame * 53;
    const value = signalNoise(seed);

    if (value < intensity) {
      result += pickGlyph(seed + frame * 7);
      continue;
    }

    if (/[a-z]/i.test(char) && value < intensity + 0.08) {
      result += char.toUpperCase();
      continue;
    }

    result += char;
  }

  return result;
}

export function buildAnimatedRuns(runs, state, context, layout) {
  if (context.reduceMotion || !runs.length) return runs;

  const elapsed = state.time - context.startedAt;
  const frame = Math.floor(elapsed / layout.glitchStepMs);
  const minY = Math.min(...runs.map((run) => run.y));

  return runs.flatMap((run) => {
    const rowStart = (run.y - minY) * layout.rowStaggerMs;
    const rowElapsed = elapsed - rowStart;

    if (rowElapsed <= 0) return [];

    if (rowElapsed < layout.scrambleDurationMs) {
      const progress = clamp(rowElapsed / layout.scrambleDurationMs, 0, 1);
      const flickerSeed = run.x * 29 + run.y * 211 + frame * 17;

      if (signalNoise(flickerSeed) < layout.dropChance * (1 - progress)) {
        return [];
      }

      const jitterActive =
        rowElapsed < layout.jitterDurationMs &&
        signalNoise(flickerSeed + 11) < layout.jitterChance;

      const jitterX = jitterActive
        ? (signalNoise(flickerSeed + 23) < 0.5 ? -1 : 1)
        : 0;

      return [
        {
          ...run,
          x: run.x + jitterX,
          text: scrambleRunText(run, frame, progress, layout)
        }
      ];
    }

    return [run];
  });
}