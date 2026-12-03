// libs/design-tokens/scripts/write-css.ts — пишет generated/tokens.css из tokens.ts (nx run design-tokens:css)
import { writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { tokensCss } from '../src/css.ts';

const out = join(import.meta.dirname, '../generated/tokens.css');
writeFileSync(out, tokensCss());
console.log(`design-tokens: ${out}`);
