import fs from "node:fs";
import path from "node:path";
import { createCanvas, GlobalFonts, loadImage } from "@napi-rs/canvas";
import {
  BRAND,
  FORMATS,
  WEEKLY_SCHEDULE,
  buildPrompt,
} from "./content.js";

const WIDTH = 1080;
const HEIGHT = 1350;
const MARGIN = 80;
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

console.log("Rajdhani font exists:", FONT_EXISTS, "family:", FONT_FAMILY);

// ---------------------------------------------------------------------------
// Topic selection
// ---------------------------------------------------------------------------

function readHistory() {
  const filePath = path.resolve("history.json");
  if (!fs.existsSync(filePath)) return { used: {} };
  const parsed = JSON.parse(fs.readFileSync(filePath, "utf8"));
  // Older history files only had a flat usedTopics list; those topics now
  // belong to the old system, so each format simply starts fresh.
  return {
    used: parsed.used && typeof parsed.used === "object" ? parsed.used : {},
    log: Array.isArray(parsed.log) ? parsed.log : [],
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

function todaysFormat(date = new Date()) {
  const override = (process.env.FORMAT || "").trim();
  if (override) {
    if (!FORMATS[override]) {
      throw new Error(`Unknown FORMAT "${override}". Use one of: ${Object.keys(FORMATS).join(", ")}`);
    }
    return override;
  }
  const format = WEEKLY_SCHEDULE[torontoWeekday(date)];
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
  return { topic: (cycleReset ? topics : remaining)[0], cycleReset };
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
              photo_query: { type: Type.STRING },
            },
            required: ["headline", "body", "photo_query"],
          },
        },
      },
      required: ["topic", "hook", "caption", "hashtags", "slides"],
    },
  };

  let lastError;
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
        return normalizePlan(parsed, formatKey, topic);
      } catch (err) {
        lastError = err;
        const msg = err?.message || String(err);
        console.warn(`[${model}] attempt ${attempt}/${attemptsPerModel} failed: ${msg}`);
        if (msg.includes("404")) break;
        await new Promise((r) => setTimeout(r, 3000 * attempt + Math.random() * 1000));
      }
    }
  }
  throw lastError;
}

function normalizePlan(parsed, formatKey, topic) {
  const tags = (Array.isArray(parsed.hashtags) ? parsed.hashtags : [])
    .map((tag) => String(tag).trim().replace(/^#+/, "").replace(/\s+/g, ""))
    .filter(Boolean)
    .map((t) => `#${t.toLowerCase()}`);
  const unique = [...new Set(["#bisonarmy", ...tags])].slice(0, 5);

  return {
    ...parsed,
    topic,
    format: formatKey,
    hashtags: unique,
    slides: parsed.slides.slice(0, 5).map((s) => ({
      headline: String(s.headline || "").trim().toUpperCase(),
      // Models sometimes send a literal backslash-n instead of a newline
      body: String(s.body || "").replace(/\\n/g, "\n").trim(),
      photo_query: String(s.photo_query || "bodyweight workout").trim(),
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

async function fetchUnsplashPhoto(query, index, usedIds) {
  const accessKey = process.env.UNSPLASH_ACCESS_KEY?.trim();
  if (!accessKey) throw new Error("Missing UNSPLASH_ACCESS_KEY environment variable.");

  const candidateQueries = [query, "bodyweight workout", "home workout"].filter(Boolean);
  let photo = null;

  for (const q of candidateQueries) {
    const url = `https://api.unsplash.com/search/photos?query=${encodeURIComponent(
      q
    )}&per_page=10&orientation=portrait&content_filter=high`;
    const res = await fetch(url, { headers: { Authorization: `Client-ID ${accessKey}` } });
    if (!res.ok) {
      const errBody = await res.text().catch(() => "");
      throw new Error(`Unsplash request failed (${res.status}) for query "${q}": ${errBody}`);
    }
    const results = (await res.json()).results || [];
    // Avoid showing the same photo twice in one carousel
    const fresh = results.filter((p) => !usedIds.has(p.id));
    if (fresh.length > 0) {
      photo = fresh[index % fresh.length];
      break;
    }
  }

  const imageUrl = photo?.urls?.regular || photo?.urls?.full;
  if (!imageUrl) throw new Error(`No Unsplash photo found for "${query}" or fallback queries`);
  usedIds.add(photo.id);

  if (photo.links?.download_location) {
    await fetch(photo.links.download_location, {
      headers: { Authorization: `Client-ID ${accessKey}` },
    }).catch(() => {});
  }

  const imgRes = await fetch(imageUrl);
  if (!imgRes.ok) throw new Error(`Failed to download Unsplash image (${imgRes.status})`);

  const photographerName = photo.user?.name || "Unsplash Photographer";
  const profileUrl = appendUtmParams(photo.user?.links?.html || "https://unsplash.com");
  return {
    buffer: Buffer.from(await imgRes.arrayBuffer()),
    creditLine: `Slide ${index + 1}: Photo by ${photographerName} on Unsplash (${profileUrl})`,
  };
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

function drawPhoto(ctx, img) {
  if (!img) {
    // Preview / fallback background
    const g = ctx.createLinearGradient(0, 0, WIDTH, HEIGHT);
    g.addColorStop(0, "#2b2b2b");
    g.addColorStop(1, "#0d0d0d");
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, WIDTH, HEIGHT);
    return;
  }
  const scale = Math.max(WIDTH / img.width, HEIGHT / img.height);
  const w = img.width * scale;
  const h = img.height * scale;
  ctx.drawImage(img, (WIDTH - w) / 2, (HEIGHT - h) / 2, w, h);
}

async function renderSlidePng(photoBuffer, slide, slideNum, totalSlides, formatKey) {
  const canvas = createCanvas(WIDTH, HEIGHT);
  const ctx = canvas.getContext("2d");
  const fmt = FORMATS[formatKey];
  const isCover = slideNum === 1;
  const isCta = slideNum === totalSlides;

  drawPhoto(ctx, photoBuffer ? await loadImage(photoBuffer) : null);

  // Cover keeps more of the photo visible at the top; inner slides are darker
  // because they carry more text.
  const grad = ctx.createLinearGradient(0, 0, 0, HEIGHT);
  if (isCover) {
    grad.addColorStop(0, "rgba(0,0,0,0.25)");
    grad.addColorStop(0.45, "rgba(0,0,0,0.45)");
    grad.addColorStop(1, "rgba(0,0,0,0.92)");
  } else {
    grad.addColorStop(0, "rgba(0,0,0,0.70)");
    grad.addColorStop(1, "rgba(0,0,0,0.85)");
  }
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, WIDTH, HEIGHT);

  const textW = WIDTH - MARGIN * 2;

  // Top bar: brand + slide counter
  ctx.textBaseline = "top";
  ctx.textAlign = "left";
  ctx.font = font(34);
  ctx.fillStyle = BRAND.accent;
  ctx.fillText(BRAND.name, MARGIN, 64);
  ctx.textAlign = "right";
  ctx.fillStyle = "rgba(255,255,255,0.8)";
  ctx.fillText(`${slideNum}/${totalSlides}`, WIDTH - MARGIN, 64);
  ctx.textAlign = "left";

  // Format tag pill
  const tag = fmt.tag;
  ctx.font = font(30);
  const pillW = ctx.measureText(tag).width + 44;
  const pillH = 54;

  // Layout zones
  const bottomReserve = isCover || isCta ? 170 : 110;
  const zoneBottom = HEIGHT - bottomReserve;
  const zoneTop = isCover ? 560 : 200;

  const headline = fitBlock(
    ctx, slide.headline, textW, isCover ? 420 : 260,
    isCover ? 118 : 84, isCover ? 72 : 56, 1.0
  );
  const body = slide.body
    ? fitBlock(ctx, slide.body, textW, zoneBottom - zoneTop - headline.height - pillH - 120,
        isCover ? 46 : 50, 34, 1.3)
    : null;

  const gapPill = 36;
  const gapBody = 40;
  const blockH = pillH + gapPill + headline.height + (body ? gapBody + body.height : 0);
  // Cover text sits at the bottom; inner slides are vertically centred.
  let y = isCover
    ? zoneBottom - blockH
    : Math.max(zoneTop, zoneTop + (zoneBottom - zoneTop - blockH) / 2);

  // Pill
  ctx.fillStyle = BRAND.accent;
  roundRect(ctx, MARGIN, y, pillW, pillH, 10);
  ctx.fill();
  ctx.fillStyle = "#000";
  ctx.font = font(30);
  ctx.textBaseline = "middle";
  ctx.fillText(tag, MARGIN + 22, y + pillH / 2 + 2);
  ctx.textBaseline = "top";
  y += pillH + gapPill;

  // Headline
  ctx.fillStyle = "#FFFFFF";
  drawBlock(ctx, headline, MARGIN, y);
  y += headline.height + gapBody;

  // Accent rule under headline
  ctx.fillStyle = BRAND.accent;
  ctx.fillRect(MARGIN, y - gapBody / 2 - 3, 90, 6);

  // Body
  if (body) {
    ctx.fillStyle = "rgba(255,255,255,0.92)";
    drawBlock(ctx, body, MARGIN, y);
  }

  // Footer
  ctx.textBaseline = "alphabetic";
  if (isCover) {
    ctx.font = font(36);
    ctx.fillStyle = "#FFFFFF";
    ctx.textAlign = "right";
    // Rajdhani has no arrow glyph, so draw the arrow by hand
    const ax = WIDTH - MARGIN;
    const ay = HEIGHT - 92;
    ctx.fillText("SWIPE", ax - 70, HEIGHT - 80);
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
  } else if (isCta) {
    ctx.fillStyle = BRAND.accent;
    ctx.fillRect(0, HEIGHT - 140, WIDTH, 140);
    ctx.fillStyle = "#000";
    ctx.font = font(44);
    ctx.textAlign = "center";
    ctx.fillText(`START YOUR STREAK  ·  ${BRAND.url.toUpperCase()}`, WIDTH / 2, HEIGHT - 55);
    ctx.textAlign = "left";
  } else {
    // Progress bar so people know there is more to swipe
    const barW = textW;
    ctx.fillStyle = "rgba(255,255,255,0.2)";
    ctx.fillRect(MARGIN, HEIGHT - 70, barW, 6);
    ctx.fillStyle = BRAND.accent;
    ctx.fillRect(MARGIN, HEIGHT - 70, (barW * slideNum) / totalSlides, 6);
  }

  return canvas.toBuffer("image/png");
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

const PREVIEW_PLAN = {
  topic: "Max Push-Ups in One Set",
  format: "rank_test",
  hook: "HOW MANY PUSH-UPS CAN YOU DO?",
  caption:
    "Most people have never actually tested this. 👀\n\nOne set. Strict form. No resting on the floor.\n\nTest yourself today, then do it again in 30 days. The number goes up when you show up.\n\nComment your rank below 👇\n\nStart your streak: link in bio.\n\nWhat rank did you get?",
  hashtags: ["#bisonarmy", "#homeworkout", "#pushupchallenge", "#calisthenicsbeginner", "#bodyweighttraining"],
  slides: [
    { headline: "HOW MANY PUSH-UPS CAN YOU DO? FIND YOUR RANK.", body: "One set. Strict form. Be honest.", photo_query: "push up" },
    { headline: "HOW TO TEST", body: "Chest touches a fist on the floor\nBody stays in one straight line\nArms lock out at the top\nStop when your form breaks", photo_query: "push up form" },
    { headline: "WHERE ARE YOU?", body: "Recruit: 0-9\nPrivate: 10-19", photo_query: "home workout" },
    { headline: "THE TOP RANKS", body: "Sergeant: 20-34\nCommander: 35+\nClimb a rank: 3 sets at 60% of your max, every day for 2 weeks.", photo_query: "determination" },
    { headline: "DROP YOUR RANK BELOW", body: "Comment your number, then start your streak with Bison Army and retest in 30 days.", photo_query: "strong" },
  ],
};

async function main() {
  const history = readHistory();
  const formatKey = PREVIEW ? process.env.FORMAT || PREVIEW_PLAN.format : todaysFormat();
  // Toronto date (YYYY-MM-DD), so an evening run isn't labelled with tomorrow's UTC date
  const dateTag = new Date().toLocaleDateString("en-CA", { timeZone: "America/Toronto" });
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
    ? normalizePlan(PREVIEW_PLAN, PREVIEW_PLAN.format, PREVIEW_PLAN.topic)
    : await generateCarouselPlan(formatKey, topic);

  const localDir = path.resolve(PREVIEW ? "preview_output" : "tmp_output", dateTag);
  fs.mkdirSync(localDir, { recursive: true });

  const uploadedFiles = [];
  const photoCredits = [];
  const usedPhotoIds = new Set();

  for (let i = 0; i < plan.slides.length; i++) {
    let photoBuf = null;
    if (!PREVIEW) {
      const photo = await fetchUnsplashPhoto(plan.slides[i].photo_query, i, usedPhotoIds);
      photoBuf = photo.buffer;
      photoCredits.push(photo.creditLine);
    }
    const png = await renderSlidePng(photoBuf, plan.slides[i], i + 1, plan.slides.length, plan.format);
    const outFile = path.join(localDir, `slide-${i + 1}.png`);
    fs.writeFileSync(outFile, png);
    uploadedFiles.push({ filePath: outFile, mimeType: "image/png" });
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
      "- Reply to every comment in the first hour.",
      "- Share the post to your Story with a poll or question sticker.",
      "",
      "Photo Credits:",
      ...photoCredits,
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

main().catch((err) => {
  console.error(err);
  const hint = explainError(err);
  if (hint) console.error(`\nWHAT THIS MEANS: ${hint}`);
  process.exit(1);
});
