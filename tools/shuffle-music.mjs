// bun run shuffle-music [short ...]   no names = all of them
// Deals the tracks in audio/ out at random, evenly, and writes the choice into each puzzle.json so it stays put.
import fs from 'node:fs'; import path from 'node:path'; import { fileURLToPath } from 'node:url';
const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..'), SHORTS = path.join(ROOT, 'shorts');
const tracks = fs.readdirSync(path.join(ROOT, 'audio')).filter((f) => /\.(mp3|wav|m4a|ogg)$/i.test(f)).sort();
if (!tracks.length) { console.error('No tracks in audio/'); process.exit(1); }
const file = (d) => path.join(SHORTS, d, 'puzzle.json'), all = fs.readdirSync(SHORTS).filter((d) => fs.existsSync(file(d))).sort();
const names = process.argv.slice(2), pick = names.length ? names : all;
for (const d of pick) if (!all.includes(d)) { console.error(`No short called ${d}`); process.exit(1); }
const uses = Object.fromEntries(tracks.map((t) => [t, 0]));
for (const d of all) if (!pick.includes(d)) { const t = JSON.parse(fs.readFileSync(file(d), 'utf8')).music?.file; if (t in uses) uses[t]++; }
const deck = [...pick]; for (let i = deck.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [deck[i], deck[j]] = [deck[j], deck[i]]; }
for (const d of deck) {
  const least = Math.min(...Object.values(uses)), choice = tracks.filter((t) => uses[t] === least), t = choice[Math.floor(Math.random() * choice.length)]; uses[t]++;
  const s = fs.readFileSync(file(d), 'utf8'), music = JSON.stringify({ ...JSON.parse(s).music, file: t }); // level, start and the rest are kept
  fs.writeFileSync(file(d), /^ {2}"music": .*$/m.test(s) ? s.replace(/^ {2}"music": .*$/m, () => `  "music": ${music},`) : s.replace(/^ {2}"steps": /m, () => `  "music": ${music},\n  "steps": `));
}
for (const d of all) console.log(`${d.padEnd(18)}${JSON.parse(fs.readFileSync(file(d), 'utf8')).music?.file ?? '(none)'}${pick.includes(d) ? '' : '   (unchanged)'}`);
console.log('\nNow run: bun run build');
