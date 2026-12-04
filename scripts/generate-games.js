const fs = require("fs");
const path = require("path");

const BASE_URL = "https://mon-site-jeux-dqxm.vercel.app";
const FEED_URL =
  "https://gamemonetize.com/feed.php?format=0&num=50&page=";

const TOTAL_PAGES = 10;
const GAMES_PER_PAGE = 50;
const RELATED_GAMES_COUNT = 6;

const gamesDir = path.join(process.cwd(), "games");
const manifestPath = path.join(gamesDir, "_generated.json");

function escapeHtml(value) {
  return String(value || "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#039;");
}

function escapeXml(value) {
  return String(value || "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&apos;");
}

function slugify(text) {
  return (
    String(text || "game")
      .toLowerCase()
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "")
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-+|-+$/g, "")
      .substring(0, 80) || "game"
  );
}

function cleanText(value) {
  return String(value || "")
    .replace(/<[^>]*>/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function truncateText(text, maxLength = 160) {
  const cleaned = cleanText(text);
  if (cleaned.length <= maxLength) {
    return cleaned;
  }
  return `${cleaned.slice(0, maxLength - 3).trim()}...`;
}

function getTitle(game) {
  return cleanText(
    game.title ||
      game.name ||
      game.game_name ||
      game.gameTitle ||
      "Free Online Game"
  );
}

function getCategory(game) {
  return cleanText(
    game.category ||
      game.genre ||
      game.cat ||
      "Arcade"
  );
}

function getInstructions(game, title, category) {
  const rawInstructions = cleanText(
    game.instructions ||
      game.controls ||
      game.how_to_play ||
      ""
  );

  if (rawInstructions && rawInstructions.length >= 20) {
    return rawInstructions;
  }

  return `Launch ${title} directly in your browser. Use your mouse or keyboard controls to interact with the game screen, complete objectives, and beat your high score in this ${category} title.`;
}

function getGameUrl(game) {
  return (
    game.url ||
    game.game_url ||
    game.gameurl ||
    game.link ||
    game.play_url ||
    game.game_link ||
    ""
  );
}

function getThumbnail(game) {
  return (
    game.thumb ||
    game.thumbnail ||
    game.image ||
    game.image_url ||
    game.thumb_url ||
    game.thumbnail_url ||
    ""
  );
}

function getDescription(game, title, category) {
  const rawDescription = cleanText(
    game.description ||
      game.desc ||
      game.summary ||
      ""
  );

  if (rawDescription && rawDescription.length >= 40) {
    return rawDescription;
  }

  return `Play ${title} online for free on ArcadePulse. Dive into this ${category} browser game with instant play, no downloads required, and smooth desktop or mobile support.`;
}

function getTips(title, category) {
  return [
    `Take the first moments in ${title} to test responsiveness and controls before rushing into high-risk moves.`,
    `In ${category} games, pattern recognition and steady timing usually beat frantic button-mashing.`,
    `Replay ${title} to refine your route, optimize resource use, and set a stronger personal record.`
  ];
}

function validUrl(value) {
  if (!value) {
    return "";
  }

  try {
    const url = new URL(value);

    if (
      url.protocol !== "http:" &&
      url.protocol !== "https:"
    ) {
      return "";
    }

    return url.href;
  } catch {
    return "";
  }
}

async function getGames() {
  const allGames = [];

  for (let page = 1; page <= TOTAL_PAGES; page++) {
    const url = `${FEED_URL}${page}&limit=${GAMES_PER_PAGE}`;

    console.log(
      `Downloading GameMonetize page ${page}/${TOTAL_PAGES}...`
    );

    try {
      const response = await fetch(url, {
        headers: {
          "User-Agent": "ArcadePulse Game Generator"
        }
      });

      if (!response.ok) {
        console.log(
          `Page ${page} returned HTTP ${response.status}`
        );
        continue;
      }

      const text = await response.text();

      let data;

      try {
        data = JSON.parse(text);
      } catch (error) {
        console.log(
          `Page ${page} did not return valid JSON.`
        );
        continue;
      }

      let games = [];

      if (Array.isArray(data)) {
        games = data;
      } else if (Array.isArray(data.games)) {
        games = data.games;
      } else if (Array.isArray(data.data)) {
        games = data.data;
      } else if (Array.isArray(data.items)) {
        games = data.items;
      }

      console.log(
        `Found ${games.length} games on page ${page}.`
      );

      allGames.push(...games);
    } catch (error) {
      console.log(
        `Error while downloading page ${page}: ${error.message}`
      );
    }
  }

  return allGames;
}

function getRelatedGames(allGames, currentSlug, category) {
  const sameCategory = allGames.filter(
    item =>
      item.slug !== currentSlug &&
      item.category.toLowerCase() === category.toLowerCase()
  );

  const fallback = allGames.filter(
    item => item.slug !== currentSlug
  );

  const combined = [...sameCategory, ...fallback];
  const unique = [];
  const seen = new Set();

  for (const item of combined) {
    if (!seen.has(item.slug)) {
      seen.add(item.slug);
      unique.push(item);
    }
    if (unique.length >= RELATED_GAMES_COUNT) {
      break;
    }
  }

  return unique;
}

function createGameHtml(gameMeta, relatedGames) {
  const {
    title,
    slug,
    gameUrl,
    thumbnail,
    category,
    description,
    instructions,
    tips
  } = gameMeta;

  if (!gameUrl) {
    return null;
  }

  const safeTitle = escapeHtml(title);
  const safeCategory = escapeHtml(category);
  const safeDescription = escapeHtml(description);
  const safeMetaDescription = escapeHtml(
    truncateText(description, 158)
  );
  const safeInstructions = escapeHtml(instructions);
  const safeGameUrl = escapeHtml(gameUrl);
  const safeThumbnail = escapeHtml(thumbnail);
  const canonical = `${BASE_URL}/games/${slug}.html`;

  const image = thumbnail
    ? `
      <img
        src="${safeThumbnail}"
        alt="${safeTitle} gameplay preview"
        class="game-image"
        loading="lazy"
      >
    `
    : "";

  const tipsHtml = tips
    .map(tip => `<li>${escapeHtml(tip)}</li>`)
    .join("");

  const relatedHtml = relatedGames
    .map(
      item => `
      <a class="related-card" href="${BASE_URL}/games/${escapeHtml(item.slug)}.html">
        <span class="related-cat">${escapeHtml(item.category)}</span>
        <strong class="related-title">${escapeHtml(item.title)}</strong>
      </a>
    `
    )
    .join("");

  const jsonLd = {
    "@context": "https://schema.org",
    "@graph": [
      {
        "@type": "VideoGame",
        name: title,
        description: description,
        genre: category,
        applicationCategory: "Game",
        playMode: "SinglePlayer",
        url: canonical,
        ...(thumbnail ? { image: thumbnail } : {})
      },
      {
        "@type": "BreadcrumbList",
        itemListElement: [
          {
            "@type": "ListItem",
            position: 1,
            name: "Home",
            item: `${BASE_URL}/`
          },
          {
            "@type": "ListItem",
            position: 2,
            name: "Games",
            item: `${BASE_URL}/games/`
          },
          {
            "@type": "ListItem",
            position: 3,
            name: title,
            item: canonical
          }
        ]
      }
    ]
  };

  return `<!DOCTYPE html>
<html lang="en">

<head>

<meta charset="UTF-8">

<meta
  name="viewport"
  content="width=device-width, initial-scale=1.0"
>

<title>
${safeTitle} - Play Free ${safeCategory} Game Online | ArcadePulse
</title>

<meta
  name="description"
  content="${safeMetaDescription}"
>

<meta
  name="robots"
  content="index, follow"
>

<link
  rel="canonical"
  href="${canonical}"
>

<meta
  property="og:title"
  content="${safeTitle} - ArcadePulse"
>

<meta
  property="og:description"
  content="${safeMetaDescription}"
>

<meta
  property="og:url"
  content="${canonical}"
>

<meta
  property="og:type"
  content="website"
>

${
  thumbnail
    ? `
<meta
  property="og:image"
  content="${safeThumbnail}"
>
`
    : ""
}

<style>

* {
  box-sizing: border-box;
}

body {
  margin: 0;
  background: #071426;
  color: #ffffff;
  font-family: Arial, sans-serif;
}

header {
  background: #0b1d35;
  border-bottom: 1px solid #1b3557;
  padding: 18px 20px;
}

.nav-wrap {
  max-width: 1200px;
  margin: 0 auto;
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 15px;
}

header a.brand {
  color: #4da3ff;
  text-decoration: none;
  font-size: 26px;
  font-weight: bold;
}

nav {
  display: flex;
  flex-wrap: wrap;
  gap: 18px;
}

nav a {
  color: #d6e4f5;
  text-decoration: none;
  font-size: 14px;
}

nav a:hover {
  color: #4da3ff;
}

main {
  max-width: 1200px;
  margin: auto;
  padding: 25px 15px 60px;
}

.badge {
  display: inline-block;
  background: #122b4d;
  color: #7cc0ff;
  border: 1px solid #264c7d;
  border-radius: 999px;
  padding: 4px 12px;
  font-size: 12px;
  margin-bottom: 10px;
}

.hero-head {
  text-align: center;
  margin-bottom: 20px;
}

h1 {
  text-align: center;
  font-size: 32px;
  margin: 0 0 12px;
}

.description {
  max-width: 850px;
  margin: 0 auto 25px;
  color: #b8c7d9;
  text-align: center;
  line-height: 1.65;
}

.game-image {
  display: block;
  width: 100%;
  max-width: 360px;
  margin: 0 auto 25px;
  border-radius: 12px;
  border: 1px solid #1b3557;
}

.game-container {
  background: #0b1d35;
  border: 1px solid #1b3557;
  border-radius: 12px;
  padding: 15px;
}

iframe {
  display: block;
  width: 100%;
  height: 650px;
  border: 0;
  border-radius: 8px;
  background: #000000;
}

.guide-grid {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(280px, 1fr));
  gap: 20px;
  margin-top: 30px;
}

.guide-card {
  background: #0b1d35;
  border: 1px solid #1b3557;
  border-radius: 12px;
  padding: 20px;
}

.guide-card h2 {
  margin: 0 0 12px;
  font-size: 20px;
  color: #4da3ff;
}

.guide-card p,
.guide-card li {
  color: #c6d5e8;
  line-height: 1.6;
  font-size: 15px;
}

.guide-card ul {
  margin: 0;
  padding-left: 20px;
}

.related-section {
  margin-top: 35px;
}

.related-section h2 {
  font-size: 22px;
  margin: 0 0 16px;
}

.related-grid {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(220px, 1fr));
  gap: 14px;
}

.related-card {
  display: block;
  background: #0b1d35;
  border: 1px solid #1b3557;
  border-radius: 10px;
  padding: 14px;
  text-decoration: none;
  color: #ffffff;
}

.related-card:hover {
  border-color: #4da3ff;
}

.related-cat {
  display: block;
  font-size: 11px;
  color: #7cc0ff;
  margin-bottom: 6px;
}

.related-title {
  font-size: 15px;
  line-height: 1.4;
}

.back {
  display: inline-block;
  margin-top: 28px;
  color: #4da3ff;
  text-decoration: none;
}

.back:hover {
  text-decoration: underline;
}

footer {
  padding: 30px 20px;
  text-align: center;
  color: #8294aa;
  border-top: 1px solid #1b3557;
  background: #0b1d35;
}

.footer-links {
  margin-top: 10px;
  display: flex;
  flex-wrap: wrap;
  justify-content: center;
  gap: 16px;
}

.footer-links a {
  color: #9cb2cc;
  text-decoration: none;
  font-size: 13px;
}

.footer-links a:hover {
  color: #4da3ff;
}

@media (max-width: 700px) {

  h1 {
    font-size: 25px;
  }

  iframe {
    height: 500px;
  }

}

</style>

<script type="application/ld+json">
${JSON.stringify(jsonLd, null, 2)}
</script>

</head>

<body>

<header>
  <div class="nav-wrap">
    <a class="brand" href="${BASE_URL}/">
      ArcadePulse
    </a>
    <nav aria-label="Primary Navigation">
      <a href="${BASE_URL}/">Home</a>
      <a href="${BASE_URL}/games/">All Games</a>
      <a href="${BASE_URL}/about.html">About</a>
      <a href="${BASE_URL}/privacy.html">Privacy</a>
      <a href="${BASE_URL}/contact.html">Contact</a>
    </nav>
  </div>
</header>

<main>

<div class="hero-head">
  <span class="badge">${safeCategory}</span>
  <h1>
    ${safeTitle}
  </h1>
</div>

<p class="description">
${safeDescription}
</p>

${image}

<div class="game-container">

<iframe
  src="${safeGameUrl}"
  title="${safeTitle}"
  allowfullscreen
  loading="lazy"
  referrerpolicy="no-referrer-when-downgrade">
</iframe>

</div>

<section class="guide-grid" aria-label="Game Guide">
  <article class="guide-card">
    <h2>How to Play ${safeTitle}</h2>
    <p>${safeInstructions}</p>
  </article>
  <article class="guide-card">
    <h2>Tips &amp; Gameplay Notes</h2>
    <ul>
      ${tipsHtml}
    </ul>
  </article>
</section>

<section class="related-section" aria-label="More Games">
  <h2>More Free Games to Try</h2>
  <div class="related-grid">
    ${relatedHtml}
  </div>
</section>

<a
  class="back"
  href="${BASE_URL}/"
>
← Back to all free online games
</a>

</main>

<footer>

<div>
© ${new Date().getFullYear()} ArcadePulse — Free Online Games
</div>
<div class="footer-links">
  <a href="${BASE_URL}/">Home</a>
  <a href="${BASE_URL}/games/">All Games</a>
  <a href="${BASE_URL}/about.html">About Us</a>
  <a href="${BASE_URL}/privacy.html">Privacy Policy</a>
  <a href="${BASE_URL}/contact.html">Contact</a>
</div>

</footer>

</body>

</html>
`;
}

function createGamesIndex(games) {
  const list = games
    .map(
      game => `
<li>
  <a href="${BASE_URL}/games/${escapeHtml(game.slug)}.html">
    ${escapeHtml(game.title)}
  </a>
  <span>(${escapeHtml(game.category)})</span>
</li>
`
    )
    .join("");

  return `<!DOCTYPE html>
<html lang="en">

<head>

<meta charset="UTF-8">

<meta
  name="viewport"
  content="width=device-width, initial-scale=1.0"
>

<title>
All Free Online Games | ArcadePulse
</title>

<meta
  name="description"
  content="Browse and play free online browser games by genre on ArcadePulse with instant play and no downloads."
>

<meta
  name="robots"
  content="index, follow"
>

<link
  rel="canonical"
  href="${BASE_URL}/games/"
>

<style>

body {
  background: #071426;
  color: white;
  font-family: Arial, sans-serif;
  max-width: 1000px;
  margin: auto;
  padding: 30px 20px 60px;
}

a {
  color: #4da3ff;
}

li {
  margin: 10px 0;
}

span {
  color: #9cb2cc;
  font-size: 13px;
  margin-left: 6px;
}

</style>

</head>

<body>

<p><a href="${BASE_URL}/">← Back to Home</a></p>

<h1>
All Free Online Games
</h1>

<p>
Browse and play free online games on ArcadePulse (${games.length} titles available).
</p>

<ul>

${list}

</ul>

</body>

</html>`;
}

function createSitemap(games) {
  const lastmod = new Date().toISOString().split("T")[0];
  const urls = [];

  urls.push(`
  <url>
    <loc>${escapeXml(BASE_URL)}/</loc>
    <lastmod>${lastmod}</lastmod>
    <changefreq>daily</changefreq>
    <priority>1.0</priority>
  </url>`);

  urls.push(`
  <url>
    <loc>${escapeXml(BASE_URL)}/games/</loc>
    <lastmod>${lastmod}</lastmod>
    <changefreq>daily</changefreq>
    <priority>0.8</priority>
  </url>`);

  for (const game of games) {
    urls.push(`
  <url>
    <loc>${escapeXml(BASE_URL)}/games/${escapeXml(game.slug)}.html</loc>
    <lastmod>${lastmod}</lastmod>
    <changefreq>weekly</changefreq>
    <priority>0.7</priority>
  </url>`);
  }

  return `<?xml version="1.0" encoding="UTF-8"?>
<urlset
  xmlns="http://www.sitemaps.org/schemas/sitemap/0.9"
>
${urls.join("")}
</urlset>
`;
}

function isSafeChildPath(parentDir, targetPath) {
  const resolvedParent = path.resolve(parentDir);
  const resolvedTarget = path.resolve(targetPath);
  return resolvedTarget.startsWith(`${resolvedParent}${path.sep}`);
}

async function main() {
  console.log("");
  console.log("====================================");
  console.log(" ArcadePulse SEO Game Generator");
  console.log("====================================");
  console.log("");

  fs.mkdirSync(gamesDir, {
    recursive: true
  });

  // Remove ONLY files created by this generator previously.
  if (fs.existsSync(manifestPath)) {
    try {
      const oldFiles = JSON.parse(
        fs.readFileSync(manifestPath, "utf8")
      );

      if (Array.isArray(oldFiles)) {
        for (const filename of oldFiles) {
          if (typeof filename !== "string") {
            continue;
          }
          const filePath = path.join(gamesDir, filename);
          if (
            isSafeChildPath(gamesDir, filePath) &&
            fs.existsSync(filePath)
          ) {
            fs.unlinkSync(filePath);
          }
        }
      }
    } catch (error) {
      console.log(
        "Previous manifest could not be read."
      );
    }
  }

  const rawGames = await getGames();

  console.log("");
  console.log(
    `Total games received: ${rawGames.length}`
  );

  const usedSlugs = new Set();
  const seenGameUrls = new Set();
  const preparedGames = [];

  for (const game of rawGames) {
    const title = getTitle(game);
    const gameUrl = validUrl(getGameUrl(game));

    if (!title || !gameUrl || seenGameUrls.has(gameUrl)) {
      continue;
    }

    seenGameUrls.add(gameUrl);

    const category = getCategory(game);
    const description = getDescription(game, title, category);
    const instructions = getInstructions(game, title, category);
    const thumbnail = validUrl(getThumbnail(game));
    const tips = getTips(title, category);

    const baseSlug = slugify(title);
    let slug = baseSlug;
    let number = 2;

    while (usedSlugs.has(slug)) {
      slug = `${baseSlug}-${number}`;
      number++;
    }

    usedSlugs.add(slug);

    preparedGames.push({
      title,
      slug,
      filename: `${slug}.html`,
      gameUrl,
      thumbnail,
      category,
      description,
      instructions,
      tips
    });
  }

  for (const gameMeta of preparedGames) {
    const relatedGames = getRelatedGames(
      preparedGames,
      gameMeta.slug,
      gameMeta.category
    );

    const html = createGameHtml(gameMeta, relatedGames);

    if (!html) {
      continue;
    }

    fs.writeFileSync(
      path.join(gamesDir, gameMeta.filename),
      html,
      "utf8"
    );
  }

  // Save list of generated files.
  fs.writeFileSync(
    manifestPath,
    JSON.stringify(
      preparedGames.map(game => game.filename),
      null,
      2
    ),
    "utf8"
  );

  // Create the games directory index.
  fs.writeFileSync(
    path.join(gamesDir, "index.html"),
    createGamesIndex(preparedGames),
    "utf8"
  );

  // Update sitemap.xml.
  fs.writeFileSync(
    path.join(process.cwd(), "sitemap.xml"),
    createSitemap(preparedGames),
    "utf8"
  );

  console.log("");
  console.log("====================================");
  console.log(
    `Generated pages: ${preparedGames.length}`
  );
  console.log("Sitemap updated.");
  console.log("====================================");
  console.log("");
}

main().catch(error => {
  console.error("");
  console.error("GENERATION FAILED:");
  console.error(error);
  console.error("");

  process.exit(1);
});
