import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { execFileSync } from "node:child_process";
import { createCanvas, GlobalFonts, loadImage } from "@napi-rs/canvas";
import {
  BRAND,
  EXERCISES,
  FORMATS,
  PHOTO_BLOCKLIST,
  PHOTO_REPEAT_DAYS,
  SCENES,
  USE_EXERCISE_IMAGES,
  WEEKLY_SCHEDULE,
  buildPrompt,
  findExercise,
} from "./content.js";

const WIDTH = 1080;
const HEIGHT = 1350;
const REEL_HEIGHT = 1920;
const MARGIN = 96; // Instagram trims the sides in the profile grid
const FONT_FILE = path.resolve("assets/rajdhani-v17-latin-600.woff2");
const FONT_EXISTS = fs.existsSync(FONT_FILE);
const REGISTERED_FAMILY = FONT_EXISTS
  ? GlobalFonts.registerFromPath(FONT_FILE, "Rajdhani")
  : null;
const FONT_FAMILY =
  (typeof REGISTERED_FAMILY === "string" && REGISTERED_FAMILY) ||
  (FONT_EXISTS ? "Rajdhani" : "sans-serif");

// PREVIEW=1 renders a sample carousel locally with plain backgrounds:
// no Gemini, Unsplash or Google Drive calls. Good for checking the design.
const PREVIEW = process.env.PREVIEW === "1";

// App screenshots in assets/app: which name shows what
const APP_SCREENS = {
  dashboard: "rank, streak and days to the next rank",
  mission: "the five rounds of the daily mission",
  timer: "a workout running",
  "rank-up": "a new rank earned",
};

console.log("Rajdhani font exists:", FONT_EXISTS, "family:", FONT_FAMILY);

// ---------------------------------------------------------------------------
// Topic selection
// ---------------------------------------------------------------------------

function readHistory() {
  const filePath = path.resolve("history.json");
  if (!fs.existsSync(filePath)) return { used: {}, log: [], images: [] };
  const parsed = JSON.parse(fs.readFileSync(filePath, "utf8"));
  // Older history files only had a flat usedTopics list; those topics now
  // belong to the old system, so each format simply starts fresh.
  return {
    used: parsed.used && typeof parsed.used === "object" ? parsed.used : {},
    log: Array.isArray(parsed.log) ? parsed.log : [],
    // Photos already used: [{ id, date }]
    images: Array.isArray(parsed.images) ? parsed.images : [],
  };
}

function saveHistory(data) {
  fs.writeFileSync(
    path.resolve("history.json"),
    JSON.stringify(data, null, 2) + "\n"
  );
}

const WEEKDAY_INDEX = { Sun: 0, Mon: 1, Tue: 2, Wed: 3, Thu: 4, Fri: 5, Sat: 6 };

function torontoWeekday(date = new Date()) {
  // Ask for the weekday name in Toronto directly. Older code turned a formatted
  // date string back into a Date, which depends on the server's Node version.
  const name = new Intl.DateTimeFormat("en-US", {
    timeZone: "America/Toronto",
    weekday: "short",
  }).format(date);
  const index = WEEKDAY_INDEX[name];
  if (index === undefined) throw new Error(`Could not work out weekday (got "${name}")`);
  return index;
}

function torontoDate(date = new Date()) {
  return date.toLocaleDateString("en-CA", { timeZone: "America/Toronto" });
}

// Weeks since a fixed Monday, so the count only changes on Mondays.
function weekNumber(dateTag) {
  return Math.floor((Date.parse(dateTag) - Date.parse("2026-01-05")) / (7 * 86400000));
}

function daysBetween(from, to) {
  return Math.round((Date.parse(to) - Date.parse(from)) / 86400000);
}

function todaysFormat(date = new Date()) {
  const override = (process.env.FORMAT || "").trim();
  if (override) {
    if (!FORMATS[override]) {
      throw new Error(`Unknown FORMAT "${override}". Use one of: ${Object.keys(FORMATS).join(", ")}`);
    }
    return override;
  }
  const slot = WEEKLY_SCHEDULE[torontoWeekday(date)];
  // Two formats on one day take turns by week.
  const format = Array.isArray(slot) ? slot[weekNumber(torontoDate(date)) % slot.length] : slot;
  if (!FORMATS[format]) throw new Error(`No format scheduled for weekday ${torontoWeekday(date)}`);
  return format;
}

function pickNextTopic(formatKey, history, driveUsed = []) {
  const topics = FORMATS[formatKey].topics;
  const used = new Set(
    [...(history.used[formatKey] || []), ...driveUsed].map((t) => t.toLowerCase())
  );
  const remaining = topics.filter((t) => !used.has(t.toLowerCase()));
  const cycleReset = remaining.length === 0;
  if (!cycleReset) return { topic: remaining[0], cycleReset };
  // All used: start again with the one posted longest ago.
  const lastUsed = (t) => (history.log || []).filter((e) => e.topic === t).at(-1)?.date || "";
  const oldestFirst = [...topics].sort((a, b) => lastUsed(a).localeCompare(lastUsed(b)));
  return { topic: oldestFirst[0], cycleReset };
}

// ---------------------------------------------------------------------------
// Content generation (Gemini)
// ---------------------------------------------------------------------------

async function generateCarouselPlan(formatKey, topic) {
  const { GoogleGenAI, Type } = await import("@google/genai");
  const ai = new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY?.trim() });
  const models = ["gemini-3.5-flash-lite", "gemini-3.6-flash"];
  const attemptsPerModel = 2;
  const prompt = buildPrompt(formatKey, topic);

  const schemaConfig = {
    responseMimeType: "application/json",
    responseSchema: {
      type: Type.OBJECT,
      properties: {
        topic: { type: Type.STRING },
        hook: { type: Type.STRING },
        caption: { type: Type.STRING },
        hashtags: { type: Type.ARRAY, items: { type: Type.STRING } },
        slides: {
          type: Type.ARRAY,
          items: {
            type: Type.OBJECT,
            properties: {
              headline: { type: Type.STRING },
              body: { type: Type.STRING },
              scene: { type: Type.STRING, enum: ["none", ...Object.keys(SCENES)] },
              screen: { type: Type.STRING, enum: ["none", ...Object.keys(APP_SCREENS)] },
            },
            required: ["headline", "body", "scene", "screen"],
          },
        },
      },
      required: ["topic", "hook", "caption", "hashtags", "slides"],
    },
  };

  let lastError;
  let usable = null;
  for (const model of models) {
    for (let attempt = 1; attempt <= attemptsPerModel; attempt++) {
      try {
        const response = await ai.models.generateContent({
          model,
          contents: prompt,
          config: { ...schemaConfig, abortSignal: AbortSignal.timeout(30000) },
        });
        const parsed = JSON.parse(response.text);
        if (!Array.isArray(parsed.slides) || parsed.slides.length < 5) {
          throw new Error(`Expected 5 slides, got ${parsed.slides?.length}`);
        }
        const plan = normalizePlan(parsed, formatKey, topic);
        const problems = planProblems(plan);
        if (problems.length === 0) return plan;
        // Ask again, but keep this one in case no attempt is perfect.
        if (!usable || problems.length < usable.problems.length) usable = { plan, problems };
        console.warn(`[${model}] attempt ${attempt}: asking again (${problems.join("; ")})`);
      } catch (err) {
        lastError = err;
        const msg = err?.message || String(err);
        console.warn(`[${model}] attempt ${attempt}/${attemptsPerModel} failed: ${msg}`);
        if (msg.includes("404")) break;
        await new Promise((r) => setTimeout(r, 3000 * attempt + Math.random() * 1000));
      }
    }
  }
  if (usable && !usable.problems.some((p) => p.startsWith("rank"))) return usable.plan;
  throw lastError || new Error(`Gemini kept breaking the rules: ${usable?.problems.join("; ")}`);
}

const APOSTROPHES = {
  cant: "can't", dont: "don't", doesnt: "doesn't", didnt: "didn't", isnt: "isn't", arent: "aren't",
  wasnt: "wasn't", wouldnt: "wouldn't", couldnt: "couldn't", shouldnt: "shouldn't", havent: "haven't",
  hasnt: "hasn't", youre: "you're", youve: "you've", youll: "you'll", theyre: "they're", thats: "that's",
};

function fixApostrophes(text) {
  return String(text)
    .replace(/[\u2018\u2019]/g, "'")
    .replace(new RegExp(`\\b(${Object.keys(APOSTROPHES).join("|")})\\b`, "gi"), (word) => {
      const fixed = APOSTROPHES[word.toLowerCase()];
      if (word === word.toUpperCase()) return fixed.toUpperCase();
      return word[0] === word[0].toUpperCase() ? fixed[0].toUpperCase() + fixed.slice(1) : fixed;
    });
}

// Things a post must not have. Any of these makes the bot ask Gemini again.
function planProblems(plan) {
  const problems = [];
  const slideText = plan.slides.map((s) => `${s.headline}\n${s.body}`).join("\n");
  if (/\bswipe\b/i.test(slideText)) problems.push('"swipe" on a slide');
  if (/link in bio/i.test(slideText)) problems.push('"link in bio" on a slide');
  if (/\b(commander|captain|colonel|lieutenant|major general|brigadier)\b/i.test(`${slideText}\n${plan.caption}`)) {
    problems.push("rank that is not in the app");
  }
  plan.slides.forEach((s, i) => {
    if (s.headline.split(/\s+/).length > 12) problems.push(`slide ${i + 1} headline too long`);
    if (s.body.split(/\s+/).length > 45) problems.push(`slide ${i + 1} text too long`);
  });
  return problems;
}

// One request per caption: drop any extra ones, then end with the format's own line.
function oneRequest(caption, ask) {
  const extra = /link in bio|\b(save|share|send|bookmark) this\b|^\W*(comment|tag|follow|drop your)\b/i;
  const kept = fixApostrophes(caption)
    .replace(/\\n/g, "\n")
    .split("\n")
    .filter((line) => !extra.test(line.trim()))
    .join("\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
  return `${kept}\n\n${ask}`;
}

function normalizePlan(parsed, formatKey, topic) {
  const tags = (Array.isArray(parsed.hashtags) ? parsed.hashtags : [])
    .map((tag) => String(tag).trim().replace(/^#+/, "").replace(/\s+/g, ""))
    .filter(Boolean)
    .map((t) => `#${t.toLowerCase()}`);
  const unique = [...new Set(["#bisonarmy", ...tags])].slice(0, 5);

  return {
    ...parsed,
    caption: oneRequest(parsed.caption || "", FORMATS[formatKey].ask),
    topic,
    format: formatKey,
    hashtags: unique,
    slides: parsed.slides.slice(0, 5).map((s) => ({
      headline: fixApostrophes(s.headline || "").trim().toUpperCase(),
      // Models sometimes send a literal backslash-n instead of a newline
      body: fixApostrophes(s.body || "").replace(/\\n/g, "\n").trim(),
      scene: SCENES[s.scene] ? s.scene : null,
      screen: APP_SCREENS[s.screen] ? s.screen : null,
    })),
  };
}

// ---------------------------------------------------------------------------
// Photos (Unsplash)
// ---------------------------------------------------------------------------

function appendUtmParams(rawUrl, appName = "ig-carousel-bot") {
  if (!rawUrl) return "https://unsplash.com";
  const sep = rawUrl.includes("?") ? "&" : "?";
  return `${rawUrl}${sep}utm_source=${encodeURIComponent(appName)}&utm_medium=referral`;
}

// Words from Unsplash's own description of the photo.
function photoWords(photo) {
  const tags = (photo.tags || []).map((t) => t?.title || "");
  return [photo.alt_description, photo.description, ...tags].filter(Boolean).join(" . ").toLowerCase();
}

function hasWord(text, word) {
  return new RegExp(`\\b${word.replace(/[-]/g, "\\-")}\\b`, "i").test(text);
}

export function photoFits(photo, scene) {
  // The main description decides. Tags alone are often wrong.
  const main = [photo.alt_description, photo.description].filter(Boolean).join(" . ").toLowerCase();
  if (!scene.must.some((w) => hasWord(main, w))) return false;
  if (scene.all && !hasWord(photoWords(photo), scene.must[0])) return false;
  return !PHOTO_BLOCKLIST.some((w) => hasWord(photoWords(photo), w));
}

// A cover photo that fits the scene and was not used recently, or null.
async function fetchUnsplashPhoto(sceneKey, blockedIds) {
  const accessKey = process.env.UNSPLASH_ACCESS_KEY?.trim();
  if (!accessKey) return null;
  const headers = { Authorization: `Client-ID ${accessKey}` };
  const scene = SCENES[sceneKey];

  const res = await fetch(
    `https://api.unsplash.com/search/photos?query=${encodeURIComponent(scene.query)}` +
      `&per_page=30&orientation=portrait&content_filter=high`,
    { headers, signal: AbortSignal.timeout(20000) }
  );
  if (!res.ok) throw new Error(`Unsplash request failed (${res.status}) for "${scene.query}"`);
  const results = (await res.json()).results || [];
  const photo = results.find((p) => !blockedIds.has(`unsplash:${p.id}`) && photoFits(p, scene));
  const imageUrl = photo?.urls?.regular || photo?.urls?.full;
  if (!imageUrl) return null;

  const imgRes = await fetch(imageUrl, { signal: AbortSignal.timeout(30000) });
  if (!imgRes.ok) throw new Error(`Failed to download Unsplash image (${imgRes.status})`);
  if (photo.links?.download_location) {
    await fetch(photo.links.download_location, { headers }).catch(() => {});
  }

  const photographerName = photo.user?.name || "Unsplash Photographer";
  const profileUrl = appendUtmParams(photo.user?.links?.html || "https://unsplash.com");
  return {
    id: `unsplash:${photo.id}`,
    buffer: Buffer.from(await imgRes.arrayBuffer()),
    creditLine: `Slide 1: Photo by ${photographerName} on Unsplash (${profileUrl})`,
  };
}

// ---------------------------------------------------------------------------
// Choosing the picture for each slide
// ---------------------------------------------------------------------------

// Bison Army's own cover photos, used before any stock photo.
const OWN_PHOTOS = ["runner-sunrise", "plank-dark", "push-up-dusk"];

// Which app screen closes each kind of post, best one first.
const LAST_SCREEN = {
  mission: ["timer", "mission"],
  mistakes: ["timer", "mission"],
  progression: ["mission", "timer"],
  rank_test: ["rank-up", "dashboard"],
  challenge: ["dashboard", "rank-up"],
  myth: ["mission", "dashboard"],
  mindset: ["dashboard", "rank-up"],
  app: ["dashboard", "rank-up", "mission", "timer"],
};

const TEACHING = new Set(["mission", "mistakes", "progression", "rank_test", "challenge", "myth"]);

function assetPath(folder, name) {
  return path.resolve("assets", folder, `${name}.webp`);
}

// Returns one visual per slide: { type: "exercise" | "screen" | "photo" | "none" }.
// Rule: a picture has to match the words. If nothing matches, plain background.
async function chooseVisuals(plan, history, dateTag, { online = true } = {}) {
  const visuals = plan.slides.map(() => ({ type: "none" }));
  const last = plan.slides.length - 1;
  const usedExercises = new Set();
  const usedScreens = new Set();

  // App screens chosen for the slides of an "app" post
  if (plan.format === "app") {
    plan.slides.slice(0, last).forEach((slide, i) => {
      if (slide.screen && !usedScreens.has(slide.screen)) {
        visuals[i] = { type: "screen", name: slide.screen };
        usedScreens.add(slide.screen);
      }
    });
  }

  // Last slide: always the app
  const options = LAST_SCREEN[plan.format];
  const turn = history.log.filter((e) => e.format === plan.format).length;
  const fresh = options.filter((s) => !usedScreens.has(s));
  const pool = plan.format === "app" ? fresh : options;
  visuals[last] = { type: "screen", name: pool[plan.format === "app" ? 0 : turn % pool.length] };

  // Exercise drawings, only when the slide (or the topic, for the cover) names that exercise
  if (USE_EXERCISE_IMAGES && TEACHING.has(plan.format)) {
    for (let i = 0; i < last; i++) {
      const slide = plan.slides[i];
      const text = i === 0 ? `${plan.topic}\n${slide.headline}\n${slide.body}` : `${slide.headline}\n${slide.body}`;
      const id = findExercise(text, usedExercises);
      if (id && fs.existsSync(assetPath("exercises", id))) {
        visuals[i] = { type: "exercise", name: id };
        usedExercises.add(id);
      }
    }
  }

  // Cover photo when there is no drawing and no app screen
  if (visuals[0].type === "none") {
    const blocked = new Set(
      history.images.filter((e) => daysBetween(e.date, dateTag) < PHOTO_REPEAT_DAYS).map((e) => e.id)
    );
    const own = plan.format === "mindset" ? OWN_PHOTOS.find((n) => !blocked.has(`own:${n}`)) : null;
    if (own) {
      visuals[0] = { type: "photo", id: `own:${own}`, buffer: fs.readFileSync(assetPath("photos", own)) };
    } else if (online) {
      const wanted = plan.slides[0].scene;
      const others = Object.keys(SCENES).filter((k) => k !== wanted);
      const start = weekNumber(dateTag) % others.length;
      const backup = plan.format === "mindset" ? others[start] : null;
      for (const scene of [wanted, backup].filter(Boolean)) {
        try {
          const photo = await fetchUnsplashPhoto(scene, blocked);
          if (photo) {
            visuals[0] = { type: "photo", ...photo };
            break;
          }
          console.log(`No new, matching photo for "${scene}".`);
        } catch (err) {
          // A missing photo should never cost the whole post.
          console.warn(`Photo skipped: ${err.message}`);
        }
      }
    }
  }
  return visuals;
}

// ---------------------------------------------------------------------------
// Slide rendering
// ---------------------------------------------------------------------------

function font(size) {
  return `600 ${size}px "${FONT_FAMILY}", sans-serif`;
}

// Wrap text (respecting explicit \n line breaks) to a max width.
function wrapLines(ctx, text, maxWidth) {
  const out = [];
  for (const para of String(text).split("\n")) {
    const words = para.trim().split(/\s+/).filter(Boolean);
    if (words.length === 0) continue;
    let line = "";
    for (const word of words) {
      const test = line ? `${line} ${word}` : word;
      if (ctx.measureText(test).width > maxWidth && line) {
        out.push({ text: line });
        line = word;
      } else {
        line = test;
      }
    }
    out.push({ text: line, paraEnd: true });
  }
  return out;
}

// Shrink font size until the block fits within maxHeight.
function fitBlock(ctx, text, maxWidth, maxHeight, startSize, minSize, lineRatio) {
  for (let size = startSize; size >= minSize; size -= 2) {
    ctx.font = font(size);
    const lines = wrapLines(ctx, text, maxWidth);
    const lh = Math.round(size * lineRatio);
    const paraGap = Math.round(size * 0.35);
    const paras = lines.filter((l) => l.paraEnd).length;
    const height = lines.length * lh + Math.max(0, paras - 1) * paraGap;
    if (height <= maxHeight || size === minSize) {
      return { size, lines, lh, paraGap, height };
    }
  }
}

function drawBlock(ctx, block, x, y) {
  ctx.font = font(block.size);
  let cy = y;
  for (const line of block.lines) {
    ctx.fillText(line.text, x, cy);
    cy += block.lh + (line.paraEnd ? block.paraGap : 0);
  }
}

function drawCover(ctx, img, focusY = 0.5) {
  const scale = Math.max(WIDTH / img.width, HEIGHT / img.height);
  const w = img.width * scale;
  const h = img.height * scale;
  ctx.drawImage(img, (WIDTH - w) / 2, (HEIGHT - h) * focusY, w, h);
}

async function drawPlainBackground(ctx) {
  const g = ctx.createLinearGradient(0, 0, WIDTH, HEIGHT);
  g.addColorStop(0, "#23261f");
  g.addColorStop(1, "#0c0d0b");
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, WIDTH, HEIGHT);
}

async function drawBison(ctx, x, y, w, alpha) {
  const logo = path.resolve("assets/bison.png");
  if (!fs.existsSync(logo)) return;
  const img = await loadImage(logo);
  ctx.save();
  ctx.globalAlpha = alpha;
  ctx.drawImage(img, x, y, w, (w * img.height) / img.width);
  ctx.restore();
}

// White card with the exercise drawing and its name
function drawExerciseCard(ctx, img, label, top, height) {
  const w = WIDTH - MARGIN * 2;
  ctx.fillStyle = "#FFFFFF";
  roundRect(ctx, MARGIN, top, w, height, 28);
  ctx.fill();
  const pad = 32;
  const labelH = 58;
  const scale = Math.min((w - pad * 2) / img.width, (height - pad * 2 - labelH) / img.height);
  const iw = img.width * scale;
  const ih = img.height * scale;
  ctx.drawImage(img, MARGIN + (w - iw) / 2, top + pad + (height - pad * 2 - labelH - ih) / 2, iw, ih);
  ctx.fillStyle = "#111";
  ctx.font = font(36);
  ctx.textAlign = "center";
  ctx.textBaseline = "alphabetic";
  ctx.fillText(label, WIDTH / 2, top + height - 28);
  ctx.textAlign = "left";
  ctx.textBaseline = "top";
}

// Phone with an app screenshot, cut off at the bottom of its zone
function drawPhone(ctx, img, top, bottom) {
  const w = 600;
  const x = (WIDTH - w) / 2;
  const edge = 12;
  const h = Math.min(((w - edge * 2) * img.height) / img.width + edge * 2, bottom - top);
  const open = h >= bottom - top; // runs into the bottom edge
  const bodyH = open ? h + 60 : h;
  ctx.save();
  ctx.beginPath();
  ctx.rect(0, top - 6, WIDTH, bottom - top + 6);
  ctx.clip();
  ctx.fillStyle = "#4a4e44";
  roundRect(ctx, x - 3, top - 3, w + 6, bodyH + 6, 47);
  ctx.fill();
  ctx.fillStyle = "#0c0d0b";
  roundRect(ctx, x, top, w, bodyH, 44);
  ctx.fill();
  roundRect(ctx, x + edge, top + edge, w - edge * 2, bodyH - edge * 2, 34);
  ctx.clip();
  ctx.drawImage(img, x + edge, top + edge, w - edge * 2, ((w - edge * 2) * img.height) / img.width);
  ctx.restore();
}

function layoutText(ctx, slide, top, bottom, headSize, headMin, headMax, bodySize) {
  const textW = WIDTH - MARGIN * 2;
  const pillH = 54;
  const headline = fitBlock(ctx, slide.headline, textW, headMax, headSize, headMin, 1.0);
  const room = bottom - top - headline.height - pillH - 76;
  const body = slide.body ? fitBlock(ctx, slide.body, textW, room, bodySize, 34, 1.3) : null;
  const height = pillH + 36 + headline.height + (body ? 40 + body.height : 0);
  return { headline, body, pillH, height, fits: height <= bottom - top };
}

function drawText(ctx, layout, tag, y) {
  const { headline, body, pillH } = layout;
  ctx.font = font(30);
  const pillW = ctx.measureText(tag).width + 44;
  ctx.fillStyle = BRAND.accent;
  roundRect(ctx, MARGIN, y, pillW, pillH, 10);
  ctx.fill();
  ctx.fillStyle = "#000";
  ctx.textBaseline = "middle";
  ctx.fillText(tag, MARGIN + 22, y + pillH / 2 + 2);
  ctx.textBaseline = "top";
  y += pillH + 36;

  ctx.fillStyle = "#FFFFFF";
  drawBlock(ctx, headline, MARGIN, y);
  y += headline.height + 40;
  if (body) {
    ctx.fillStyle = BRAND.accent;
    ctx.fillRect(MARGIN, y - 23, 90, 6);
    ctx.fillStyle = "rgba(255,255,255,0.92)";
    drawBlock(ctx, body, MARGIN, y);
  }
}

// reel: true draws the 9:16 version, with no "SWIPE" and no slide counter.
async function renderSlide(visual, slide, slideNum, totalSlides, formatKey, { reel = false } = {}) {
  const canvas = createCanvas(WIDTH, HEIGHT);
  const ctx = canvas.getContext("2d");
  const tag = FORMATS[formatKey].tag;
  const isCover = slideNum === 1;
  const isCta = slideNum === totalSlides;
  const file =
    visual.type === "exercise" ? assetPath("exercises", visual.name)
    : visual.type === "screen" ? assetPath("app", visual.name)
    : null;
  const picture = visual.buffer ? await loadImage(visual.buffer) : file ? await loadImage(fs.readFileSync(file)) : null;

  await drawPlainBackground(ctx);
  if (visual.type === "photo") {
    drawCover(ctx, picture);
    const grad = ctx.createLinearGradient(0, 0, 0, HEIGHT);
    grad.addColorStop(0, "rgba(0,0,0,0.35)");
    grad.addColorStop(0.4, "rgba(0,0,0,0.30)");
    grad.addColorStop(0.7, "rgba(0,0,0,0.80)");
    grad.addColorStop(1, "rgba(0,0,0,0.94)");
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, WIDTH, HEIGHT);
  }

  // Top bar
  ctx.textBaseline = "top";
  ctx.textAlign = "left";
  ctx.font = font(34);
  ctx.fillStyle = BRAND.accent;
  ctx.fillText(BRAND.name, MARGIN, 64);
  if (!reel) {
    ctx.textAlign = "right";
    ctx.fillStyle = "rgba(255,255,255,0.8)";
    ctx.fillText(`${slideNum}/${totalSlides}`, WIDTH - MARGIN, 64);
    ctx.textAlign = "left";
  }

  const top = 140;
  const bottom = HEIGHT - (isCta ? 140 : isCover && !reel ? 150 : 110);

  if (visual.type === "screen") {
    // Text on top, phone below
    const text = layoutText(ctx, slide, top, top + 500, isCover ? 96 : 84, 52, isCover ? 300 : 200, 42);
    drawText(ctx, text, tag, top);
    drawPhone(ctx, picture, top + text.height + 48, isCta ? HEIGHT - 140 : isCover && !reel ? HEIGHT - 150 : HEIGHT - 110);
  } else {
    let cardH = visual.type === "exercise" ? (isCover ? 500 : 430) : 0;
    const layout = (h) => layoutText(
      ctx, slide, top + (h ? h + 44 : 0), bottom,
      isCover ? 118 : 84, isCover ? 72 : 52, isCover ? (h ? 330 : 420) : 260, isCover ? 46 : 50
    );
    let text = layout(cardH);
    // Long lists need the room more than they need the drawing.
    while (cardH && !isCover && (!text.fits || (text.body && text.body.size < 38))) {
      cardH = cardH > 340 ? cardH - 45 : 0;
      text = layout(cardH);
    }
    if (cardH) {
      const free = bottom - top - cardH - 44 - text.height;
      const cardTop = top + (isCover ? 0 : Math.max(0, free / 2));
      drawExerciseCard(ctx, picture, EXERCISES[visual.name].label, cardTop, cardH);
      drawText(ctx, text, tag, isCover ? bottom - text.height : cardTop + cardH + 44);
    } else {
      if (visual.type === "none") {
        if (isCover) await drawBison(ctx, (WIDTH - 560) / 2, 200, 560, 0.9);
        else await drawBison(ctx, WIDTH - 620, HEIGHT - 560, 700, 0.06);
      }
      drawText(ctx, text, tag, isCover ? bottom - text.height : Math.max(top, top + (bottom - top - text.height) / 2));
    }
  }

  // Footer
  ctx.textBaseline = "alphabetic";
  if (isCta) {
    ctx.fillStyle = BRAND.accent;
    ctx.fillRect(0, HEIGHT - 140, WIDTH, 140);
    ctx.fillStyle = "#000";
    ctx.font = font(46);
    ctx.textAlign = "center";
    ctx.fillText(`${BRAND.url.toUpperCase()}  ·  7 DAYS FREE`, WIDTH / 2, HEIGHT - 55);
    ctx.textAlign = "left";
  } else if (isCover && !reel) {
    ctx.font = font(36);
    ctx.fillStyle = "#FFFFFF";
    ctx.textAlign = "right";
    // Rajdhani has no arrow glyph, so draw the arrow by hand
    const ax = WIDTH - MARGIN;
    const ay = HEIGHT - 82;
    ctx.fillText("SWIPE", ax - 70, HEIGHT - 70);
    ctx.strokeStyle = BRAND.accent;
    ctx.lineWidth = 6;
    ctx.lineCap = "round";
    ctx.beginPath();
    ctx.moveTo(ax - 50, ay);
    ctx.lineTo(ax, ay);
    ctx.moveTo(ax - 16, ay - 16);
    ctx.lineTo(ax, ay);
    ctx.lineTo(ax - 16, ay + 16);
    ctx.stroke();
    ctx.textAlign = "left";
  } else {
    // Progress bar
    const barW = WIDTH - MARGIN * 2;
    ctx.fillStyle = "rgba(255,255,255,0.2)";
    ctx.fillRect(MARGIN, HEIGHT - 70, barW, 6);
    ctx.fillStyle = BRAND.accent;
    ctx.fillRect(MARGIN, HEIGHT - 70, (barW * slideNum) / totalSlides, 6);
  }

  return reel ? toReelFrame(canvas) : canvas;
}

// Puts a slide inside a 1080x1920 frame. It sits a little above the middle:
// clear of Instagram's buttons and still whole in the profile grid.
function toReelFrame(slide) {
  const frame = createCanvas(WIDTH, REEL_HEIGHT);
  const ctx = frame.getContext("2d");
  const y = 240;
  // Stretch the slide's own edge rows so there is no visible join.
  ctx.drawImage(slide, 0, 0, WIDTH, 1, 0, 0, WIDTH, y + 1);
  ctx.drawImage(slide, 0, HEIGHT - 1, WIDTH, 1, 0, y + HEIGHT - 1, WIDTH, REEL_HEIGHT - y - HEIGHT + 1);
  ctx.drawImage(slide, 0, y);
  return frame;
}

function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

// ---------------------------------------------------------------------------
// Reel (silent MP4, music gets added in Instagram)
// ---------------------------------------------------------------------------

function ffmpegReady() {
  const check = () => execFileSync("ffmpeg", ["-version"], { stdio: "ignore" });
  try {
    check();
    return true;
  } catch {
    if (process.env.GITHUB_ACTIONS !== "true") return false;
  }
  // GitHub's machines don't always come with ffmpeg.
  try {
    execFileSync("sudo", ["apt-get", "update", "-qq"], { stdio: "ignore", timeout: 120000 });
    execFileSync("sudo", ["apt-get", "install", "-y", "-qq", "ffmpeg"], { stdio: "ignore", timeout: 180000 });
    check();
    return true;
  } catch {
    return false;
  }
}

// Long enough to read each slide: 3 to 7 seconds.
function secondsFor(slide, isCover) {
  const words = `${slide.headline} ${slide.body}`.split(/\s+/).length;
  return Math.round(Math.min(7, Math.max(3, (isCover ? 1 : 1.5) + words / 4.5)) * 10) / 10;
}

// Returns true if the video was made. A problem here never stops the post.
function makeReel(frames, slides, outFile) {
  if (!ffmpegReady()) {
    console.warn("Reel skipped: ffmpeg is not available. The slides are still fine.");
    return false;
  }
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "reel-"));
  try {
    const list = [];
    frames.forEach((frame, i) => {
      const file = path.join(dir, `f${i}.png`);
      fs.writeFileSync(file, frame.toBuffer("image/png"));
      list.push(`file '${file}'`, `duration ${secondsFor(slides[i], i === 0)}`);
    });
    list.push(`file '${path.join(dir, `f${frames.length - 1}.png`)}'`);
    const listFile = path.join(dir, "list.txt");
    fs.writeFileSync(listFile, list.join("\n"));
    const total = slides.reduce((sum, s, i) => sum + secondsFor(s, i === 0), 0);
    execFileSync("ffmpeg", [
      "-y", "-loglevel", "error", "-f", "concat", "-safe", "0", "-i", listFile,
      "-f", "lavfi", "-i", "anullsrc=r=44100:cl=stereo",
      "-vf", "fps=30,format=yuv420p", "-t", String(total),
      "-c:v", "libx264", "-preset", "fast", "-crf", "18", "-c:a", "aac", "-movflags", "+faststart", outFile,
    ], { stdio: ["ignore", "ignore", "inherit"], timeout: 300000 });
    return true;
  } catch (err) {
    console.warn(`Reel skipped: ${err.message}`);
    fs.rmSync(outFile, { force: true });
    return false;
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
}

// ---------------------------------------------------------------------------
// Google Drive
// ---------------------------------------------------------------------------

async function getDriveClient() {
  const { google } = await import("googleapis");
  const clientId = process.env.GDRIVE_CLIENT_ID?.trim();
  const clientSecret = process.env.GDRIVE_CLIENT_SECRET?.trim();
  const refreshToken = process.env.GDRIVE_REFRESH_TOKEN?.trim();
  if (!clientId || !clientSecret || !refreshToken) {
    throw new Error("Missing GDRIVE_CLIENT_ID, GDRIVE_CLIENT_SECRET, or GDRIVE_REFRESH_TOKEN.");
  }
  const oauth2Client = new google.auth.OAuth2(clientId, clientSecret);
  oauth2Client.setCredentials({ refresh_token: refreshToken });
  return google.drive({ version: "v3", auth: oauth2Client });
}

async function createDriveSubfolder(drive, parentId, folderName) {
  const res = await drive.files.create({
    requestBody: { name: folderName, mimeType: "application/vnd.google-apps.folder", parents: [parentId] },
    fields: "id",
  });
  return res.data.id;
}

// Folders are named "YYYY-MM-DD - TAG - Topic". While uploading they end in
// " (uploading)" so a half-finished run never counts as today's post.
const UPLOADING_SUFFIX = " (uploading)";
const FOLDER_NAME_RE = /^(\d{4}-\d{2}-\d{2}) - (.+?) - (.+)$/;

async function listPostedFolders(drive, parentId) {
  const folders = [];
  let pageToken;
  do {
    const res = await drive.files.list({
      q: `'${parentId}' in parents and mimeType='application/vnd.google-apps.folder' and trashed=false`,
      fields: "nextPageToken, files(id, name)",
      pageSize: 1000,
      pageToken,
    });
    folders.push(...(res.data.files || []));
    pageToken = res.data.nextPageToken;
  } while (pageToken);

  return folders
    .filter((f) => !f.name.endsWith(UPLOADING_SUFFIX))
    .map((f) => {
      const m = f.name.match(FOLDER_NAME_RE);
      return m ? { id: f.id, date: m[1], tag: m[2], topic: m[3] } : null;
    })
    .filter(Boolean);
}

// Topics of one format that already have a finished folder in Drive.
// Older folder names cut the topic at 40 characters, so match on that prefix.
function topicsUsedInDrive(posted, formatKey) {
  const { tag, topics } = FORMATS[formatKey];
  const names = posted.filter((p) => p.tag === tag).map((p) => p.topic.toLowerCase());
  return topics.filter((t) =>
    names.some((n) => n === t.toLowerCase() || n === t.slice(0, 40).toLowerCase())
  );
}

async function uploadFileToDrive(drive, filePath, mimeType, folderId) {
  await drive.files.create({
    requestBody: { name: path.basename(filePath), parents: [folderId] },
    media: { mimeType, body: fs.createReadStream(filePath) },
    fields: "id",
  });
}

// ---------------------------------------------------------------------------
// Main
// ---------------------------------------------------------------------------

// Samples for "npm run preview". Pick one with FORMAT=mission, mindset, app or rank_test.
const PREVIEW_PLANS = {
  rank_test: {
    topic: "Max Push-Ups in One Set",
    format: "rank_test",
    hook: "HOW MANY PUSH-UPS CAN YOU DO?",
    caption: "Most people have never tested this. 👀\n\nOne set. Strict form. No resting on the floor.\n\nWrite today's number down and test again in 30 days. It goes up when you show up.",
    hashtags: ["homeworkout", "pushupchallenge", "calisthenicsbeginner", "bodyweighttraining"],
    slides: [
      { headline: "HOW MANY PUSH-UPS CAN YOU DO?", body: "One set. Strict form. Be honest." },
      { headline: "HOW TO TEST", body: "Chest touches a fist on the floor\nBody stays in one straight line\nArms lock out at the top\nStop when your form breaks" },
      { headline: "WHERE ARE YOU?", body: "Private: 0-9\nCorporal: 10-19" },
      { headline: "THE TOP RANKS", body: "Sergeant: 20-34\nWarrant Officer: 35+\nTo climb: 3 sets at 60% of your max, every second day." },
      { headline: "DROP YOUR RANK BELOW", body: "Then test again in 30 days." },
    ],
  },
  mission: {
    topic: "Beginner Full-Body Mission",
    format: "mission",
    hook: "15 MINUTES. NO GYM. NO EXCUSES.",
    caption: "Your first mission does not need to be hard. It needs to be done.\n\nGo slow on the way down. That's where the work is.",
    hashtags: ["homeworkout", "calisthenicsbeginner", "bodyweighttraining", "fitnessdiscipline"],
    slides: [
      { headline: "15 MINUTES. NO GYM. NO EXCUSES.", body: "For beginners who want to start today.", scene: "tying-shoes" },
      { headline: "WARM-UP: 3 MINUTES", body: "Arm swings: 30 seconds\nHip circles: 30 seconds\nCat-cow: 60 seconds" },
      { headline: "THE CIRCUIT: 3 ROUNDS", body: "Squats: 12 reps\nIncline push-ups: 8 reps\nGlute bridges: 15 reps\nPlank: 20 seconds" },
      { headline: "FINISHER", body: "Lunges: 10 each leg\nKeep your front heel down\nEasier: hold a wall\nHarder: 3 seconds down" },
      { headline: "SAVE THIS MISSION", body: "Your next session is already planned." },
    ],
  },
  mindset: {
    topic: "Never Miss Twice",
    format: "mindset",
    hook: "YOU CANT OUTRUN A SKIPPED WEEK",
    caption: "One missed day is life. Two is a new habit.\n\nPut your shoes by the door tonight. Tomorrow you only have to step into them.",
    hashtags: ["homeworkout", "fitnessdiscipline", "bodyweighttraining", "dailyhabits"],
    slides: [
      { headline: "MISSING ONE DAY IS NORMAL. MISSING TWO IS A CHOICE.", body: "Read that again.", scene: "runner-at-dawn" },
      { headline: "THE PROBLEM", body: "You miss Monday. You feel guilty. So you say you'll restart next week.\nNext week never comes." },
      { headline: "THE SHIFT", body: "A bad day doesn't break you. Quitting because of one does." },
      { headline: "THE RULE: NEVER MISS TWICE", body: "Missed today? Tomorrow you do 5 minutes.\nNo catching up. No punishment. Just show up." },
      { headline: "SEND THIS TO YOUR SQUAD", body: "Someone you know missed yesterday." },
    ],
  },
  app: {
    topic: "How You Earn Your Next Rank",
    format: "app",
    hook: "YOU'D TRAIN TOO IF IT HAD RANKS",
    caption: "You don't need more willpower. You need a reason to come back tomorrow.\n\nA rank you earned yourself is a good one.",
    hashtags: ["homeworkout", "calisthenicsbeginner", "bodyweighttraining", "fitnessdiscipline"],
    slides: [
      { headline: "YOU'D TRAIN TOO IF IT HAD RANKS", body: "Everyone starts as Private I.", screen: "rank-up" },
      { headline: "15 MINUTES A DAY", body: "Five rounds. No equipment. No planning.", screen: "mission" },
      { headline: "PRESS START. FOLLOW ORDERS.", body: "The timer tells you what's next.", screen: "timer" },
      { headline: "EVERY RANK GETS HARDER", body: "Early ranks come fast. The later ones take weeks of showing up.\nThat's why they mean something." },
      { headline: "ENLIST FREE FOR 7 DAYS", body: "See how far you climb." },
    ],
  },
};

async function main() {
  const history = readHistory();
  const previewPlan = PREVIEW_PLANS[(process.env.FORMAT || "").trim()] || PREVIEW_PLANS.rank_test;
  const formatKey = PREVIEW ? previewPlan.format : todaysFormat();
  // Toronto date (YYYY-MM-DD), so an evening run isn't labelled with tomorrow's UTC date
  const dateTag = torontoDate();
  const force = process.env.FORCE === "true";

  let drive = null;
  let folderId = null;
  let driveUsed = [];
  if (!PREVIEW) {
    folderId = process.env.GDRIVE_FOLDER_ID?.trim();
    if (!folderId) throw new Error("Missing GDRIVE_FOLDER_ID environment variable.");
    drive = await getDriveClient();
    // history.json is the main record. Drive is only a second check, because
    // folders get deleted after posting.
    const posted = await listPostedFolders(drive, folderId);

    // One post per day. Extra runs (backup schedule, re-runs, double clicks) stop here.
    const today = [
      ...history.log.filter((e) => e.date === dateTag).map((e) => `${FORMATS[e.format]?.tag || e.format} - ${e.topic}`),
      ...posted.filter((p) => p.date === dateTag).map((p) => `${p.tag} - ${p.topic}`),
    ];
    if (today.length > 0 && !force) {
      console.log(
        `Already posted today (${dateTag}): ${[...new Set(today)].join("; ")}. ` +
          `Nothing to do. Tick "force" on a manual run to make another one.`
      );
      return;
    }
    driveUsed = topicsUsedInDrive(posted, formatKey);
  }

  const { topic, cycleReset } = pickNextTopic(formatKey, history, driveUsed);
  console.log(
    `Toronto time: ${new Date().toLocaleString("en-CA", { timeZone: "America/Toronto" })} | ` +
      `Weekday: ${Object.keys(WEEKDAY_INDEX)[torontoWeekday()]} | ` +
      `Trigger: ${process.env.GITHUB_EVENT_NAME || "local"}${force ? " (forced)" : ""} | ` +
      `Format: ${formatKey}${(process.env.FORMAT || "").trim() ? " (manual override)" : ""} | Topic: ${topic}`
  );

  const plan = PREVIEW
    ? normalizePlan(previewPlan, previewPlan.format, previewPlan.topic)
    : await generateCarouselPlan(formatKey, topic);

  const localDir = path.resolve(PREVIEW ? "preview_output" : "tmp_output", PREVIEW ? formatKey : dateTag);
  fs.mkdirSync(localDir, { recursive: true });

  const uploadedFiles = [];
  const reelFrames = [];
  const visuals = await chooseVisuals(plan, history, dateTag, { online: !PREVIEW });
  const photoCredits = visuals.map((v) => v.creditLine).filter(Boolean);
  console.log(`Pictures: ${visuals.map((v) => `${v.type}${v.name || v.id ? ` (${v.name || v.id})` : ""}`).join(", ")}`);

  for (let i = 0; i < plan.slides.length; i++) {
    const args = [visuals[i], plan.slides[i], i + 1, plan.slides.length, plan.format];
    const png = (await renderSlide(...args)).toBuffer("image/png");
    reelFrames.push(await renderSlide(...args, { reel: true }));
    const outFile = path.join(localDir, `slide-${i + 1}.png`);
    fs.writeFileSync(outFile, png);
    uploadedFiles.push({ filePath: outFile, mimeType: "image/png" });
  }

  const reelFile = path.join(localDir, "reel.mp4");
  if (makeReel(reelFrames, plan.slides, reelFile)) {
    uploadedFiles.push({ filePath: reelFile, mimeType: "video/mp4" });
  }

  const fullCaption = `${plan.caption.trim()}\n\n${plan.hashtags.join(" ")}`;
  const captionFile = path.join(localDir, "caption.txt");
  fs.writeFileSync(
    captionFile,
    [
      `Format: ${FORMATS[plan.format].tag}`,
      `Topic: ${plan.topic}`,
      `Hook: ${plan.hook || ""}`,
      "",
      "===== CAPTION (copy from here) =====",
      fullCaption,
      "===== END CAPTION =====",
      "",
      "Posting tips:",
      "- Carousel: upload slide-1 to slide-5. Reel: upload reel.mp4 and add music in Instagram. Post one of them, not both.",
      "- Reply to every comment in the first hour.",
      "- Share the post to your Story with a poll or question sticker.",
      "",
      "Photo Credits:",
      ...(photoCredits.length ? photoCredits : ["None needed."]),
      "",
      "Slide Texts:",
      ...plan.slides.map((s, i) => `${i + 1}. ${s.headline} | ${s.body.replace(/\n/g, " / ")}`),
      "",
    ].join("\n")
  );
  uploadedFiles.push({ filePath: captionFile, mimeType: "text/plain" });

  if (PREVIEW) {
    console.log(`Preview written to ${localDir}`);
    return;
  }

  // Full topic in the name (no 40-character cut), so Drive doubles as the topic history.
  const finalName = `${dateTag} - ${FORMATS[plan.format].tag} - ${plan.topic}`;
  const subfolderId = await createDriveSubfolder(drive, folderId, finalName + UPLOADING_SUFFIX);
  try {
    for (const item of uploadedFiles) {
      await uploadFileToDrive(drive, item.filePath, item.mimeType, subfolderId);
    }
    await drive.files.update({ fileId: subfolderId, requestBody: { name: finalName } });
  } catch (err) {
    // Don't leave a half-filled folder behind; the next scheduled run will retry.
    await drive.files
      .update({ fileId: subfolderId, requestBody: { trashed: true } })
      .catch(() => {});
    throw err;
  }

  const prev = history.used[formatKey] || [];
  history.used[formatKey] = cycleReset ? [topic] : [...prev, topic];
  history.log = [
    ...history.log,
    { date: dateTag, format: formatKey, topic, trigger: process.env.GITHUB_EVENT_NAME || "local" },
  ].slice(-60);
  history.images = [
    ...history.images.filter((e) => daysBetween(e.date, dateTag) < PHOTO_REPEAT_DAYS),
    ...visuals.filter((v) => v.type === "photo").map((v) => ({ id: v.id, date: dateTag })),
  ];
  saveHistory(history);

  console.log(`Uploaded ${plan.format} carousel "${plan.topic}" to Drive folder "${finalName}".`);
}

function explainError(err) {
  const msg = `${err?.message || ""} ${JSON.stringify(err?.response?.data || "")}`;
  if (msg.includes("invalid_grant")) {
    return (
      "Google Drive refused the saved sign-in (invalid_grant). The refresh token has expired or was revoked. " +
      "If your Google Cloud OAuth app is in 'Testing' mode, tokens expire after 7 days: set it to " +
      "'In production' on the OAuth consent screen, then make a new GDRIVE_REFRESH_TOKEN."
    );
  }
  if (/\b(429|503)\b|overloaded|UNAVAILABLE|RESOURCE_EXHAUSTED/i.test(msg)) {
    return "Gemini was busy or out of quota. The backup run later today will try again.";
  }
  if (msg.includes("Unsplash")) {
    return "Unsplash request failed (often its 50-requests-per-hour limit). The backup run later today will try again.";
  }
  return null;
}

// Only run when started directly, so the parts can be tested on their own.
const startedDirectly = process.argv[1] && path.resolve(process.argv[1]) === path.resolve("index.js");
export { chooseVisuals, fixApostrophes, normalizePlan, oneRequest, pickNextTopic, planProblems, renderSlide, todaysFormat };
if (startedDirectly) main().catch((err) => {
  console.error(err);
  const hint = explainError(err);
  if (hint) console.error(`\nWHAT THIS MEANS: ${hint}`);
  process.exit(1);
});
