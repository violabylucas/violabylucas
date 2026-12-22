import { layoutContent } from "../content/layout-source.js";
import { parseSource } from "../content/parse-source.js";
import { stampRuns } from "../content/stamp-text.js";
import { applyGlyphCycle } from "../effects/glyph-cycler.js";
import {
  ensureInteractionStore,
  updateInteractionField,
  disturbTextCell
} from "../effects/interaction-field.js";
import { COLORS } from "../effects/palette.js";
import { buildAnimatedRuns } from "../effects/scramble.js";
import { createHoverPreview } from "../effects/hover-preview.js";
import { createHeroScramble } from "../effects/hero-scramble.js";

const INTRO_BLOCK_COUNT = 2;

const LAYOUT = {
  breakpointCols: 72,
  heroGapRows: 2,
  desktop: {
    topRows: 4,
    centerBiasRows: 0,
    textMaxWidth: 66,
    textOffsetCols: 0,
    rowStaggerMs: 36,
    scrambleDurationMs: 240,
    glitchStepMs: 42,
    baseScrambleIntensity: 0.82,
    minScrambleIntensity: 0.12,
    jitterChance: 0.18,
    jitterDurationMs: 150,
    dropChance: 0.07
  },
  mobile: {
    topRows: 3,
    centerBiasRows: 0,
    textMaxWidth: 34,
    textOffsetCols: 0,
    rowStaggerMs: 46,
    scrambleDurationMs: 220,
    glitchStepMs: 48,
    baseScrambleIntensity: 0.78,
    minScrambleIntensity: 0.1,
    jitterChance: 0.14,
    jitterDurationMs: 130,
    dropChance: 0.05
  }
};

function normalise(title = "") {
  return String(title).replace(/^→\s*/, "").trim().toLowerCase();
}

async function loadJson(url) {
  const response = await fetch(url);
  if (!response.ok) throw new Error(`Could not load ${url}`);
  return response.json();
}

async function injectFeatured() {
  const mount = document.querySelector("[data-featured-root]");
  if (!mount) return [];

  const [projectData, featuredData] = await Promise.all([
    loadJson("./data/projects.json"),
    loadJson("./data/featured.json")
  ]);

  const projects = Array.isArray(projectData.projects) ? projectData.projects : [];
  const byName = new Map(projects.map((project) => [normalise(project.title), project]));
  const featured = [];

  mount.innerHTML = "";

  for (const segment of featuredData.segments || []) {
    if (!segment.project) {
      mount.appendChild(document.createTextNode(segment.text ?? ""));
      continue;
    }

    const project = byName.get(normalise(segment.project));
    const label = segment.text ?? segment.label ?? normalise(segment.project);

    if (!project) {
      mount.appendChild(document.createTextNode(label));
      continue;
    }

    let index = featured.indexOf(project);
    if (index < 0) {
      featured.push(project);
      index = featured.length - 1;
    }

    const link = document.createElement("a");
    link.setAttribute("href", project.href || "#");
    link.dataset.project = String(index);
    link.textContent = label;
    mount.appendChild(link);
  }

  return featured;
}

function layoutGroup(blocks, state, layout) {
  if (!blocks.length) return [];

  const maxWidth = Math.min(state.cols - 4, layout.textMaxWidth);

  return layoutContent(blocks, state.cols, state.rows, {
    mode: "stack",
    maxWidth
  }).map((run) => ({
    ...run,
    x: run.x + layout.textOffsetCols
  }));
}

function placeAt(runs, targetY) {
  if (!runs.length) return runs;
  const firstY = Math.min(...runs.map((run) => run.y));
  const delta = targetY - firstY;
  return runs.map((run) => ({ ...run, y: run.y + delta }));
}

function buildRuns(state, context, layout) {
  const key = `${state.cols}x${state.rows}x${context.heroHeight}`;
  if (context.layoutKey === key) return context.runs;

  const lineHeight = state.m.lineHeight;
  const introBlocks = context.blocks.slice(0, INTRO_BLOCK_COUNT);
  const outroBlocks = context.blocks.slice(INTRO_BLOCK_COUNT);

  const introAtZero = placeAt(layoutGroup(introBlocks, state, layout), 0);
  const outroAtZero = placeAt(layoutGroup(outroBlocks, state, layout), 0);

  const introRows = introAtZero.length ? Math.max(...introAtZero.map((run) => run.y)) + 1 : 0;
  const outroRows = outroAtZero.length ? Math.max(...outroAtZero.map((run) => run.y)) + 1 : 0;
  const heroRows = Math.ceil(context.heroHeight / lineHeight);

  const totalRows = introRows + LAYOUT.heroGapRows + heroRows + LAYOUT.heroGapRows + outroRows;
  const startRow = Math.max(
    layout.topRows,
    Math.floor((state.rows - totalRows) / 2) + (layout.centerBiasRows || 0)
  );

  const intro = placeAt(introAtZero, startRow);
  const heroTopRow = startRow + introRows + LAYOUT.heroGapRows;
  const outroTopRow = heroTopRow + heroRows + LAYOUT.heroGapRows;
  const outro = placeAt(outroAtZero, outroTopRow);

  if (context.hero) context.hero.style.top = `${Math.round(heroTopRow * lineHeight)}px`;

  context.layoutKey = key;
  context.runs = [...intro, ...outro];

  return context.runs;
}

function bindHero(context, hero, scramble) {
  if (!hero) return;

  for (const link of hero.querySelectorAll("a")) {
    link.addEventListener("pointerenter", (event) => {
      scramble.play(link);
      if (event.pointerType === "touch") return;
      context.hoveredIndex = Number(link.dataset.project);
    });

    link.addEventListener("pointerleave", () => {
      context.hoveredIndex = -1;
    });
  }

  const measure = () => {
    context.heroHeight = Math.round(hero.getBoundingClientRect().height);
    context.layoutKey = "";
  };

  new ResizeObserver(measure).observe(hero);
  measure();
}

export async function createProjectsPage({ source }) {
  const featured = await injectFeatured();
  const blocks = parseSource(source);
  const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  const preview = createHoverPreview(document.getElementById("projects-hover-preview"));
  const hero = document.getElementById("projects-hero");
  const scramble = createHeroScramble(hero);

  const context = {
    blocks,
    featured,
    hero,
    interaction: { radiusSquared: 0, energy: 0 },
    effectCells: [],
    startedAt: 0,
    reduceMotion,
    isMobile: false,
    hoveredIndex: -1,
    heroHeight: 0,
    runs: [],
    layoutKey: "",
    lastMetrics: null
  };

  bindHero(context, hero, scramble);
  preview.hide();

  return {
    fps: 60,
    defaults: {
      background: "#000000",
      color: COLORS.base,
      weight: "400"
    },
    context,
    setup(state, buffer, runtimeContext) {
      ensureInteractionStore(runtimeContext, state.cols * state.rows);
      runtimeContext.layoutKey = "";
      if (!runtimeContext.startedAt) runtimeContext.startedAt = state.time;
    },
    updateGlobal(state, input, buffer, runtimeContext) {
      ensureInteractionStore(runtimeContext, state.cols * state.rows);
      updateInteractionField(state, input, runtimeContext);
      runtimeContext.lastMetrics = state.m;
      runtimeContext.isMobile = state.cols < LAYOUT.breakpointCols;

      if (runtimeContext.isMobile) runtimeContext.hoveredIndex = -1;
    },
    overlay(state, input, buffer, runtimeContext) {
      const layout = runtimeContext.isMobile ? LAYOUT.mobile : LAYOUT.desktop;
      const runs = buildRuns(state, runtimeContext, layout);
      const animatedRuns = buildAnimatedRuns(runs, state, runtimeContext, layout);

      stampRuns(buffer, state.cols, state.rows, animatedRuns);

      for (const run of animatedRuns) {
        for (let offset = 0; offset < run.text.length; offset += 1) {
          const x = run.x + offset;
          const y = run.y;

          if (x < 0 || x >= state.cols || y < 0 || y >= state.rows) continue;

          const index = x + y * state.cols;
          disturbTextCell(
            runtimeContext.effectCells[index],
            x,
            y,
            state,
            input,
            runtimeContext.interaction,
            buffer[index]
          );
        }
      }

      applyGlyphCycle(buffer, runtimeContext);

      if (!runtimeContext.isMobile && runtimeContext.hoveredIndex >= 0) {
        preview.show(runtimeContext.featured[runtimeContext.hoveredIndex]);
      } else {
        preview.hide();
      }
    }
  };
}