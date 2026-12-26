// Read by Cloudflare's `cf` command. Deploy with: npm run deploy
export default {
  worker: {
    // Not shown to players. A new name here would make a second Worker.
    name: "archipeligo",
    compatibilityDate: "2026-12-25",
    // Only runs for addresses that match no file in public/.
    entrypoint: "./worker.js",
    env: { ASSETS: { type: "assets" } },
    // Players' names are in the addresses it is asked for, so keep no logs.
    observability: { enabled: false },
    // Saved games stay with the address they were started on, so the old one stays up.
    domains: ["arkiperago.com", "www.arkiperago.com", "archipeligo-game.com", "www.archipeligo-game.com"],
  },
};
