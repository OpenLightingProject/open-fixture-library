#!/usr/bin/env node

import '../../lib/load-env-file.js';
import { appendFile, mkdir, readFile, writeFile } from 'fs/promises';
import path from 'path';
import { styleText } from 'util';
import { Octokit } from '@octokit/rest';
import { appendOrTruncate } from '../github/pull-request.js';

const GITHUB_COMMENT_HEADING = '## Broken links update';
const TMP_DIR = path.join(import.meta.dirname, '..', '..', 'tmp');
const URLS_PATH = path.join(TMP_DIR, 'external-links-urls.txt');
const LYCHEE_REPORT_PATH = path.join(TMP_DIR, 'lychee-report.json');
const RESULTS_PATH = path.join(TMP_DIR, 'external-links-results.json');

const urlsFile = await readFile(URLS_PATH, 'utf-8');
const checkedUrls = urlsFile.split('\n').filter((line) => line !== '');

if (checkedUrls.length === 0) {
  console.error(styleText('red', '[FAIL]'), 'No external URLs were collected, not updating the GitHub issue.');
  process.exit(1);
}

const report = JSON.parse(await readFile(LYCHEE_REPORT_PATH, 'utf-8'));
const results = getUrlResultsFromLycheeReport(report, checkedUrls);

await writeResults(results, checkedUrls);
await writeStepSummary(results);
await updateGithubIssue(results);

/**
 * @typedef {object} UrlResult
 * @property {string} url The requested URL.
 * @property {string} message User-visible information about the URL's status.
 * @property {boolean} failed Whether the requested URL can be seen as broken.
 */

/**
 * Converts a lychee JSON report into one result per checked URL.
 *
 * @param {object} lycheeReport - The parsed lychee report.
 * @param {string[]} externalUrls - All checked URLs.
 * @returns {UrlResult[]} The results for all checked URLs.
 */
function getUrlResultsFromLycheeReport(lycheeReport, externalUrls) {
  const urlResults = new Map(externalUrls.map((url) => [url, {
    url,
    message: 'No result',
    failed: true,
  }]));

  for (const mapName of ['success_map', 'error_map', 'timeout_map', 'excluded_map', 'unsupported_map']) {
    const entriesBySource = Object.values(lycheeReport[mapName] ?? {});
    for (const entries of entriesBySource) {
      for (const { url, status } of entries) {
        urlResults.set(url, {
          url,
          message: status.text,
          failed: mapName !== 'success_map',
        });
      }
    }
  }

  return urlResults.values().toArray();
}

/**
 * Writes the fetch results to a JSON file so they can be uploaded as a CI artifact.
 *
 * @param {UrlResult[]} urlResults - Fetch results of all external URLs.
 * @param {string[]} urls - All crawled external URLs.
 * @returns {Promise<void>} Promise that resolves when the file has been written.
 */
async function writeResults(urlResults, urls) {
  await mkdir(path.dirname(RESULTS_PATH), { recursive: true });
  await writeFile(RESULTS_PATH, `${JSON.stringify({
    generatedAt: new Date().toISOString(),
    urls,
    results: urlResults,
  }, null, 2)}\n`);

  console.log(`Wrote results to ${styleText('yellow', RESULTS_PATH)}.`);
}

/**
 * Writes a Markdown table of failing URLs to the GitHub Actions step summary, if available.
 *
 * @param {UrlResult[]} urlResults - Fetch results of all external URLs.
 * @returns {Promise<void>} Promise that resolves when the summary has been written.
 */
async function writeStepSummary(urlResults) {
  const summaryPath = process.env.GITHUB_STEP_SUMMARY;
  if (!summaryPath) {
    return;
  }

  const failingUrlResults = urlResults.filter(({ failed }) => failed);
  const lines = [`## External links: ${failingUrlResults.length} of ${urlResults.length} URLs failed`];

  if (failingUrlResults.length > 0) {
    lines.push(
      '',
      '| Status | URL |',
      '| --- | --- |',
      ...failingUrlResults.map(({ url, message }) => `| ${message} | ${url} |`),
    );
  }

  await appendFile(summaryPath, `${lines.join('\n')}\n`);
}

/**
 * Updates the GitHub issue for broken links.
 *
 * @param {UrlResult[]} urlResults - Fetch results of all external URLs.
 * @returns {Promise} Promise that resolves when issue has been updated or rejects if the issue can't be updated.
 */
async function updateGithubIssue(urlResults) {
  const requiredEnvironmentVariables = [
    'GITHUB_USER_TOKEN',
    'GITHUB_BROKEN_LINKS_ISSUE_NUMBER',
    'GITHUB_REPOSITORY',
    'GITHUB_RUN_ID',
  ];

  for (const environmentVariable of requiredEnvironmentVariables) {
    if (!(environmentVariable in process.env)) {
      console.log(`For updating GitHub issue, environment variable ${environmentVariable} is required. Please define it in your system or in the .env file.`);
      return;
    }
  }

  const workflowRunUrl = `https://github.com/${process.env.GITHUB_REPOSITORY}/actions/runs/${process.env.GITHUB_RUN_ID}`;

  const githubClient = new Octokit({
    auth: `token ${process.env.GITHUB_USER_TOKEN}`,
    request: {
      headers: {
        'X-GitHub-Api-Version': '2026-03-10',
      },
    },
  });

  const [repositoryOwner, repositoryName] = process.env.GITHUB_REPOSITORY.split('/', 2);

  let issue;

  try {
    issue = await githubClient.rest.issues.get({
      owner: repositoryOwner,
      repo: repositoryName,
      // eslint-disable-next-line camelcase -- required by GitHub API
      issue_number: process.env.GITHUB_BROKEN_LINKS_ISSUE_NUMBER,
    });
  }
  catch (error) {
    throw `Can't access issue number ${process.env.GITHUB_BROKEN_LINKS_ISSUE_NUMBER}: ${error.message}. Please create it and leave the body empty.`;
  }

  const oldLinkData = getLinkDataFromBody(issue.data.body);
  const newFailingUrlResults = [];
  const fixedUrlResults = [];
  const newLinkData = getUpdatedLinkData();
  const deletedUrls = Object.keys(oldLinkData).filter((url) => urlResults.every((result) => result.url !== url));

  console.log(`Updating GitHub issue body at https://github.com/${process.env.GITHUB_REPOSITORY}/issues/${process.env.GITHUB_BROKEN_LINKS_ISSUE_NUMBER}`);
  await githubClient.rest.issues.update({
    owner: repositoryOwner,
    repo: repositoryName,
    // eslint-disable-next-line camelcase -- required by GitHub API
    issue_number: process.env.GITHUB_BROKEN_LINKS_ISSUE_NUMBER,
    body: getBodyFromLinkData(newLinkData),
  });

  await deleteAutoGeneratedComments();
  await createCommentIfNeeded();

  /**
   * @typedef {Record<string, LinkStatus[]>} LinkData URLs pointing to the last seven statuses.
   */

  /**
   * @typedef {object} LinkStatus
   * @property {boolean} failed Whether the requested URL can be seen as broken.
   * @property {string | null} message User-visible information about the URL's status. May be null for passing links.
   * @property {string | null} jobUrl Link to the workflow run page. May be null for passing links.
   */

  /**
   * @param {string} body - The current GitHub issue body.
   * @returns {LinkData} The link data that is read from the body.
   */
  function getLinkDataFromBody(body) {
    const linkData = {};

    try {
      const lines = body.split(/\r?\n/); // support both \n and \r\n newline types
      for (const line of lines) {
        if (!line.startsWith('<tr><td nowrap>')) {
          continue;
        }

        const [, lastResults, url] = line.match(/<tr><td nowrap>(.*?)<\/td><td><a href="(.*?)"/);

        linkData[url] = lastResults.split('&nbsp;').map((item) => {
          if (item === '✔️') {
            return {
              failed: false,
              message: null,
              jobUrl: null,
            };
          }

          const [, jobUrl, message] = item.match(/<a href="(.*)" title="(.*)">[^<]+<\/a>/);

          return {
            failed: true,
            message,
            jobUrl,
          };
        });
      }
    }
    catch (error) {
      throw new Error('Unable to retrieve link data from issue body', {
        cause: error,
      });
    }

    return linkData;
  }

  /**
   * Updates the given link data based on the new URL results.
   * Also updates newFailingUrlResults and fixedUrlResults to remember these URLs for the issue comment.
   *
   * @returns {LinkData} Updated link data with new statuses for all existing links, new links added and fixed links removed.
   */
  function getUpdatedLinkData() {
    const linkData = {};

    for (const urlResult of urlResults) {
      const { url, message, failed } = urlResult;

      if (Object.keys(oldLinkData).includes(url)) {
        // URL is already in table

        const currentStatus = {
          failed,
          message,
          jobUrl: workflowRunUrl,
        };
        const oldStatuses = oldLinkData[url];

        const statuses = [currentStatus, ...oldStatuses.slice(0, 6)];

        if (statuses.every((status) => !status.failed)) {
          // passing for seven days -> don't add to new table but create comment
          fixedUrlResults.push(urlResult);
        }
        else {
          // still failing -> update table
          linkData[url] = statuses;
        }
      }
      else if (failed) {
        // new broken link -> update table and create comment

        const statuses = Array.from(
          { length: 7 },
          () => ({
            failed: false,
            message: null,
            jobUrl: null,
          }),
        );
        statuses[0] = {
          failed,
          message,
          jobUrl: workflowRunUrl,
        };
        linkData[url] = statuses;

        newFailingUrlResults.push(urlResult);
      }
    }

    return linkData;
  }

  /**
   * @param {LinkStatus} status - The status to get the linked emoji for.
   * @returns {string} An emoji, wrapped in a link to the failed job if applicable.
   */
  function getStatusEmojiLink(status) {
    if (!status.failed) {
      return '✔️';
    }

    const message = status.message.replaceAll('\n', ' ').replaceAll('"', '&quot;');
    const emoji = getFailedEmoji(status.message);
    return `<a href="${status.jobUrl}" title="${message}">${emoji}</a>`;
  }

  /**
   * @param {LinkData} linkData - The new link data from which to create the issue body.
   * @returns {string} The new issue body (in Markdown and HTML) from the given link data.
   */
  function getBodyFromLinkData(linkData) {
    const scriptName = import.meta.url.split('/').slice(-2).join('/');
    const lines = [
      `*Auto-generated content by \`${scriptName}\`.*`,
      '',
      `**Last updated:** ${new Date().toISOString()}`,
      '',
      '<table>',
      '<tr><th nowrap>today … 6 days ago</th><th>URL</th></tr>',
    ];
    const tooLongRow = '<tr><td colspan="2">⚠️ The table is too long to fit in this issue body, please run the script yourself locally!</td></tr>';
    const trailingLines = ['</table>'];

    for (const [url, statuses] of Object.entries(linkData)) {
      const statusIcons = statuses.map((status) => getStatusEmojiLink(status)).join('&nbsp;');
      const link = `<a href="${url}" target="_blank">${url}</a>`;
      const row = `<tr><td nowrap>${statusIcons}</td><td>${link}</td></tr>`;

      if (appendOrTruncate(lines, [row], tooLongRow, trailingLines)) {
        break;
      }
    }

    lines.push(...trailingLines);
    return lines.join('\r\n');
  }

  /**
   * Deletes all auto-generated issue comments, i.e. comment that were created by this script type earlier, to keep the issue clean.
   *
   * @returns {Promise} Promise that resolves as soon as all (or none) comments have been deleted.
   */
  async function deleteAutoGeneratedComments() {
    const { data: comments } = await githubClient.rest.issues.listComments({
      owner: repositoryOwner,
      repo: repositoryName,
      // eslint-disable-next-line camelcase -- required by GitHub API
      issue_number: process.env.GITHUB_BROKEN_LINKS_ISSUE_NUMBER,
      // eslint-disable-next-line camelcase -- required by GitHub API
      per_page: 100,
    });

    const autoGeneratedComments = comments.filter(
      (comment) => comment.body.startsWith(GITHUB_COMMENT_HEADING),
    );

    console.log(`Deleting ${autoGeneratedComments.length} auto-generated GitHub comment(s).`);
    await Promise.all(autoGeneratedComments.map(
      (comment) => githubClient.rest.issues.deleteComment({
        owner: repositoryOwner,
        repo: repositoryName,
        // eslint-disable-next-line camelcase -- required by GitHub API
        comment_id: comment.id,
      }),
    ));
  }

  /**
   * Creates a notifying issue comment if there are new failing or fixed URLs.
   *
   * @returns {Promise} Promise that resolves as soon as the comment (or no comment) has been created.
   */
  async function createCommentIfNeeded() {
    if (newFailingUrlResults.length === 0 && fixedUrlResults.length === 0 && deletedUrls.length === 0) {
      return;
    }

    const lines = [
      `${GITHUB_COMMENT_HEADING} (${new Date().toISOString()})`,
      '',
      `[📃 Workflow run](${workflowRunUrl})`,
      '',
    ];

    if (newFailingUrlResults.length > 0) {
      lines.push(
        '### ❌ New failing URLs',
        ...newFailingUrlResults.map((urlResult) => `- ${urlResult.url} (${urlResult.message})`),
        '',
      );
    }

    if (fixedUrlResults.length > 0) {
      lines.push(
        '### ✔️ Fixed URLs (no fails in the last seven days)',
        ...fixedUrlResults.map((urlResult) => `- ${urlResult.url} (${urlResult.message})`),
        '',
      );
    }

    if (deletedUrls.length > 0) {
      lines.push(
        '### ✔️ Fixed URLs (failing URLs not included anymore)',
        ...deletedUrls.map((url) => `- ${url}`),
        '',
      );
    }

    console.log('Creating GitHub comment.');
    await githubClient.rest.issues.createComment({
      owner: repositoryOwner,
      repo: repositoryName,
      // eslint-disable-next-line camelcase -- required by GitHub API
      issue_number: process.env.GITHUB_BROKEN_LINKS_ISSUE_NUMBER,
      body: lines.join('\n'),
    });
  }
}

/**
 * @param {string} message - The error message.
 * @returns {string} The emoji to display for that error message.
 */
function getFailedEmoji(message) {
  const trimmedMessage = message.trim().toLowerCase();
  const statusCode = /\b(\d{3})\b/.exec(trimmedMessage)?.[1];
  const statusEmojis = new Map([
    ['301', '⏩'],
    ['403', '⛔'],
    ['429', '🆘'],
  ]);

  const statusEmoji = statusEmojis.get(statusCode);
  if (statusEmoji) {
    return statusEmoji;
  }

  if (trimmedMessage.includes('timeout')) {
    return '⌛';
  }
  if (trimmedMessage.includes('certificate')) {
    return '🔒';
  }

  return '❌';
}
