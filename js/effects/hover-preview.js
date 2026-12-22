const DEFAULTS = {
  opacity: 0.52,
  widthVw: 0.82,
  minWidthPx: 420,
  maxWidthPx: 1920,
  maxHeightVh: 0.82,
  maxWidthVw: 0.92
};

function clamp(value, min, max) {
  return Math.max(min, Math.min(max, value));
}

export function slugifyTitle(title = "") {
  return String(title)
    .replace(/^→\s*/, "")
    .toLowerCase()
    .replace(/&/g, "and")
    .replace(/[^\p{L}\p{N}]+/gu, "-")
    .replace(/^-+|-+$/g, "");
}

export function getThumbnailSrc(project) {
  if (project.thumbnail) return project.thumbnail;
  const slug = slugifyTitle(project.title || "");
  return slug ? `./data/thumbnails/${slug}.webp` : "";
}

export function getMediaType(project, src) {
  if (project.mediaType) return project.mediaType;
  if (/\.(mp4|webm|ogg|ogv|mov|m4v)$/i.test(src)) return "video";
  return "image";
}

function parseAspectRatioValue(value) {
  if (typeof value === "number" && Number.isFinite(value) && value > 0) return value;
  if (typeof value !== "string") return null;

  const normalized = value.trim();
  if (!normalized) return null;

  const numeric = Number(normalized);
  if (Number.isFinite(numeric) && numeric > 0) return numeric;

  const match = normalized.match(/^(\d+(?:\.\d+)?)\s*[:/x]\s*(\d+(?:\.\d+)?)$/i);
  if (!match) return null;

  const width = Number(match[1]);
  const height = Number(match[2]);
  if (!width || !height) return null;

  return width / height;
}

export function getProjectAspectRatio(project, fallback = 16 / 9) {
  return parseAspectRatioValue(project?.thumbnailAspectRatio) || fallback;
}

function createMediaNode(project, src, type) {
  let node;

  if (type === "video") {
    node = document.createElement("video");
    node.src = src;
    node.autoplay = true;
    node.muted = true;
    node.loop = true;
    node.playsInline = true;
  } else {
    node = document.createElement("img");
    node.src = src;
    node.alt = `${project.title || "project"} preview`;
    node.decoding = "async";
  }

  node.className = "projects-hover-preview__asset";
  return node;
}

export function createHoverPreview(mount, options = {}) {
  const settings = { ...DEFAULTS, ...options };
  const nodes = new Map();
  let activeKey = "";
  let signature = "";
  let visible = false;

  function hide() {
    if (!mount || !visible) return;
    visible = false;
    signature = "";
    mount.classList.remove("is-visible");
    mount.hidden = true;
  }

  function show(project) {
    if (!mount || !project) {
      hide();
      return;
    }

    const src = getThumbnailSrc(project);
    if (!src) {
      hide();
      return;
    }

    const type = getMediaType(project, src);
    const key = `${type}|${src}`;

    if (key !== activeKey) {
      let node = nodes.get(key);
      if (!node) {
        node = createMediaNode(project, src, type);
        nodes.set(key, node);
      }
      mount.replaceChildren(node);
      activeKey = key;
      if (type === "video") node.play?.().catch(() => {});
    }

    const aspect = getProjectAspectRatio(project, 16 / 9);

    let width = Math.round(
      clamp(window.innerWidth * settings.widthVw, settings.minWidthPx, settings.maxWidthPx)
    );
    let height = Math.round(width / aspect);

    const maxHeight = Math.round(window.innerHeight * settings.maxHeightVh);
    if (height > maxHeight) {
      height = maxHeight;
      width = Math.round(height * aspect);
    }

    const maxWidth = Math.round(window.innerWidth * settings.maxWidthVw);
    if (width > maxWidth) {
      width = maxWidth;
      height = Math.round(width / aspect);
    }

    const left = Math.round((window.innerWidth - width) / 2);
    const top = Math.round((window.innerHeight - height) / 2);

    const nextSignature = `${key}|${left}|${top}|${width}|${height}`;
    if (visible && nextSignature === signature) return;

    signature = nextSignature;
    visible = true;

    mount.hidden = false;
    mount.classList.add("is-visible");
    mount.style.left = `${left}px`;
    mount.style.top = `${top}px`;
    mount.style.width = `${width}px`;
    mount.style.height = `${height}px`;
    mount.style.opacity = String(settings.opacity);
  }

  return { show, hide };
}