const GLYPHS = "abcdefghijklmnopqrstuvwxyz0123456789@#%&*+=/<>";
const DURATION_MS = 520;
const STEP_MS = 45;

export function createHeroScramble(root, fontSpec = '48px "Redaction 50"') {
  if (!root) return { play() {} };

  const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  const running = new WeakMap();
  const links = [...root.querySelectorAll("a")];

  for (const link of links) {
    const label = link.textContent;
    link.setAttribute("aria-label", label);
    link.textContent = "";

    for (const part of label.split(/(\s+)/)) {
      if (!part) continue;
      if (/^\s+$/.test(part)) {
        link.appendChild(document.createTextNode(" "));
        continue;
      }
      const word = document.createElement("span");
      word.className = "hero-word";
      word.dataset.text = part;
      word.textContent = part;
      link.appendChild(word);
    }
  }

  const wordsOf = (link) => [...link.querySelectorAll(".hero-word")];

  function restore(link) {
    for (const word of wordsOf(link)) word.textContent = word.dataset.text;
  }

  function lockWidths() {
    const size = parseFloat(getComputedStyle(root).fontSize);
    for (const word of root.querySelectorAll(".hero-word")) {
      word.style.width = "";
      word.textContent = word.dataset.text;
      word.style.width = `${Math.ceil((word.getBoundingClientRect().width / size) * 100) / 100}em`;
    }
  }

  function play(link, delay = 0) {
    if (reduceMotion) return;
    cancelAnimationFrame(running.get(link) || 0);

    const list = wordsOf(link);
    const total = list.reduce((sum, word) => sum + word.dataset.text.length, 0);
    const start = performance.now() + delay;
    let lastStep = -Infinity;

    const frame = (now) => {
      if (now < start) {
        running.set(link, requestAnimationFrame(frame));
        return;
      }

      const progress = Math.min(1, (now - start) / DURATION_MS);
      if (progress >= 1) {
        restore(link);
        running.delete(link);
        return;
      }

      if (now - lastStep >= STEP_MS) {
        lastStep = now;
        const resolved = Math.floor(total * progress);
        let seen = 0;

        for (const word of list) {
          let out = "";
          for (const char of word.dataset.text) {
            out += seen < resolved ? char : GLYPHS[Math.floor(Math.random() * GLYPHS.length)];
            seen += 1;
          }
          word.textContent = out;
        }
      }

      running.set(link, requestAnimationFrame(frame));
    };

    running.set(link, requestAnimationFrame(frame));
  }

  Promise.resolve(document.fonts?.load(fontSpec))
    .catch(() => {})
    .then(() => document.fonts?.ready)
    .then(() => {
      lockWidths();
      links.forEach((link, index) => play(link, index * 140));
    });

  return { play };
}