import {spawnSync} from 'node:child_process';
const suites=['test-filters.mjs','test-content.mjs','test-runtime-cache.mjs','test-recovery.mjs','test-list-poster.mjs','test-images-manual.mjs','test-group-scan.mjs','test-search-sort.mjs','test-share-poster.mjs','test-staff-list.mjs','test-price-history.mjs','test-history-client.mjs','test-dmx.mjs','test-quick-filters.mjs'];
for(const suite of suites){const r=spawnSync(process.execPath,['--experimental-vm-modules','scripts/'+suite],{stdio:'inherit'});if(r.status!==0)process.exit(r.status||1)}console.log('All offline checks passed');
