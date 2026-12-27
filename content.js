// Bison Army content system.
//
// Instead of one long list of "article" topics, every day of the week has its own
// FORMAT. Each format is built to earn a specific reaction on Instagram:
//   - saves   (people keep it to use later: workouts, progressions, challenges)
//   - shares  (people send it to a friend: myths, mistakes, challenges)
//   - comments (people answer it: rank tests, relatable mindset posts)
// Every post is something a person can DO today, not just read about.
//
// Four real ranks from the app, lowest to highest, used for the self-tests.
// Every name here must exist in the app's src/lib/ranks.ts.
export const RANKS = ["Private", "Corporal", "Sergeant", "Warrant Officer"];

// Exercise drawings copied from the app (assets/exercises). Only leave this on
// if your licence for them covers marketing. false = plain dark background.
export const USE_EXERCISE_IMAGES = true;

// A photo is never used twice within this many days.
export const PHOTO_REPEAT_DAYS = 30;

export const BRAND = {
  name: "BISON ARMY",
  url: "bisonarmy.ca",
  accent: "#F2A900", // swap for the real brand colour
};

// Day of week (0 = Sunday) -> format key. Two keys = they take turns, week by week.
// Mix: mindset 3 days, exercise about 3 days, ranks and app features 1 day.
export const WEEKLY_SCHEDULE = {
  1: "mission", // Monday: a workout to save
  2: "mindset", // Tuesday: discipline
  3: ["app", "rank_test"], // Wednesday: ranks and app features
  4: ["mistakes", "progression"], // Thursday: form fixes or a level-up ladder
  5: "mindset", // Friday: discipline
  6: ["challenge", "myth"], // Saturday: a challenge or a myth
  0: "mindset", // Sunday: discipline
};

// Each post asks for ONE thing only.
const ctaRules = (ask, example) =>
  `Slide 5 is the call to action. It asks for ONE thing only: ${ask}. Headline: a 2-5 word command (e.g. "${example}"). Body (max 14 words): why it is worth doing. Do not add a second request, and do not mention a link.`;

export const FORMATS = {
  mission: {
    tag: "TODAY'S MISSION",
    goal: "saves",
    ask: "Save this post for your next session.",
    guide: `A complete, follow-along 15-minute bodyweight workout someone can do today with no equipment.
Slide 1: the hook. Name the payoff in a punchy way (e.g. "15 MINUTES. NO GYM. LEGS ON FIRE."). Body: who it's for, in one line.
Slide 2: WARM-UP (3 min). List 2-3 moves, one per line, with times.
Slide 3: THE CIRCUIT. List 3-4 exercises, one per line, with exact reps or seconds, and the number of rounds.
Slide 4: FINISHER + the single most important form cue, plus an easier and a harder option.
${ctaRules("save the post", "SAVE THIS MISSION")}`,
    topics: [
      "No-Equipment Push Day",
      "Leg Day in Your Living Room",
      "Desk Worker Reset (Back, Hips, Posture)",
      "Beginner Full-Body Mission",
      "Core Under Fire",
      "Hotel Room Mission (Small Space, Quiet)",
      "Upper Body Without a Pull-Up Bar",
      "Glutes and Hamstrings, Zero Equipment",
      "The Static Hold Gauntlet (Planks, Wall Sits, Hollow Holds)",
      "Morning Mission Before Coffee",
      "Conditioning Mission: Heart Rate Up, No Jumping",
      "Shoulders and Arms Bodyweight Burner",
    ],
  },

  myth: {
    tag: "MYTH vs FACT",
    goal: "shares",
    ask: "Send this to a friend who still believes it.",
    guide: `Bust one common fitness myth with a clear, evidence-based correction. Be confident, never preachy, and don't overstate the science.
Slide 1: the hook. State the myth boldly in quotes or as a question that makes people stop (e.g. "YOU NEED A GYM TO BUILD MUSCLE?"). Body: "Most people believe this."
Slide 2: MYTH: what people think and why it sounds right.
Slide 3: FACT: what is actually true, in plain words.
Slide 4: WHAT TO DO INSTEAD: 2-3 concrete actions, one per line.
${ctaRules("send the post to a friend who still believes the myth", "SEND THIS TO A FRIEND")}`,
    topics: [
      "You Need a Gym to Build Muscle",
      "You Need an Hour a Day to Get Fit",
      "Crunches Give You Abs",
      "No Pain, No Gain",
      "You Can Burn Belly Fat With Ab Workouts",
      "Bodyweight Training Is Only for Beginners",
      "Motivation Comes Before Action",
      "Missing One Day Ruins Your Progress",
      "Sore Means It Worked",
      "You Have to Train Hard Every Single Day",
      "You're Too Old to Start Calisthenics",
      "Cardio Kills Your Strength Gains",
    ],
  },

  rank_test: {
    tag: "RANK CHECK",
    goal: "comments",
    ask: "Comment your rank.",
    guide: `A simple self-test with rank tiers so people can find out where they stand and comment their rank.
Use exactly these rank names, lowest to highest: ${RANKS.join(", ")}.
Use realistic, conservative numbers for a general adult population. These are Bison Army benchmarks for this test, not medical norms. In the app, rank is earned by showing up daily, so never say this test sets their rank in the app.
Slide 1: the hook, a direct challenge (e.g. "HOW MANY PUSH-UPS CAN YOU DO? FIND YOUR RANK."). Body: one line on the rules of the test.
Slide 2: HOW TO TEST: strict form rules, one per line (what counts, what doesn't).
Slide 3: the first two ranks, one per line, as "${RANKS[0]}: 0-9" style lines.
Slide 4: the top two ranks the same way, plus one line on how to climb a rank.
${ctaRules("comment their rank", "DROP YOUR RANK BELOW")}`,
    topics: [
      "Max Push-Ups in One Set",
      "Longest Plank Hold",
      "Bodyweight Squats in 60 Seconds",
      "Longest Wall Sit",
      "Burpees in 2 Minutes",
      "Longest Dead Hang",
      "Longest Hollow Body Hold",
      "Lunges in 60 Seconds",
      "Max Pike Push-Ups",
      "Longest Glute Bridge Hold",
    ],
  },

  mistakes: {
    tag: "FORM CHECK",
    goal: "saves + shares",
    ask: "Save this and check your form next time.",
    guide: `The most common mistakes people make on one bodyweight exercise, and the exact fix for each.
Slide 1: the hook (e.g. "YOUR PUSH-UPS ARE COSTING YOU GAINS"). Body: "3 mistakes almost everyone makes."
Slides 2-4: one mistake per slide. Headline: "MISTAKE 1: <short name>". Body: what it looks like, then "FIX:" and the exact cue.
${ctaRules("save the post", "SAVE THIS FOR NEXT TIME")}`,
    topics: [
      "Push-Up Mistakes",
      "Squat Mistakes",
      "Plank Mistakes",
      "Lunge Mistakes",
      "Burpee Mistakes",
      "Glute Bridge Mistakes",
      "Chair Dip Mistakes",
      "Mountain Climber Mistakes",
      "Pike Push-Up Mistakes",
      "Wall Sit Mistakes",
    ],
  },

  challenge: {
    tag: "CHALLENGE",
    goal: "shares + tags",
    ask: "Send this to the friend you will do it with.",
    guide: `A short, specific challenge people can start this week and do with a friend.
Slide 1: the hook, naming the challenge and duration (e.g. "THE 7-DAY PUSH-UP LADDER"). Body: who should try it, one line.
Slide 2: THE RULES: how it works, one rule per line.
Slide 3: THE PLAN: day-by-day or week-by-week numbers, one per line (keep it to 7 lines max).
Slide 4: HOW TO NOT QUIT: 2-3 lines tying it to streaks (never miss twice, do the minimum on bad days).
${ctaRules("send it to the friend they will do it with", "SEND THIS TO YOUR SQUAD")}`,
    topics: [
      "The 7-Day Push-Up Ladder",
      "The 7-Day 15-Minute Streak Challenge",
      "The 14-Day Plank Builder",
      "The 7-Day Squat-a-Day Challenge",
      "The Phone-Down Morning Challenge (Train Before You Scroll)",
      "The 30-Day Never-Miss-Twice Challenge",
      "The 7-Day Wall Sit Challenge",
      "The 100 Reps a Day Challenge",
    ],
  },

  progression: {
    tag: "LEVEL UP",
    goal: "saves",
    ask: "Save this ladder and find your level.",
    guide: `A step-by-step progression ladder from easiest to hardest version of one bodyweight skill, so anyone can find their level.
Slide 1: the hook (e.g. "CAN'T DO ONE PUSH-UP? START HERE."). Body: "Find your level. Climb one step at a time."
Slide 2: LEVELS 1-2, each with the move and the target to beat before moving up (e.g. "3 x 12").
Slide 3: LEVELS 3-4 the same way.
Slide 4: LEVELS 5-6 (the advanced goal), plus one line on how long to stay at each level.
${ctaRules("save the post", "SAVE YOUR LADDER")}`,
    topics: [
      "Push-Up Progression: Wall to Archer",
      "Squat Progression: Chair Squat to Pistol",
      "Plank Progression: Knees to Long-Lever",
      "Pull-Up Progression Without Owning a Bar Yet",
      "Lunge Progression: Supported to Jumping",
      "Dip Progression: Bench to Bar",
      "Core Progression: Dead Bug to Hollow Body",
      "Handstand Progression: Wall Walk to Freestanding",
    ],
  },

  mindset: {
    tag: "DISCIPLINE",
    goal: "shares",
    ask: "Send this to someone who needs it today.",
    guide: `A relatable, punchy post about discipline, habits or identity that people send to a friend. It must end in one practical rule they can use tomorrow.
Slide 1: the hook, a relatable truth or a bold statement (e.g. "YOU DON'T NEED MOTIVATION. YOU NEED A STREAK."). Body: one line.
Slide 2: THE PROBLEM: what's actually happening, in their words, not a lecture.
Slide 3: THE SHIFT: the reframe.
Slide 4: THE RULE: one practical rule, stated as a command, plus how to apply it tomorrow.
${ctaRules("send the post to someone who needs it", "SEND THIS TO YOUR SQUAD")}`,
    topics: [
      "Never Miss Twice",
      "Why Motivation Fails",
      "Discipline Beats Willpower",
      "The 2-Minute Minimum on Bad Days",
      "Stop Negotiating With Yourself",
      "Show-Up Days Matter More Than PR Days",
      "Consistency Feels Slow Until Suddenly It Doesn't",
      "Train Before You Check Your Phone",
      "You Become What You Repeat",
      "How to Restart After Breaking a Streak",
      "Boring Basics Win",
      "Your Future Self Is Watching Today's Choice",
      "Missing One Day Is Normal. Missing Two Is a Choice.",
      "You Don't Need a New Plan",
      "Start Before You Feel Ready",
      "The Hardest Rep Is Getting Off the Couch",
      "Nobody Is Coming to Make You Train",
      "Small Days Still Count",
      "Why Mondays Don't Fix Anything",
      "Make It Too Small to Skip",
    ],
  },

  app: {
    tag: "INSIDE THE APP",
    goal: "link clicks",
    ask: "Start your 7 free days: link in bio.",
    guide: `Show how one part of the Bison Army app keeps people training. Sell the feeling and the habit, not a feature list.
Use ONLY these facts. Do not add features, numbers, prices or promises that are not here:
- The daily mission is about 15 minutes: 5 rounds (Warm-Up & Mobility, Upper Body Push, Lower Body Strength, Core & Stability, Conditioning Finisher), 3 exercises per round, 45 seconds of work and 15 seconds to change over. No equipment.
- A timer runs the whole session and shows the next move.
- You start as Private I. Showing up every day moves you up. Each rank takes longer to earn than the last one.
- The order is Private I to Private X, Private First Class, Specialist, Corporal, Sergeant, Staff Sergeant, Sergeant First Class, Master Sergeant, Command Sergeant Major, Warrant Officer, Chief Warrant Officer, then the Infinite ranks.
- The dashboard shows your rank, your streak and the days left to your next rank.
- New members get 7 days free.
Slide 1: the hook, about the reader and not the app (e.g. "YOU'D TRAIN TOO IF IT HAD RANKS"). Body: one line.
Slides 2-4: one idea per slide, plain words.
For slides 1-4 set "screen" to the app screen that shows what the slide says: "rank-up" (a new rank earned), "dashboard" (rank, streak, days to next rank), "mission" (the 5 rounds), "timer" (a workout running). Never use the same screen twice. Use "none" if no screen fits.
${ctaRules("start the 7 free days", "ENLIST FREE FOR 7 DAYS")}`,
    topics: [
      "What a 15-Minute Mission Looks Like",
      "How You Earn Your Next Rank",
      "The Rank Ladder: Private to Infinite",
      "Open the App, Press Start, Follow Orders",
      "Your Streak on One Screen",
      "Your First 7 Days",
    ],
  },
};

// Cover photo scenes for posts with no exercise. "must" words are checked against
// Unsplash's own description, so an unrelated photo is never used.
export const SCENES = {
  "runner-at-dawn": { query: "man running sunrise", must: ["running", "runner", "jogging", "run"] },
  "running-in-rain": { query: "running rain", must: ["rain", "running", "runner"], all: true },
  "running-stairs": { query: "running up stairs", must: ["stairs", "steps", "staircase"] },
  "tying-shoes": { query: "tying running shoes", must: ["shoe", "shoes", "sneakers", "laces", "shoelaces"] },
  "empty-road": { query: "empty road dawn", must: ["road", "highway"] },
  "mountain-climb": { query: "hiker mountain silhouette", must: ["hiker", "hiking", "climbing", "climber"] },
  "push-up": { query: "man push up", must: ["push up", "push-up", "pushup", "push ups", "push-ups", "pushups"] },
  "alarm-clock": { query: "alarm clock dark", must: ["alarm", "clock"] },
  "boots": { query: "military boots", must: ["boots"] },
  "night-city-run": { query: "running night city", must: ["running", "runner", "jogging"] },
};

// Never use a photo whose description has one of these words.
export const PHOTO_BLOCKLIST = [
  "yoga", "ballet", "dance", "dancer", "ping pong", "table tennis", "tennis", "golf", "football",
  "soccer", "basketball", "baseball", "tightrope", "slackline", "bikini", "underwear", "lingerie",
  "naked", "nude", "child", "children", "kid", "kids", "boy", "girl", "baby", "gun", "rifle", "weapon",
  "dog", "horse", "cat", "car", "motorcycle", "barbell", "dumbbell", "treadmill",
];

// Exercise drawings: file name -> words that must be in the slide text or topic.
// Harder and easier versions we have no drawing for are listed in "not".
export const EXERCISES = {
  "scapular-pull-up": { label: "SCAPULAR PULL-UP", match: /scapular pull[- ]?ups?/i },
  "pike-push-up": { label: "PIKE PUSH-UP", match: /pike push[- ]?ups?/i },
  "close-grip-push-up": { label: "CLOSE-GRIP PUSH-UP", match: /(close|narrow)[- ]grip push[- ]?ups?/i },
  "push-up": { label: "PUSH-UP", match: /(regular |standard |full |strict |classic |max )?push[- ]?ups?/i,
    not: /(wall|knee|kneeling|incline|decline|archer|diamond|one[- ]arm|handstand|elevated|clap|plyo\w*|wide|assisted|counter|desk|bench|chair|scapular|hindu|spiderman|negative|eccentric)( \w+)?[- ]push[- ]?ups?/i },
  "split-squat": { label: "SPLIT SQUAT", match: /bulgarian split squats?|rear[- ]foot[- ]elevated split squats?/i },
  "squat": { label: "SQUAT", match: /(bodyweight |air )?squats?/i,
    not: /(split|jump|jumping|pistol|chair|box|single[- ]leg|one[- ]leg|sumo|wall|shrimp|cossack|assisted|supported|goblet|pulse)[- ]squats?|squat (jump|hold|thrust|pulse)s?/i },
  "lunge": { label: "LUNGE", match: /(forward |walking |alternating )?lunges?/i,
    not: /(jump|jumping|side|lateral|reverse|curtsy|supported|assisted|deficit)[- ]lunges?|lunge jumps?/i },
  "calf-raise": { label: "CALF RAISE", match: /calf raises?/i, not: /(single[- ]leg|seated|one[- ]leg) calf raises?/i },
  "side-plank": { label: "SIDE PLANK", match: /side planks?/i },
  "plank": { label: "PLANK", match: /(forearm |elbow )?planks?/i,
    not: /(side|knee|kneeling|high|long[- ]lever|rkc|reverse|straight[- ]arm|copenhagen|incline|wall)[- ]planks?|planks? (jack|tap|reach|shoulder tap|walk|up)s?|planks? (on|from) (your |the )?knees/i },
  "bird-dog": { label: "BIRD DOG", match: /bird[- ]dogs?/i },
  "glute-bridge": { label: "GLUTE BRIDGE", match: /glute bridges?/i, not: /(single[- ]leg|one[- ]leg|marching|elevated) glute bridges?/i },
  "bar-dip": { label: "BAR DIP", match: /(parallel[- ])?bar dips?/i },
  "chin-up": { label: "CHIN-UP", match: /chin[- ]?ups?/i, not: /(negative|assisted|banded?) chin[- ]?ups?/i },
  "pull-up": { label: "PULL-UP", match: /pull[- ]?ups?/i,
    not: /(negative|assisted|banded?|scapular|archer|jumping|without a|door\w*|towel|eccentric) pull[- ]?ups?|pull[- ]?up bar/i },
  "dead-hang": { label: "DEAD HANG", match: /dead hangs?/i },
  "inverted-row": { label: "INVERTED ROW", match: /inverted rows?/i },
  "hanging-knee-raise": { label: "HANGING KNEE RAISE", match: /hanging knee raises?/i },
  "wall-walk": { label: "WALL WALK", match: /wall walks?/i },
  "handstand-hold": { label: "WALL HANDSTAND HOLD", match: /wall handstand( hold)?s?|handstand holds?/i, not: /free[- ]?standing/i },
  "cat-cow": { label: "CAT-COW", match: /cat[- ]cows?/i },
  "arm-swing": { label: "ARM SWING", match: /arm swings?/i },
  "hip-circle": { label: "HIP CIRCLE", match: /hip circles?/i },
  "wall-slide": { label: "WALL SLIDE", match: /wall slides?/i },
};

// First exercise named in the text that we have a correct drawing for, or null.
export function findExercise(text, skip = new Set()) {
  let best = null;
  for (const [id, ex] of Object.entries(EXERCISES)) {
    if (skip.has(id)) continue;
    // Blank out versions this drawing would be wrong for, then look again.
    const clean = ex.not ? text.replace(new RegExp(ex.not.source, "gi"), (m) => " ".repeat(m.length)) : text;
    const at = clean.search(new RegExp(`\\b(?:${ex.match.source})`, "i"));
    if (at >= 0 && (!best || at < best.at)) best = { id, at };
  }
  return best?.id ?? null;
}

export function buildPrompt(formatKey, topic) {
  const f = FORMATS[formatKey];
  return `You are the head of social media for Bison Army (${BRAND.url}), a civilian fitness web app: 15-minute daily bodyweight workouts ("missions"), military-style ranks, and a streak system that keeps people accountable. Voice: direct, confident, a little drill-sergeant, but never mean. Short sentences. No fluff, no emojis on slides.

Audience: busy adults, beginner to intermediate, who keep starting and quitting fitness. They train at home with no equipment.

Today's format: ${f.tag} (main goal on Instagram: ${f.goal}).
Today's topic: "${topic}"

Write a 5-slide Instagram carousel.

SLIDE RULES:
${f.guide}

Every slide has:
- "headline": UPPERCASE, max 7 words.
- "body": max 30 words. For lists, put each item on its own line separated by "\\n". No bullet symbols, no markdown.
- "scene": only slide 1 uses it. Pick the photo scene that best fits the mood from this list: ${Object.keys(SCENES).join(", ")}. Use "none" on every other slide.
- "screen": "none", unless the slide rules above tell you otherwise.

WORDING RULES:
- Name the exact exercise every time ("push-up", "glute bridge", "side plank"), never "this move".
- Check spelling. Always keep apostrophes: CAN'T, DON'T, YOU'RE, IT'S.
- Never write "swipe", "link in bio" or "tap" on a slide. The same slides are also used in a video.
- The only rank names you may use are the ones given above. Never write General, Commander or Captain.

CAPTION RULES ("caption"):
- Line 1 is a scroll-stopping hook under 110 characters (it shows before "more"). Different wording from slide 1.
- Then 2-4 short lines that add value that is NOT on the slides (a tip, the why, a story).
- End with this line, word for word, and nothing after it: "${f.ask}"
- That line is the ONLY request in the caption. No other "save", "comment", "send", "follow", "tag" or "link in bio", and no closing question.
- 60-120 words total. Grade 6 reading level. Line breaks between parts. At most 2 emojis.
- Never mention articles or blog posts. Never invent statistics, studies or testimonials.

"hashtags": exactly 5, always including "#bisonarmy", plus a mix of mid-size niche tags (e.g. #homeworkout #calisthenicsbeginner #bodyweighttraining #fitnessdiscipline). No giant generic tags like #fitness or #gym.

"hook": the slide 1 headline repeated.
"topic": exactly "${topic}".`;
}
