import { readFileSync } from 'node:fs';
import { Booster } from 'clawpipe-ai';
import { MODELS, PRICING, PRICING_SOURCES } from '../baselines/types';

const pkg = JSON.parse(readFileSync(new URL('../package.json', import.meta.url), 'utf8')) as {
  dependencies?: Record<string, string>;
};

function fail(message: string): never {
  throw new Error(`benchmark readiness: ${message}`);
}

const sdkRange = pkg.dependencies?.['clawpipe-ai'];
if (!sdkRange || sdkRange.startsWith('file:')) fail('clawpipe-ai must resolve from the public registry');
for (const { model } of MODELS) {
  const price = PRICING[model];
  if (!price || price.input <= 0 || price.output <= 0) fail(`missing positive pricing for ${model}`);
}
if (PRICING_SOURCES.length < 4 || PRICING_SOURCES.some((url) => !url.startsWith('https://'))) {
  fail('official pricing sources are incomplete');
}

const supportsRuleAttribution = typeof (new Booster() as Booster & {
  tryResolveWithRule?: unknown;
}).tryResolveWithRule === 'function';

console.log(`benchmark readiness: public SDK ${sdkRange}`);
console.log(`benchmark readiness: ${MODELS.length} models have dated retail pricing`);
console.log(`benchmark readiness: rule attribution ${supportsRuleAttribution ? 'available' : 'pending SDK release'}`);
console.log('benchmark readiness: static preflight passed');
