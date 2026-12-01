// Headless smoke: MercuryMember with no daemon (daemonUrl=null) — HTTP polls are skipped, so it
// renders the OFFLINE heartbeat, the (empty) daemon-log panel, and the governance action hints.
// The dream-review count comes from the real forge tree via listForge. Run: bun run src/members/mercury-smoke.tsx
import { createTestRenderer } from '@opentui/core/testing';
import { createRoot } from '@opentui/react';
import { ThemeProvider } from '../ThemeProvider';
import { MercuryMember } from './MercuryMember';

const { renderer, renderOnce, captureCharFrame } = await createTestRenderer({ width: 100, height: 30 });
createRoot(renderer).render(
  <ThemeProvider initial="horizon">
    <MercuryMember inputActive daemonUrl={null} onNavigate={() => {}} />
  </ThemeProvider>,
);
await new Promise((r) => setTimeout(r, 300));
await renderOnce();
const frame = captureCharFrame();
console.log(frame);

const cards = /Phase/.test(frame) && /Dreams/.test(frame) && /Last Event/.test(frame) && /Uptime/.test(frame);
const boxes = /since last cycle/.test(frame) && /Git/.test(frame);
const logPanel = /Daemon Log/.test(frame);
const hints = /start/.test(frame) && /kill/.test(frame) && /halt/.test(frame);
console.log(`\ncards:${cards} boxes:${boxes} logPanel:${logPanel} hints:${hints}`);
renderer.destroy();
process.exit(cards && boxes && logPanel && hints ? 0 : 1);
