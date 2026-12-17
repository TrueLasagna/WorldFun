// Builds one landing page per game (/country-guesser/, /flag-guesser/, ...).
// They are for search engines and people arriving from search: each explains
// the game and links straight into it. They are listed in the sitemap and
// linked from the About page, not from the game screens.
//   node scripts/build-seo-pages.js
const fs = require("fs");
const path = require("path");
const root = path.join(__dirname, "..");
const SITE = "https://www.playterrarum.com";
const esc = (t) => t.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/"/g, "&quot;");

const GAMES = [
  {
    slug: "country-guesser", play: "/#map", name: "Country Guesser",
    title: "Country Guesser: Free World Map Quiz of Every Country",
    desc: "Free map quiz: find every country of the world on a blank map. Play the Europe, Africa, Asia, Americas and Oceania map quizzes or all 196 countries. No sign-up.",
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
      ["Is Country Guesser free?", "Yes. Every map quiz on Terrarum is free to play in the browser, with no sign-up."],
      ["How many countries are in the world map quiz?", "The world quiz has 196 countries, including Vatican City, Palestine, Taiwan and Kosovo."],
      ["Can I play only one continent?", "Yes. Choose Europe, Africa, Asia, North America, South America or Oceania for a shorter map quiz."],
      ["Does it work on phones?", "Yes. You can pinch to zoom and tap countries on a phone or tablet."],
    ],
  },
  {
    slug: "flag-guesser", play: "/#flags", name: "Flag Guesser",
    title: "Flag Guesser: Free Flags of the World Quiz",
    desc: "Guess the flag! A free flags of the world quiz with all 196 flags, or the flags of Europe, Africa, Asia, the Americas and Oceania. Learn every country flag. No sign-up.",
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
      ["How many flags are in the quiz?", "The world flag quiz has 196 flags. Each continent has its own shorter quiz."],
      ["Is the flag quiz free?", "Yes, completely free with no account."],
      ["What are the hardest flags to guess?", "Look-alike flags such as Chad and Romania, Indonesia and Monaco, or Australia and New Zealand catch most players out."],
      ["Can I practise only the flags I got wrong?", "Yes. After a round, start a practice round with just your mistakes."],
    ],
  },
  {
    slug: "daily-challenge", play: "/#daily", name: "Daily Challenge",
    title: "Daily Geography Challenge: A New Country Puzzle Every Day",
    desc: "A free daily geography game: name 8 mystery countries highlighted on the map, with three guesses each. A new puzzle every day, the same for everyone. Share your score.",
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
      ["When does the Daily Challenge reset?", "At midnight in your own time zone."],
      ["Is it the same puzzle for everyone?", "Yes. Everyone gets the same 8 countries each day."],
      ["Can I play more than once a day?", "The Daily Challenge is once a day, but the other games on Terrarum can be played as often as you like."],
      ["Is it free?", "Yes, free with no sign-up."],
    ],
  },
  {
    slug: "compare", play: "/#compare", name: "Compare",
    title: "Compare Countries: Which Is Bigger? A Geography Comparison Game",
    desc: "Which country is bigger, richer or higher? A free country comparison game with population, area, GDP, mountains, forests, airports and more. Learn a fact with every answer.",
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
      ["Where does the data come from?", "Population and GDP come from the World Bank; mountains, coastlines, life expectancy and the rest come from the CIA World Factbook."],
      ["How many questions are in a round?", "10, each from a different category."],
      ["Is it free?", "Yes, free with no sign-up."],
    ],
  },
  {
    slug: "road-trip", play: "/#trip", name: "Road Trip",
    title: "Road Trip: Connect Two Countries Over Land, a Geography Route Game",
    desc: "A free geography route puzzle: get from one country to another over land borders. Name the countries in between in as few guesses as you can. Learn which countries border each other.",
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
      ["Can I travel by sea?", "No. Every step must cross a land border."],
      ["How many guesses do I get?", "The number of countries on the shortest route plus 4 spare guesses."],
      ["Is it free?", "Yes, free with no sign-up."],
    ],
  },
];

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
  return `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${esc(g.title)}</title>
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
<meta name="twitter:image" content="${SITE}/og-image.jpg">
<link rel="preconnect" href="https://fonts.googleapis.com">
<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link href="https://fonts.googleapis.com/css2?family=Hanken+Grotesk:wght@300;400;600;800&display=swap" rel="stylesheet">
<link rel="icon" href="/favicon.ico" sizes="48x48">
<link rel="icon" href="/favicon.svg" type="image/svg+xml">
<link rel="icon" href="/favicon-96.png" type="image/png" sizes="96x96">
<link rel="apple-touch-icon" href="/apple-touch-icon.png">
<link rel="manifest" href="/site.webmanifest">
<link rel="stylesheet" href="/styles.css">
<script type="application/ld+json">${JSON.stringify(ld)}</script>
<script>
  window.va = window.va || function () { (window.vaq = window.vaq || []).push(arguments); };
  window.si = window.si || function () { (window.siq = window.siq || []).push(arguments); };
</script>
<script defer src="/_vercel/insights/script.js"></script>
<script defer src="/_vercel/speed-insights/script.js"></script>
</head>
<body>
  <nav class="topbar" aria-label="Main">
    <a class="brand" href="/"><img src="/favicon.svg" alt="" width="34" height="34"><span>Terrarum</span></a>
    <div class="topnav">
      <a href="/#games">Games</a>
      <a class="nav-daily" href="/#daily">Daily Challenge</a>
    </div>
  </nav>
  <article class="about about-page">
    <p class="eyebrow"><i></i> Free geography game</p>
    <h1>${esc(g.h1)}</h1>
    <p>${esc(g.lede)}</p>
    <div class="cta about-cta">
      <a class="primary" href="${g.play}">Play ${esc(g.name)}</a>
      <a class="ghost" href="/#games">All games</a>
    </div>
    <h2>How to play</h2>
    <ol class="about-list">
${g.how.map((s) => `      <li>${esc(s)}</li>`).join("\n")}
    </ol>
${g.sections.map(([h, p]) => `    <h2>${esc(h)}</h2>\n    <p>${esc(p)}</p>`).join("\n")}
    <h2>Questions</h2>
${g.faq.map(([q, a]) => `    <h3>${esc(q)}</h3>\n    <p>${esc(a)}</p>`).join("\n")}
    <div class="cta about-cta">
      <a class="primary" href="${g.play}">Play ${esc(g.name)} now</a>
    </div>
    <h2>More free geography games</h2>
    <ul class="about-list">
${others.map((o) => `      <li><a href="/${o.slug}/">${esc(o.name)}</a>: ${esc(o.h1.split(": ")[1])}</li>`).join("\n")}
    </ul>
  </article>
  <footer class="footer">
    <span class="brand small"><img src="/favicon.svg" alt="" width="22" height="22"> Terrarum</span>
    <nav class="footer-games" aria-label="Games">${GAMES.map((o) => `<a href="/${o.slug}/">${esc(o.name)}</a>`).join(" · ")}</nav>
    <span><a href="/">Play</a> · <a href="/about/">About</a></span>
  </footer>
</body>
</html>
`;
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
