function normalizeText(value) {
  return value.replace(/\s+/g, " ").trim();
}

function pushWords(text, type, tokens, extra = {}) {
  for (const word of text.split(" ")) {
    if (!word) continue;
    tokens.push({ type, text: word, ...extra });
  }
}

function hasGapBefore(node) {
  const prev = node.previousSibling;
  if (!prev) return true;
  if (node.nodeType === Node.TEXT_NODE && /^\s/.test(node.textContent || "")) return true;
  if (prev.nodeType === Node.TEXT_NODE) return /\s$/.test(prev.textContent || "");
  if (prev.nodeType === Node.ELEMENT_NODE && prev.tagName === "BR") return true;
  return false;
}

function parseInline(node, tokens = []) {
  for (const child of node.childNodes) {
    const start = tokens.length;

    if (child.nodeType === Node.TEXT_NODE) {
      const text = normalizeText(child.textContent || "");
      if (text) pushWords(text, "text", tokens);
    } else if (child.nodeType === Node.ELEMENT_NODE) {
      if (child.tagName === "BR") {
        tokens.push({ type: "break" });
        continue;
      }

      if (child.tagName === "A") {
        const text = normalizeText(child.textContent || "");
        if (text) {
          pushWords(text, "link", tokens, {
            href: child.getAttribute("href") || "#",
            target: child.getAttribute("target") || "",
            project: child.dataset.project ?? ""
          });
        }
      } else {
        parseInline(child, tokens);
      }
    }

    if (start > 0 && tokens.length > start && !hasGapBefore(child)) {
      tokens[start].glue = true;
    }
  }

  return tokens;
}

export function parseSource(root) {
  const blocks = [];

  for (const child of root.children) {
    if (child.hasAttribute("data-projects-root")) {
      for (const nested of child.children) {
        const tokens = parseInline(nested, []);
        if (!tokens.length) continue;

        blocks.push({
          tag: nested.tagName,
          tokens,
          dataset: { ...nested.dataset }
        });
      }
      continue;
    }

    const tokens = parseInline(child, []);
    if (!tokens.length) continue;

    blocks.push({
      tag: child.tagName,
      tokens,
      dataset: { ...child.dataset }
    });
  }

  return blocks;
}