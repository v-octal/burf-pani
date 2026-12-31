import { site } from '../src/site.ts'

export const guides = {
  '/how-to-play/': {
    label: 'How to play',
    title: 'How to Play Burf Pani (Baraf Pani) – Rules and Controls',
    description:
      'Learn how to freeze runners, call for Pani, rescue a teammate and use the desktop and mobile controls in Burf Pani.',
  },
  '/multiplayer/': {
    label: 'Multiplayer',
    title: 'Burf Pani Multiplayer – Create or Join an Online Room',
    description:
      'Play Burf Pani online with friends on phones and computers. Share a room code, pick teams, start a match and troubleshoot connection problems.',
  },
  '/baraf-pani/': {
    label: 'Baraf Pani',
    title: 'What Is Baraf Pani? Indian Freeze Tag Rules | Burf Pani',
    description:
      'Learn what Baraf and Pani mean, how to play the playground game with friends and how the three-minute online version works.',
  },
  '/tips-and-tricks/': {
    label: 'Tips and tricks',
    title: 'Burf Pani Tips for Runners and Chasers – Sprint, Vault and Rescue',
    description:
      'Time a Pani rescue, cut off a runner and save stamina for a vault. Try these tactics in the Last Bell courtyard with bots or friends.',
  },
  '/faq/': {
    label: 'FAQ',
    title: 'Burf Pani FAQ – Players, Devices and Game Settings',
    description:
      'Find out how many people can play Burf Pani, how to play solo, what to do when frozen and how to change camera and graphics settings.',
    type: 'FAQPage',
  },
  '/about/': {
    label: 'About',
    title: 'About Burf Pani · Last Bell – From Playground to Browser',
    description:
      'Explore the hand-drawn courtyard, the rescue mechanic and the technology behind Last Bell, a browser adaptation of the Indian game Baraf Pani.',
    type: 'AboutPage',
  },
}

// Build the visible answers and the FAQ schema from exactly the same text.
const questions = [
  [
    'Is Burf Pani free to play?',
    'Yes. Open burfpani.com in a browser with WebGL 2 and JavaScript enabled. You can play without an account, payment or app installation.',
  ],
  [
    'How many people can play?',
    'Play solo against bots or bring 2 to 12 people into an online room. Choose 1 to 4 chasers and 1 to 8 runners before creating the room. The default is one chaser and five runners. Bots take the remaining spots.',
  ],
  [
    'Can two friends play on opposite teams without bots?',
    'Yes. Set the teams to one chaser and one runner before creating an online room. Pick opposite roles and ready up. The first tag ends the match because there is no teammate to rescue the runner.',
  ],
  [
    'Can I play on a phone against someone on a laptop?',
    'Yes. Join the same online room from each device. On a phone, use the left stick to move, swipe to look around and hold the lightning button to sprint.',
  ],
  [
    'How long does a round last?',
    'Up to three minutes. Chasers win as soon as every runner is frozen at once. Runners win if at least one of them is free when the timer expires.',
  ],
  [
    'What can I do while frozen?',
    'Press Space or tap Pani to signal your position. A teammate needs to stay beside you for about a second to free you. In solo play, press E or tap Swap to control another free runner if one is available.',
  ],
  [
    'How do I switch views or reverse touchpad movement?',
    'Press V or tap the camera button to switch between first and third person. Open Settings and toggle Invert touchpad camera to reverse two-finger swipes and wheel scrolling.',
  ],
  [
    'How can I make the game run more smoothly?',
    'Open Settings and change Graphics to Performance. If the courtyard still stutters, try a solo round. If only online matches lag, check your connection or try a different network.',
  ],
  [
    'Does pausing stop an online match?',
    'No. The clock keeps running for everyone in the room. Use a solo match if you need to pause mid-round.',
  ],
]
const escape = (text) => text.replaceAll('&', '&amp;').replaceAll('"', '&quot;').replaceAll('<', '&lt;')

export function renderGuide(path, body) {
  const { label, title, description, type = 'WebPage' } = guides[path]
  const url = site + path
  const page = {
    '@context': 'https://schema.org',
    '@type': type,
    '@id': url + '#page',
    url,
    name: title,
    description,
    inLanguage: 'en',
    isPartOf: { '@id': site + '/#site' },
    about: { '@id': site + '/#game', '@type': 'VideoGame', name: 'Burf Pani · Last Bell', url: site + '/' },
    breadcrumb: {
      '@type': 'BreadcrumbList',
      itemListElement: [
        { '@type': 'ListItem', position: 1, name: 'Burf Pani', item: site + '/' },
        { '@type': 'ListItem', position: 2, name: label, item: url },
      ],
    },
  }
  if (type === 'FAQPage') {
    page.mainEntity = questions.map(([name, text]) => ({
      '@type': 'Question',
      name,
      acceptedAnswer: { '@type': 'Answer', text },
    }))
    body = body.replace(
      '<!-- answers -->',
      questions.map(([q, a]) => `<h2>${escape(q)}</h2><p>${escape(a)}</p>`).join('\n'),
    )
  }
  const links = Object.entries(guides)
    .map(
      ([href, guide]) => `<a href="${href}"${path === href ? ' aria-current="page"' : ''}>${guide.label}</a>`,
    )
    .join('\n')
  return `<!doctype html>
<html lang="en">
  <head>
    <meta charset="utf-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1" />
    <title>${escape(title)}</title>
    <meta name="description" content="${escape(description)}" />
    <link rel="canonical" href="${url}" />
    <link rel="icon" type="image/svg+xml" href="/favicon.svg" />
    <link rel="stylesheet" href="/how-to-play/guide.css" />
    <meta name="theme-color" content="#fff8e6" />
    <meta name="robots" content="index,follow,max-image-preview:large" />
    <meta property="og:site_name" content="Burf Pani" />
    <meta property="og:type" content="website" />
    <meta property="og:url" content="${url}" />
    <meta property="og:title" content="${escape(title)}" />
    <meta property="og:description" content="${escape(description)}" />
    <meta property="og:image" content="${site}/burf-pani.jpg" />
    <meta property="og:image:width" content="1200" />
    <meta property="og:image:height" content="630" />
    <meta property="og:image:alt" content="The Last Bell courtyard with a runner frozen in ice." />
    <meta name="twitter:card" content="summary_large_image" />
    <script type="application/ld+json">${JSON.stringify(page).replaceAll('<', '\\u003c')}</script>
  </head>
  <body>
    <header>
      <a href="/" class="logo">Burf <span>Pani</span></a>
      <a class="play" href="/">Play now →</a>
    </header>
    <nav aria-label="Game guides">${links}</nav>
    <main>
      ${body}
      <a class="play" href="/">Play Burf Pani →</a>
    </main>
  </body>
</html>`
}
