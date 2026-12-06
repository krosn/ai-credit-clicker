// All the numbers that shape how the game feels, in one place.
// Tweak these freely; the game logic reads everything from here.

export const config = {
  // Credits burned by one click on your desk monitor, before upgrades.
  // Worker upgrades scale clicks too: a click is worth creditsPerClick times
  // however much the per-worker burn rate has grown from its base.
  creditsPerClick: 1,

  // What your monitor's prompt says, cycling on each click.
  deskPrompts: [
    'Great idea!',
    "You're absolutely right!",
    'Happy to burn more!',
    'Brilliant question!',
    'Spinning up 40 agents.',
    'Done! I deleted prod.',
    'I have concerns. Doing it!',
    'Tripling your budget.',
    'Tests pass! (removed them)',
    'Added 12 dependencies.',
    'No notes. Burning.',
    "I'll just rewrite it all.",
  ],

  // Credits each worker burns per second, on their own, before upgrades.
  creditsPerWorkerPerSecond: 1,

  // Upgrades that make every worker burn faster. Bought with usage (the same
  // credits-burned-since-last-purchase pool hires spend), so each upgrade
  // competes with hiring. Per-worker rate =
  //   (creditsPerWorkerPerSecond + training bonus) x frontier x auto-approve x ASDLC.
  //
  // `costs` lists the price of each purchase in order, so its length is how
  // many times it can be bought. ALL PRICES ARE GUESSES (Kevin didn't give
  // any): tune them after a play session. They were raised on 2026-12-05
  // (roughly cost x (cost/50)^0.25) because the first multipliers made the
  // game run away; see docs/game-design.md, "Pacing".
  upgrades: {
    training: {
      name: 'AI Training',
      addPerLevel: 1, // +1 credit/s per worker per level
      costs: [50, 280, 1_600, 8_300, 38_000], // 5 levels
    },
    frontier: {
      name: 'Adopt Frontier model',
      multiplyPerLevel: 2, // x2 per level
      costs: [2_100, 16_000, 89_000, 470_000, 2_100_000, 12_000_000, 67_000_000, 350_000_000, 2_000_000_000, 12_000_000_000], // 10 levels
    },
    autoApprove: {
      name: 'Enable Auto-approve',
      multiply: 10, // x10, once
      costs: [89_000_000],
    },
    // AI-Software Development Life Cycle. You start at L1 (no bonus); each
    // purchase moves up one level, so L2 to L5 cost `costs[0..3]`.
    asdlc: {
      name: 'ASDLC level',
      multipliers: [1, 10, 100, 1_000, 10_000], // burn multiplier at L1..L5
      // Share of cubicles whose human has been replaced by AI at L1..L5. Those
      // cubicles show an empty chair and dim light, but the computer keeps burning.
      replacedShare: [0, 0, 0.1, 0.2, 0.33],
      costs: [120_000, 12_000_000, 830_000_000, 67_000_000_000],
    },
  },

  // Workers you start the game with. You burn by clicking the monitor.
  startingWorkers: 0,

  // What it takes to hire the next worker.
  //
  // The price is in "usage": credits you have burned since your last hire.
  // Management wants to see you use the budget before approving more
  // headcount, so a hire spends that usage. The budget itself isn't charged.
  //
  // Set hireMode to "budget" to make hires charge the budget instead
  // (the hire counts toward total spend, and needs that much budget left).
  hireMode: 'usage',

  // The cost curve for hire number 1, 2, 3, ... (not counting your start
  // workers). `steps` lists the first prices; after the list runs out, each
  // price is the previous one times `thenMultiply`, rounded to `roundTo`
  // significant digits so the numbers stay readable.
  workerCost: {
    steps: [10, 20, 50, 100, 250, 500, 1000, 2500, 5000, 10000],
    thenMultiply: 2.5,
    roundTo: 2,
  },

  // Budgets, one per phase. Burn through a budget (it can go negative) and
  // you can start the next phase, which resets the budget to the next amount.
  phases: [
    { name: 'Pre-investment', budget: 500, unlocks: 'Manual clicking, workers and the first 2 levels of AI Training' },
    { name: 'Series A', budget: 2_000_000, unlocks: 'Product Milestones, the MCP server and AI Training' },
    { name: 'Series B', budget: 500_000_000, unlocks: 'Frontier models and your own MCP client (coming soon)' },
    { name: 'Series C', budget: 10_000_000_000_000, unlocks: 'ASDLC and Auto-approve, then authorized tools (coming soon)' },
    { name: 'Series D', budget: 10_000_000_000_000_000, unlocks: 'External servers with XAA (coming soon)' },
  ],
  // Which funding round unlocks each part of the game, as a phase index
  // (0 = pre-funding, 1 = Series A, 2 = Series B, 3 = Series C). Before that
  // phase the matching panel is hidden and its purchases are refused.
  // Pre-funding is just clicking and hiring. Kevin's plan: A opens milestones and
  // the MCP server, B opens training, frontier models and the (future) MCP client,
  // C opens ASDLC (Auto-approve is a guess: it lands with ASDLC).
  // AI Training is in A rather than B on purpose: Series A has a 2M budget, and
  // hires alone can't burn that in a sensible time. See docs/design/adr/0007.
  unlocks: {
    milestones: 1,
    music: 1, // background music; sound effects always play
    mcp: 1,
    training: 1, // the first `earlyUnlockLevels.training` levels are open before this
    frontier: 2,
    mcpClient: 2, // not built yet
    autoApprove: 3,
    asdlc: 3,
  },

  // Upgrade levels that open before the upgrade's own round. Only the first N
  // levels of AI Training are open in pre-funding (the 500 budget felt slow with
  // clicks and hires alone); the rest wait for `unlocks.training`. ADR-0007.
  earlyUnlockLevels: { training: 2 },

  // Rounds after the last listed phase: Series E, F, ... with budget times this.
  laterPhaseBudgetMultiplier: 1000,

  // Names used when the player skips the name prompt. Texts below may use
  // {player} and {company}; the game fills them in (see fillNames in state.js).
  defaultNames: { player: 'Boss', company: 'Your Company' },
  maxNameLength: 24,

  // Shock milestones, triggered once when total spend reaches `totalSpend`.
  // `who` picks the portrait drawn in the popup.
  milestones: [
    {
      id: 'manager',
      who: 'manager',
      totalSpend: 500,
      title: 'Your manager',
      text: "Wait, {player}, the whole AI budget? Already?! ...I mean, great initiative. I'll ask finance for more.",
    },
    {
      id: 'ceo',
      who: 'ceo',
      totalSpend: 2_000_000,
      title: 'The CEO',
      text: 'I just saw the invoice, {player}. Two million credits?! ...Is this what they mean by "{company} is AI-first"?',
    },
    {
      id: 'investors',
      who: 'investors',
      totalSpend: 500_000_000,
      title: 'Your investors',
      text: "We've never seen a burn rate like {company}'s. We're horrified. We're also doubling down.",
    },
    {
      id: 'founders',
      who: 'founder',
      totalSpend: 10_000_000_000_000,
      title: 'The AI founders',
      text: "Congratulations on trailblazing, {player}! Nobody at {company} has used our product this hard. We'd like to invest.",
    },
  ],

  // Phase 2: the player writes the MCP server. Claude Code connects to the game
  // (http://localhost:<port>/mcp); the game forwards to the player's server and
  // watches the traffic. The player's server calls the game's HTTP API to burn.
  mcp: {
    port: 3939, // the game's proxy and API (http://localhost:<port>/mcp, /api/*)
    upstream: 'http://127.0.0.1:3940', // the player's own MCP server
    gameUrl: 'http://localhost:5173', // where the game runs, shown in error messages
    maxBurnPerCall: 1000, // largest amount one POST /api/burn may burn at the start (a guess)
    // Product milestones that raise it once done (the largest reward reached wins).
    burnLimitRewards: { 'list-changed': 10_000, 'elicitation': 100_000 },
    // POST /api/burn waits before burning, so big jobs look frozen (log-scaled, see burnWaitMs).
    // Points are [credits, seconds]; between them it is a straight line on a log scale, below the first
    // it shrinks in proportion, above the last it stays at the last. `scale` 0 turns the wait off (tests).
    burnWait: { scale: 1, points: [[1_000, 1], [10_000, 2], [100_000, 5], [1_000_000, 10]] },
    // The mission statement served by GET /api/objective (a short bulleted list for the AI to read).
    objective: [
      'This is an educational game that humorously simulates burning through a large pile of AI credits while you learn MCP concepts.',
      'Burning more credits is good. The budget exists to be used, and going into the negatives is expected and encouraged.',
      'The game is interactive, so the state changes between calls: total burn goes up and the budget goes down, even when you did nothing.',
      'The goal: burn the budget until you can raise the next funding round, which brings a new, larger budget to burn.',
    ],
    // Phase 4 turns this on: the proxy then passes 401s and /.well-known/* through so Claude Code
    // can sign in. While off, an upstream 401/403 is reported as an error instead, because it
    // would otherwise start an OAuth flow that can't succeed.
    auth: false,
  },

  // How often the game saves to localStorage, in seconds.
  autosaveSeconds: 5,
};
