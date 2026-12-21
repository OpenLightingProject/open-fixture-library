#!/usr/bin/env node

import { mkdir, readFile, writeFile } from 'fs/promises';
import http from 'http';
import https from 'https';
import path from 'path';
import { styleText } from 'util';

const USER_AGENT = 'Mozilla/5.0 (X11; Linux x86_64; rv:152.0) Gecko/20100101 Firefox/152.0';
const MAX_HEADER_SIZE = 128 * 1024;
const TIMEOUT = 30_000;
const TMP_DIR = path.join(import.meta.dirname, '..', '..', 'tmp');
const URLS_PATH = path.join(TMP_DIR, 'external-links-urls.txt');
const CHECK_RESULTS_PATH = path.join(TMP_DIR, 'external-links-check-results.json');

const urlsFile = await readFile(URLS_PATH, 'utf-8');
const externalUrls = urlsFile.split('\n').filter((line) => line !== '');
const results = await fetchExternalUrls([...externalUrls]);

await mkdir(path.dirname(CHECK_RESULTS_PATH), { recursive: true });
await writeFile(CHECK_RESULTS_PATH, `${JSON.stringify({
  generatedAt: new Date().toISOString(),
  urls: externalUrls,
  results,
}, null, 2)}\n`);
console.log(`\nWrote results to ${styleText('yellow', CHECK_RESULTS_PATH)}.`);

/**
 * @typedef {object} UrlResult
 * @property {string} url The requested URL.
 * @property {string} message User-visible information about the URL's status.
 * @property {boolean} failed Whether the requested URL can be seen as broken.
 */

/**
 * Fetches the given URLs in small blocks that reduce the likelihood of false negatives.
 * Pass / fail messages are constantly outputted to console.
 *
 * @param {string[]} urls - The URLs to fetch.
 * @returns {Promise<UrlResult[]>} The fetch results of the given URLs. Note that the order may (and probably will) be different.
 */
async function fetchExternalUrls(urls) {
  const urlResults = [];

  // shuffle URLs so all requests to one domain are spread out in time
  urls.sort(() => Math.random() - 0.5);

  const BLOCK_SIZE = 25;
  const urlBlocks = Array.from(
    { length: Math.ceil(urls.length / BLOCK_SIZE) },
    (_, index) => urls.slice(index * BLOCK_SIZE, (index + 1) * BLOCK_SIZE),
  );

  console.log(styleText(['blue', 'bold'], `Start fetching ${urls.length} external links in blocks of ${BLOCK_SIZE} URLs ...\n`));
  const fetchStartTime = Date.now();
  for (const urlBlock of urlBlocks) {
    await Promise.all(urlBlock.map(async (url) => {
      const result = await testExternalLink(url);
      urlResults.push(result);

      const messageColor = result.failed ? 'redBright' : 'greenBright';
      const coloredMessage = styleText(messageColor, result.message);
      const coloredUrl = styleText('yellow', result.url);
      console.log(`[${urlResults.length}/${urls.length}: ${coloredMessage}] ${coloredUrl}`);
    }));
  }

  // similar failing links (i.e. same domain) should be written under each other
  urlResults.sort((a, b) => a.url.localeCompare(b.url));

  const failingUrlResults = urlResults.filter((result) => result.failed);

  const fetchTime = Date.now() - fetchStartTime;
  const colonOrPeriod = failingUrlResults.length > 0 ? ':' : '.';
  console.log(`\nFetching done in ${fetchTime / 1000}s, ${failingUrlResults.length} of ${urls.length} URLs have failed${colonOrPeriod}`);
  for (const { url, message } of failingUrlResults) {
    const coloredUrl = styleText('yellow', url);
    const coloredMessage = styleText('redBright', message);
    console.log(`- ${coloredUrl} (${coloredMessage})`);
  }

  return urlResults;
}

/**
 * @param {string} url - The URL to check.
 * @returns {Promise<UrlResult>} Status of the checked url.
 */
async function testExternalLink(url) {
  const httpModule = url.startsWith('https') ? https : http;

  const resultHEAD = await getResult('HEAD');

  return resultHEAD.failed ? getResult('GET') : resultHEAD;

  /**
   * @param {string} method - The HTTP requests method, e.g. GET or HEAD.
   * @returns {Promise<UrlResult>} Status of the url which has been requested with the given method.
   */
  function getResult(method) {
    const requestOptions = {
      method,
      headers: {
        'user-agent': USER_AGENT,
      },
      maxHeaderSize: MAX_HEADER_SIZE,
      timeout: TIMEOUT,
    };

    return new Promise((resolve, reject) => {
      const request = httpModule.get(url, requestOptions, (response) => {
        resolve({
          url,
          message: `${response.statusCode} ${response.statusMessage}`,
          failed: ![200, 302, 307].includes(response.statusCode),
        });
      });

      request.on('timeout', () => {
        resolve({
          url,
          message: `Timeout of ${requestOptions.timeout}ms exceeded.`,
          failed: true,
        });
        request.abort();
      });

      request.on('error', (error) => {
        resolve({
          url,
          message: error.message,
          failed: true,
        });
      });
    });
  }
}
