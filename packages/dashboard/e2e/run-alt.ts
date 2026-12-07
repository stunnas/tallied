// The alt text the browser tests' site writes for each card in its README snippet (pages-server.ts), which the tests
// then expect the page to use (dashboard.e2e.ts). Kept apart from the server so the tests can import it without
// starting it.

export const runAlt = (card: string) => `The ${card} card: "${card}" & more`;
