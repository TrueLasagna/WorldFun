// Builds one page per game (/country-guesser/, /flag-guesser/, ...). Each is the
// game itself: a copy of index.html that opens on that game, with the game's own
// title, description and structured data, and a write-up of the game under it
// for people and search engines. Run it after every change to index.html.
//   node scripts/build-seo-pages.js
const fs = require("fs");
const path = require("path");
const root = path.join(__dirname, "..");
const SITE = "https://www.playterrarum.com";
const esc = (t) => t.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/"/g, "&quot;");

const GAMES = [
  {
    slug: "country-guesser", screen: "regions", name: "Country Guesser",
    title: "Country Guesser: Free World Map Quiz | Find Every Country",
    desc: "Free online map quiz: find all 196 countries on a blank world map, or quiz yourself on the countries of Europe, Africa, Asia, the Americas or Oceania.",
    h1: "Country Guesser: the free blank map quiz",
    lede: "Can you find every country on a blank world map? Country Guesser names a country and you click it on an unlabelled map. Play one continent or all 196 countries of the world, right in your browser.",
    how: [
      "Pick a region: the whole world or one continent.",
      "A country is named at the top of the screen.",
      "Click it on the blank map. Zoom in for small countries and islands.",
      "First try turns green, second yellow, third red. Finish all of them as fast as you can.",
    ],
    sections: [
      ["Map quizzes for every continent", "Learn the countries of Europe, Africa, Asia, North America, South America and Oceania one region at a time, then take on the full world map quiz with all 196 countries. The Europe map quiz has 46 countries, Africa has 54, Asia has 48 including the Middle East, North America has 23 with Central America and the Caribbean, South America has 12 and Oceania covers Australia, New Zealand and the Pacific islands."],
      ["Learn geography by playing", "A blank map quiz is one of the quickest ways to learn where countries are. Each round shows you what you missed at the end, and a practice round lets you go over only the countries you got wrong. It works well for school geography lessons, studying for a test, or just getting better at world geography."],
      ["Beat your best time", "Your best score and time for every region are saved in your browser, so you can come back and improve them. There is no account, no sign-up and no download."],
    ],
    faq: [
      ["Is Country Guesser free?", "Yes. Country Guesser is a free map quiz you play in your browser, with no sign-up or download."],
      ["How many countries are in the world map quiz?", "The Country Guesser world map quiz has 196 countries, including Vatican City, Palestine, Taiwan and Kosovo."],
      ["Is there a map quiz for each continent?", "Yes. Country Guesser has a Europe map quiz (46 countries), Africa (54), Asia (48), North America (23), South America (12) and Oceania."],
      ["Does the map quiz work on phones?", "Yes. On a phone or tablet you pinch to zoom and tap each country on the blank map."],
    ],
  },
  {
    slug: "flag-guesser", screen: "regions", name: "Flag Guesser",
    title: "Flag Guesser: Free Flag Quiz | Guess All 196 World Flags",
    desc: "Free online flag quiz: guess the flag of every country in the world, or just the flags of Europe, Africa, Asia, the Americas or Oceania. Learn world flags fast.",
    h1: "Flag Guesser: the free flags of the world quiz",
    lede: "How many country flags do you know? Flag Guesser lays out every flag of a region at once. A country is named and you pick its flag. Play the flags of one continent or all 196 flags of the world.",
    how: [
      "Choose the world or a continent.",
      "All of that region's flags appear on the screen.",
      "A country is named: tap its flag.",
      "Correct flags fade away, so the board gets easier as you go. Beat your best time.",
    ],
    sections: [
      ["Every flag of the world", "From the flags of Europe to the flags of Africa, Asia, North and South America and Oceania, Flag Guesser covers all 196 countries. Look-alike flags, like Chad and Romania, Indonesia and Monaco, or Ireland and Côte d'Ivoire, are all on the board together, so you learn to tell them apart."],
      ["A flag quiz for learning", "Missed a flag? The end screen shows the ones you got wrong, and a practice round gives you those again until they stick. It is a quick way to learn country flags for school, a pub quiz or travel."],
      ["Free, fast and no sign-up", "The flag quiz runs in your browser on a computer, tablet or phone. Your best score for each region is saved on your device."],
    ],
    faq: [
      ["How many flags are in the flags of the world quiz?", "Flag Guesser's world quiz has all 196 country flags. Europe, Africa, Asia, the Americas and Oceania each have their own shorter flag quiz."],
      ["Is the flag quiz free?", "Yes. Flag Guesser is a free flag quiz in your browser, with no account or download."],
      ["What are the hardest flags to guess?", "Look-alike flags such as Chad and Romania, Indonesia and Monaco, or Australia and New Zealand catch out most players in the flag quiz."],
      ["Can I practise only the flags I got wrong?", "Yes. After each flag quiz, Flag Guesser offers a practice round with only the flags you missed."],
    ],
  },
  {
    slug: "daily-challenge", screen: "daily", name: "Daily Challenge",
    title: "Daily Geography Game: Free Daily Country Quiz | Terrarum",
    desc: "Free daily geography game: guess 8 mystery countries on the world map, 3 tries each. A new daily country quiz every day, the same for everyone.",
    h1: "The Daily Challenge: a new geography puzzle every day",
    lede: "Every day Terrarum picks 8 mystery countries, the same for everyone. Each one is highlighted on the world map and you type its name. A short daily geography game you can play with friends and share like a daily word puzzle.",
    how: [
      "A country is highlighted on the map.",
      "Type its name. Suggestions appear as you type, and other names like Czech Republic or Holland work too.",
      "You get three guesses. After two misses you get the first letter as a hint.",
      "Score 3 points for a first-try answer, 2 for the second and 1 for the third, up to 24. Share your result.",
    ],
    sections: [
      ["One puzzle a day, the same for everyone", "The Daily Challenge resets at midnight. Everyone gets the same 8 countries, so you can compare scores with friends, classmates or family. The share card shows how you did without giving away the answers."],
      ["Keep your streak going", "Your games played, average score and daily streak are saved in your browser. Come back every day to build your streak and learn a few new countries each time."],
      ["A fair mix of countries", "Each day's set mixes continents and leaves out the tiniest countries, so every puzzle is a fair test of world geography rather than a hunt for specks on the map."],
    ],
    faq: [
      ["When does the daily geography challenge reset?", "Terrarum's Daily Challenge resets at midnight in your own time zone, with 8 new countries to name."],
      ["Is the daily country quiz the same for everyone?", "Yes. Everyone gets the same 8 countries each day, so you can compare your score with friends."],
      ["Can I play more than one geography game a day?", "The Daily Challenge is one puzzle per day. Terrarum's other games, Country Guesser, Flag Guesser, Compare and Road Trip, have no limit."],
      ["Is the Daily Challenge free?", "Yes. The Daily Challenge is a free daily geography game with no sign-up or download."],
    ],
  },
  {
    slug: "compare", screen: "compare", name: "Compare",
    title: "Compare Countries: Which Country Is Bigger? Free Geography Game",
    desc: "Free country comparison game: which country is bigger, richer or has more people? Compare population, area, GDP and 19 more stats with real World Bank data.",
    h1: "Compare: which country is bigger, richer or higher?",
    lede: "Two countries go head to head on one question. Which is bigger? Which has more people? Which has the higher mountain? Pick one, then see the real numbers and a fact to remember.",
    how: [
      "Two countries appear side by side with their outlines and flags.",
      "Read the question, like 'Which country has more people?'",
      "Pick one. Both numbers are revealed with a fact.",
      "10 questions a round. Keep your streak going and beat your best score.",
    ],
    sections: [
      ["22 kinds of question", "Compare countries by area, population, economy, GDP per person, population density, highest mountain, average elevation, coastline, life expectancy, number of neighbours, how far north the capital is, median age, children per woman, forest cover, how many people live in cities, internet use, mobile phones, airports, railways, alcohol, smoking and CO₂ per person."],
      ["Real data", "The numbers come from the World Bank (2025) and the CIA World Factbook. A question is only asked when the gap is clear, so you are never caught out by rounding."],
      ["Surprising facts", "Did you know Sudan is bigger than Ethiopia, or that Bhutan sits more than 2 km higher on average than the Maldives? Every answer teaches you something new about the world."],
    ],
    faq: [
      ["Where does the country data come from?", "Compare uses World Bank figures for population and GDP, and the CIA World Factbook for area, mountains, coastlines, life expectancy and the other categories."],
      ["How many questions are in a round?", "Each round of Compare has 10 country comparison questions, each from a different category."],
      ["Is the country comparison game free?", "Yes. Compare is free to play in your browser, with no sign-up or download."],
    ],
  },
  {
    slug: "road-trip", screen: "trip", name: "Road Trip",
    title: "Road Trip: Free Geography Border Game | Connect Countries",
    desc: "Free geography border game: travel between two countries over land by naming the neighbouring countries in between. Learn which countries border each other.",
    h1: "Road Trip: connect two countries over land",
    lede: "You start in one country and need to reach another, crossing land borders only. Name the countries you would drive through. Every guess shows whether it is on a shortest route, a small detour or off course.",
    how: [
      "You get a start and an end country, 2 to 5 countries apart.",
      "Type a country you would pass through on the way.",
      "Green means it is on a shortest route, orange a small detour, red off course.",
      "When your countries link the start and the end, you have arrived. Use a hint if you get stuck.",
    ],
    sections: [
      ["Learn which countries border each other", "Road Trip is a fun way to learn the borders of the world: which countries are neighbours, which are landlocked and how to cross a continent. Can you drive from Spain to Russia, or from South Africa to Kenya?"],
      ["A map without borders", "The map shows the land but not the borders, so you have to know your neighbours. Each country you name appears on the map in its colour."],
      ["New routes every time", "Every game is a new route somewhere in the world. Share your result with the coloured squares for each guess."],
    ],
    faq: [
      ["Can I travel by sea in Road Trip?", "No. In Road Trip every step must cross a land border between two neighbouring countries."],
      ["How many guesses do I get?", "You get the number of countries on the shortest land route plus 4 spare guesses."],
      ["Is the Road Trip geography game free?", "Yes. Road Trip is a free geography route puzzle in your browser, with no sign-up or download."],
    ],
  },
];

const INDEX = fs.readFileSync(path.join(root, "index.html"), "utf8");
const swap = (html, from, to) => {
  if (!html.includes(from)) throw new Error("index.html no longer contains: " + from.slice(0, 80));
  return html.replace(from, to);
};

function page(g) {
  const url = `${SITE}/${g.slug}/`;
  const others = GAMES.filter((o) => o !== g);
  const ld = [
    { "@context": "https://schema.org", "@type": "VideoGame", name: `${g.name} · Terrarum`, url, description: g.desc,
      genre: ["Educational", "Puzzle", "Geography"], gamePlatform: "Web browser", applicationCategory: "Game",
      operatingSystem: "Any", isAccessibleForFree: true, offers: { "@type": "Offer", price: "0", priceCurrency: "USD" },
      publisher: { "@type": "Organization", name: "Terrarum", url: SITE + "/" } },
    { "@context": "https://schema.org", "@type": "FAQPage",
      mainEntity: g.faq.map(([q, a]) => ({ "@type": "Question", name: q, acceptedAnswer: { "@type": "Answer", text: a } })) },
    { "@context": "https://schema.org", "@type": "BreadcrumbList", itemListElement: [
      { "@type": "ListItem", position: 1, name: "Terrarum", item: SITE + "/" },
      { "@type": "ListItem", position: 2, name: g.name, item: url }] },
  ];
  const head = `<title>${esc(g.title)}</title>
<meta name="description" content="${esc(g.desc)}">
<link rel="canonical" href="${url}">
<meta name="robots" content="index, follow, max-image-preview:large">
<meta name="theme-color" content="#0a2540">
<meta property="og:type" content="website">
<meta property="og:site_name" content="Terrarum">
<meta property="og:url" content="${url}">
<meta property="og:title" content="${esc(g.title)}">
<meta property="og:description" content="${esc(g.desc)}">
<meta property="og:image" content="${SITE}/og-image.jpg">
<meta property="og:image:width" content="1200">
<meta property="og:image:height" content="630">
<meta name="twitter:card" content="summary_large_image">
<meta name="twitter:title" content="${esc(g.title)}">
<meta name="twitter:description" content="${esc(g.desc)}">
<meta name="twitter:image" content="${SITE}/og-image.jpg">
<script type="application/ld+json">${JSON.stringify(ld)}</script>`;
  const info = `<article class="about about-page game-info" data-path="/${g.slug}/" hidden>
  <h1>${esc(g.h1)}</h1>
  <p>${esc(g.lede)}</p>
  <h2>How to play</h2>
  <ol class="about-list">
${g.how.map((x) => `    <li>${esc(x)}</li>`).join("\n")}
  </ol>
${g.sections.map(([h, p]) => `  <h2>${esc(h)}</h2>\n  <p>${esc(p)}</p>`).join("\n")}
  <h2>Questions</h2>
${g.faq.map(([q, a]) => `  <h3>${esc(q)}</h3>\n  <p>${esc(a)}</p>`).join("\n")}
  <h2>More free geography games</h2>
  <ul class="about-list">
${others.map((o) => `    <li><a href="/${o.slug}/">${esc(o.name)}</a>: ${esc(o.h1.split(": ")[1])}</li>`).join("\n")}
  </ul>
</article>
`;
  let html = INDEX;
  // Head: swap the home page's title, description and structured data for the game's.
  const a = html.indexOf("<title>"), b = html.indexOf("</script>", html.indexOf('type="application/ld+json"')) + "</script>".length;
  if (a < 0 || b < a) throw new Error("index.html head markers not found");
  html = html.slice(0, a) + head + html.slice(b);
  // Open on the game's screen rather than the home screen, so the home page never flashes first.
  html = swap(html, '<section id="home" class="screen active">', '<section id="home" class="screen">');
  html = swap(html, `<section id="${g.screen}" class="screen">`, `<section id="${g.screen}" class="screen active">`);
  if (g.screen === "regions") html = swap(html, '<h2 id="mode-title">Country Guesser</h2>', `<h2 id="mode-title">${esc(g.name)}</h2>`);
  // The write-up goes after the game screens, before the scripts. It stays in the page for
  // search engines but is not shown, so the game page ends at the game.
  html = swap(html, '<script src="/vendor/d3.min.js"></script>', info + '<script src="/vendor/d3.min.js"></script>');
  return html;
}

for (const g of GAMES) {
  fs.mkdirSync(path.join(root, g.slug), { recursive: true });
  fs.writeFileSync(path.join(root, g.slug, "index.html"), page(g));
}
// Sitemap: home, About and the game pages.
const urls = [["", "weekly", "1.0"], ["about/", "monthly", "0.6"], ...GAMES.map((g) => [g.slug + "/", "monthly", "0.8"])];
fs.writeFileSync(path.join(root, "sitemap.xml"), `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${urls.map(([u, f, p]) => `  <url>\n    <loc>${SITE}/${u}</loc>\n    <changefreq>${f}</changefreq>\n    <priority>${p}</priority>\n  </url>`).join("\n")}
</urlset>
`);
console.log("built", GAMES.map((g) => g.slug).join(", "));
