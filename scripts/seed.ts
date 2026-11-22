import { env } from '../backend/src/config/env.js';
import { storeRepo } from '../backend/src/repositories/store.repository.js';

async function runSeed() {
  const forceReset = process.argv.includes('--reset');
  console.log(`[Seed] Business config: ${env.businessConfigId} (reset=${forceReset})`);
  await storeRepo.init(forceReset);
  const state = storeRepo.getState();
  console.log(`[Seed] Storage mode: ${storeRepo.getStorageMode()}`);
  console.log(`[Seed] Loaded ${state.businessConfig.businessName} (${state.businessConfig.branch.city})`);
  console.log(
    `[Seed] Categories: ${state.categories.length}, Brands: ${state.brands.length}, Products: ${state.products.length}, SKUs: ${state.inventoryBalances.length}, Campaigns: ${state.campaigns.length}, Coupons: ${state.coupons.length}`
  );
  process.exit(0);
}

runSeed().catch((err) => {
  console.error('[Seed] Error:', err);
  process.exit(1);
});
