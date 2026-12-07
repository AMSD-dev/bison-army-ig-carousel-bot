# bison-army-ig-carousel-bot

Every day at 13:00 UTC, GitHub Actions makes a 5-slide Instagram carousel and a caption for Bison Army, then uploads them to Google Drive.

## Weekly content rotation

Each day of the week has its own format, so the feed always has a mix of posts people save, share and comment on.

| Day | Format | Goal |
| --- | --- | --- |
| Mon | TODAY'S MISSION: a full 15-min workout to follow | Saves |
| Tue | MYTH vs FACT | Shares |
| Wed | RANK CHECK: self-test with rank tiers | Comments |
| Thu | FORM CHECK: 3 common mistakes and fixes | Saves + shares |
| Fri | CHALLENGE: a 7–30 day challenge to do with a friend | Shares + tags |
| Sat | LEVEL UP: progression ladder, easiest to hardest | Saves |
| Sun | DISCIPLINE: mindset post that ends with one rule | Shares |

To edit the formats, topics, rank names, brand colour or weekly schedule, change `content.js`. To change the slide design, edit `renderSlidePng` in `index.js`.

`history.json` keeps track of which topics each format has used. Once a format has used all of its topics, it starts again from the top.

## Run it yourself

- `npm run preview` makes a sample carousel in `preview_output/` without calling any APIs. Use it to check the design.
- `FORMAT=myth npm start` makes a full post in one chosen format, using real APIs and the Drive upload.

Secrets: `GEMINI_API_KEY`, `UNSPLASH_ACCESS_KEY`, `GDRIVE_FOLDER_ID`, `GDRIVE_CLIENT_ID`, `GDRIVE_CLIENT_SECRET`, `GDRIVE_REFRESH_TOKEN`.
