// Bison Army content system.
//
// Instead of one long list of "article" topics, every day of the week has its own
// FORMAT. Each format is built to earn a specific reaction on Instagram:
//   - saves   (people keep it to use later: workouts, progressions, challenges)
//   - shares  (people send it to a friend: myths, mistakes, challenges)
//   - comments (people answer it: rank tests, relatable mindset posts)
// Every post is something a person can DO today, not just read about.
//
// Edit RANKS to match the real rank names inside the app.

export const RANKS = ["Recruit", "Private", "Sergeant", "Commander"];

export const BRAND = {
  name: "BISON ARMY",
  url: "bisonarmy.ca",
  accent: "#F2A900", // swap for the real brand colour
};

// Day of week (0 = Sunday) -> format key
export const WEEKLY_SCHEDULE = {
  1: "mission", // Monday: start the week with a workout to save
  2: "myth", // Tuesday: myth vs fact (shareable)
  3: "rank_test", // Wednesday: test yourself, comment your rank
  4: "mistakes", // Thursday: form fixes (saves + shares)
  5: "challenge", // Friday: weekend/next-week challenge (shares, tags)
  6: "progression", // Saturday: level-up ladder (saves)
  0: "mindset", // Sunday: identity/discipline, relatable (shares)
};

const CTA_RULES = `Slide 5 is the call to action. Its headline is a 2-4 word command (e.g. "SAVE THIS MISSION", "SEND THIS TO YOUR SQUAD", "DROP YOUR RANK BELOW"). Its body (max 18 words) tells them what to do next and mentions starting their streak at Bison Army. Do not say "link in bio" on the slide.`;

export const FORMATS = {
  mission: {
    tag: "TODAY'S MISSION",
    goal: "saves",
    guide: `A complete, follow-along 15-minute bodyweight workout someone can do today with no equipment.
Slide 1: the hook. Name the payoff in a punchy way (e.g. "15 MINUTES. NO GYM. LEGS ON FIRE."). Body: who it's for, in one line.
Slide 2: WARM-UP (3 min). List 2-3 moves, one per line, with times.
Slide 3: THE CIRCUIT. List 3-4 exercises, one per line, with exact reps or seconds, and the number of rounds.
Slide 4: FINISHER + the single most important form cue, plus an easier and a harder option.
${CTA_RULES}`,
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
    guide: `Bust one common fitness myth with a clear, evidence-based correction. Be confident, never preachy, and don't overstate the science.
Slide 1: the hook. State the myth boldly in quotes or as a question that makes people stop (e.g. "YOU NEED A GYM TO BUILD MUSCLE?"). Body: "Most people believe this. Swipe."
Slide 2: MYTH: what people think and why it sounds right.
Slide 3: FACT: what is actually true, in plain words.
Slide 4: WHAT TO DO INSTEAD: 2-3 concrete actions, one per line.
${CTA_RULES}`,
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
    guide: `A simple self-test with rank tiers so people can find out where they stand and comment their rank.
Use exactly these rank names, lowest to highest: ${RANKS.join(", ")}.
Use realistic, conservative numbers for a general adult population. These are Bison Army benchmarks, not medical norms.
Slide 1: the hook, a direct challenge (e.g. "HOW MANY PUSH-UPS CAN YOU DO? FIND YOUR RANK."). Body: one line on the rules of the test.
Slide 2: HOW TO TEST: strict form rules, one per line (what counts, what doesn't).
Slide 3: the first two ranks, one per line, as "${RANKS[0]}: 0-9" style lines.
Slide 4: the top two ranks the same way, plus one line on how to climb a rank.
${CTA_RULES} For this format the headline should invite them to comment their rank.`,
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
    guide: `The most common mistakes people make on one bodyweight exercise, and the exact fix for each.
Slide 1: the hook (e.g. "YOUR PUSH-UPS ARE COSTING YOU GAINS"). Body: "3 mistakes almost everyone makes."
Slides 2-4: one mistake per slide. Headline: "MISTAKE 1: <short name>". Body: what it looks like, then "FIX:" and the exact cue.
${CTA_RULES}`,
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
    guide: `A short, specific challenge people can start this week and do with a friend.
Slide 1: the hook, naming the challenge and duration (e.g. "THE 7-DAY PUSH-UP LADDER"). Body: who should try it, one line.
Slide 2: THE RULES: how it works, one rule per line.
Slide 3: THE PLAN: day-by-day or week-by-week numbers, one per line (keep it to 7 lines max).
Slide 4: HOW TO NOT QUIT: 2-3 lines tying it to streaks (never miss twice, do the minimum on bad days).
${CTA_RULES} For this format the headline should tell them to tag or send it to a friend to do it together.`,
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
    guide: `A step-by-step progression ladder from easiest to hardest version of one bodyweight skill, so anyone can find their level.
Slide 1: the hook (e.g. "CAN'T DO ONE PUSH-UP? START HERE."). Body: "Find your level. Climb one step at a time."
Slide 2: LEVELS 1-2, each with the move and the target to beat before moving up (e.g. "3 x 12").
Slide 3: LEVELS 3-4 the same way.
Slide 4: LEVELS 5-6 (the advanced goal), plus one line on how long to stay at each level.
${CTA_RULES}`,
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
    guide: `A relatable, punchy post about discipline, habits or identity that people send to a friend. It must end in one practical rule they can use tomorrow.
Slide 1: the hook, a relatable truth or a bold statement (e.g. "YOU DON'T NEED MOTIVATION. YOU NEED A STREAK."). Body: one line.
Slide 2: THE PROBLEM: what's actually happening, in their words, not a lecture.
Slide 3: THE SHIFT: the reframe.
Slide 4: THE RULE: one practical rule, stated as a command, plus how to apply it tomorrow.
${CTA_RULES}`,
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
    ],
  },
};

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
- "photo_query": a 2-3 word stock photo search that matches the slide (bodyweight exercise, home workout, person training outdoors, determination). No text, no gyms full of machines.

CAPTION RULES ("caption"):
- Line 1 is a scroll-stopping hook under 110 characters (it shows before "more"). Different wording from slide 1.
- Then 2-4 short lines that add value that is NOT on the slides (a tip, the why, a story).
- Then a clear action: save it, send it to a friend, or comment (match the format goal).
- Then: "Start your streak: link in bio."
- End with one easy question people can answer in a few words.
- 60-120 words total. Grade 6 reading level. Line breaks between parts. At most 2 emojis.
- Never mention articles or blog posts. Never invent statistics, studies or testimonials.

"hashtags": exactly 5, always including "#bisonarmy", plus a mix of mid-size niche tags (e.g. #homeworkout #calisthenicsbeginner #bodyweighttraining #fitnessdiscipline). No giant generic tags like #fitness or #gym.

"hook": the slide 1 headline repeated.
"topic": exactly "${topic}".`;
}
