// Stands in for Java in the server manager tests: it prints what a server prints and obeys stop.
import { writeFileSync } from 'node:fs';
import { createInterface } from 'node:readline';

if (process.argv.includes('-version')) { console.error('openjdk version "21.0.4" 2024-07-16'); process.exit(0); }
writeFileSync('started-with.json', JSON.stringify(process.argv.slice(2)));
const say = (text) => console.log(`[12:00:00] [Server thread/INFO]: ${text}`);
say('Done (1.0s)! For help, type "help"');
createInterface({ input: process.stdin }).on('line', (line) => {
  if (line === 'stop') { say('Stopping the server'); process.exit(0); }
  else if (line.startsWith('save-all')) say('Saved the game');
  else if (line.startsWith('whitelist add ')) { writeFileSync('whitelist.json', JSON.stringify([{ name: line.split(' ')[2] }])); say('Added'); }
  else if (line === 'join') say('Robin joined the game');
  else if (line === 'fake') console.log('[12:00:00] [Server thread/INFO]: <Robin> Kim joined the game\n[12:00:00] [Server thread/INFO]: <Robin> ]: Kim joined the game');
});
