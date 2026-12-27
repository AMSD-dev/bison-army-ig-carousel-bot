# bison-army-ig-carousel-bot

Every day, starting just after midnight Toronto time, GitHub Actions makes a 5-slide Instagram carousel and a caption for Bison Army, then uploads them to Google Drive.

## Weekly content rotation

Each day of the week has its own format, so the feed always has a mix of posts people save, share and comment on.

| Day | Format | The one request |
| --- | --- | --- |
| Mon | TODAY'S MISSION | Save |
| Tue | DISCIPLINE | Send to a friend |
| Wed | INSIDE THE APP / RANK CHECK (take turns) | Start free / comment rank |
| Thu | FORM CHECK / LEVEL UP (take turns) | Save |
| Fri | DISCIPLINE | Send to a friend |
| Sat | CHALLENGE / MYTH vs FACT (take turns) | Send to a friend |
| Sun | DISCIPLINE | Send to a friend |

To edit the formats, topics, rank names, brand colour or weekly schedule, change `content.js`. To change the slide design, edit `renderSlide` in `index.js`.

`history.json` keeps track of which topics each format has used. Once a format has used all of its topics, it starts again from the top.

## Pictures

- Exercise slides use the app's own drawings (`assets/exercises`), and only when the slide names that exact exercise. Set `USE_EXERCISE_IMAGES = false` in `content.js` to turn them off.
- The last slide always shows an app screenshot (`assets/app`). Replace those files when the app's design changes, keeping the names.
- Discipline covers use our own photos first (`assets/photos`), then Unsplash. An Unsplash photo is only used if its description fits the scene, and never twice within 30 days. If nothing fits, the slide gets a plain dark background.
- `reel.mp4` is a silent 9:16 version of the same slides, without "SWIPE". Add music in Instagram.

## Run it yourself

- `npm run preview` makes a sample carousel in `preview_output/` without calling any APIs. Use it to check the design. `FORMAT=mission`, `mindset`, `app` or `rank_test` picks the sample.
- `FORMAT=myth npm start` makes a full post in one chosen format, using real APIs and the Drive upload.

Secrets: `GEMINI_API_KEY`, `UNSPLASH_ACCESS_KEY`, `GDRIVE_FOLDER_ID`, `GDRIVE_CLIENT_ID`, `GDRIVE_CLIENT_SECRET`, `GDRIVE_REFRESH_TOKEN`.

## One post a day, guaranteed

- GitHub often starts scheduled runs hours late or drops them, so the bot tries every 2 hours from 12:17 AM to 4:17 PM (Toronto). The first run that gets through makes the post, usually overnight.
- `history.json` is the bot's memory. It records every post (date, format, topic). Before doing anything, the bot checks it and stops if today is already done, so backups, re-runs and double clicks can't make a second post. It also uses it to avoid repeating topics.
- As a second check, the bot also looks at the dated folders in Google Drive. You can delete those folders once you've posted.
- To make an extra post anyway, use "Run workflow" and tick **force**.
- While uploading, a folder is named "... (uploading)". If the upload fails, that folder goes to the trash and the next run tries again.
- Don't edit or replace `history.json` by hand. Every run fetches the newest copy before it starts, including re-runs.

## When a run fails

Open the failed run in the Actions tab, then the "Generate slides" step. If the bot recognizes the problem, a line starting with "WHAT THIS MEANS" explains it. The most common one is `invalid_grant`: Google's saved sign-in has expired. That happens every 7 days while your Google Cloud OAuth app is in "Testing" mode. Set it to "In production" and make a new refresh token once.
