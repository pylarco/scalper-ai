import { main } from './src/main';

await main().catch(err => {
  console.error("An unexpected error occurred:", err);
  process.exit(1);
});