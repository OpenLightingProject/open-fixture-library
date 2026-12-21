#!/usr/bin/env node

import '../../lib/load-env-file.js';
import { mkdir, writeFile } from 'fs/promises';
import path from 'path';
import { styleText } from 'util';
import SiteCrawler from '../../lib/site-crawler.js';

const TMP_DIR = path.join(import.meta.dirname, '..', '..', 'tmp');
const URLS_PATH = path.join(TMP_DIR, 'external-links-urls.txt');

const excludedUrls = [
  'https://open-fixture-library.org', // exclude canonical URLs
  // eslint-disable-next-line sonarjs/no-clear-text-protocols -- not available as HTTPS
  'http://rdm.openlighting.org/model/display', // exclude auto-generated URLs pointing to the Open Lighting RDM site as the fixture may not exist
  'https://github.com/OpenLightingProject/open-fixture-library/', // exclude auto-generated URLs to GitHub as they are flaky and slow down the test
  'https://web.archive.org/', // Wayback Machine links are designed to be available "forever" and we don't want to put unnecessary load on their servers.
];

const crawler = new SiteCrawler();
const externalUrlSet = new Set();

crawler.addEventListener('externalLinkFound', ({ url }) => {
  if (excludedUrls.some((excludedUrl) => url.startsWith(excludedUrl))) {
    return;
  }

  externalUrlSet.add(url);
  process.stdout.write(`\r${externalUrlSet.size} link(s) found.`);
});

const crawlStartTime = Date.now();
console.log(styleText(['blue', 'bold'], 'Start crawling the website for external links ...'));
await crawler.crawl();

const crawlTime = Date.now() - crawlStartTime;
console.log(`\nCrawling finished after ${crawlTime / 1000}s.`);

await mkdir(path.dirname(URLS_PATH), { recursive: true });
await writeFile(URLS_PATH, `${[...externalUrlSet].join('\n')}\n`);
console.log(`Wrote ${externalUrlSet.size} URL(s) to ${styleText('yellow', URLS_PATH)}.`);
