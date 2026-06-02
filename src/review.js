'use strict';

const Anthropic = require('@anthropic-ai/sdk');
const simpleGit = require('simple-git');
const fs = require('fs');
const fsPromises = require('fs/promises');
const path = require('path');
const { glob } = require('glob');

const MAX_DIFF_CHARS = 24000;
const MAX_FILE_PATCH_CHARS = 2500;

const REVIEW_PROMPT = `You are an expert code reviewer. Review the following code changes carefully.

Context: {context}

**Changes to review:**
{diff}

Provide a structured review:

## Summary
One or two sentences describing what these changes do.

## Issues
List each issue as:
- 🔴 CRITICAL: [description + suggested fix]
- 🟡 WARNING: [description + suggested fix]
- 💡 SUGGESTION: [description + suggestion]

If no issues exist in a category, omit it entirely.

## Verdict
**LGTM ✅** / **NEEDS WORK 🔧** / **BLOCKED 🚫** — one line explanation.

Focus on correctness, security, and logic — not style.`;

async function callClaude(diffSummary, context, opts) {
  const client = new Anthropic({ apiKey: opts.apiKey });

  const prompt = REVIEW_PROMPT
    .replace('{context}', context)
    .replace('{diff}', diffSummary.slice(0, MAX_DIFF_CHARS));

  const message = await client.messages.create({
    model: opts.model || 'claude-haiku-4-5-20251001',
    max_tokens: 1500,
    messages: [{ role: 'user', content: prompt }],
  });

  const reviewText = message.content[0]?.text ?? '(no review generated)';
  return formatOutput(reviewText, opts);
}

function formatOutput(reviewText, opts) {
  const filtered = filterBySeverity(reviewText, opts.severity || 'all');

  if (opts.format === 'json') {
    return JSON.stringify({
      review: filtered,
      model: opts.model,
      severity: opts.severity || 'all',
    }, null, 2);
  }

  if (opts.format === 'markdown') {
    return [
      '## Claude PR Review',
      '',
      filtered,
      '',
      '---',
      '*Powered by [claude-pr-review](https://github.com/icgriggs14/claude-pr-review) · Find this useful? [Sponsor ☕](https://github.com/sponsors/icgriggs14)*',
    ].join('\n');
  }

  return filtered;
}

function filterBySeverity(reviewText, severity) {
  if (!severity || severity === 'all') return reviewText;

  const severityMarkers = {
    critical: '🔴',
    warning: '🟡',
    suggestion: '💡',
  };

  const marker = severityMarkers[severity.toLowerCase()];
  if (!marker) return reviewText;

  const lines = reviewText.split('\n');
  return lines
    .filter(line => {
      if (!line.startsWith('- ')) return true;
      return line.startsWith(`- ${marker}`);
    })
    .join('\n');
}

async function reviewDiff(diffPath, opts) {
  let diffContent;

  if (diffPath === '-') {
    const chunks = [];
    for await (const chunk of process.stdin) {
      chunks.push(chunk);
    }
    diffContent = Buffer.concat(chunks).toString('utf8');
  } else {
    diffContent = await fsPromises.readFile(path.resolve(diffPath), 'utf8');
  }

  if (!diffContent.trim()) {
    return 'No changes found in the provided diff.';
  }

  return callClaude(diffContent, `Diff file: ${diffPath}`, opts);
}

async function reviewFiles(fileGlobs, opts) {
  const git = simpleGit(process.cwd());
  const patterns = fileGlobs.split(',').map(g => g.trim());
  const maxFiles = opts.maxFiles || 10;

  const matchedFiles = [];
  for (const pattern of patterns) {
    const files = await glob(pattern, { nodir: true, cwd: process.cwd() });
    for (const file of files) {
      if (matchedFiles.length >= maxFiles) break;
      matchedFiles.push(file);
    }
    if (matchedFiles.length >= maxFiles) break;
  }

  if (matchedFiles.length === 0) {
    return `No files matched the pattern: ${fileGlobs}`;
  }

  const diffParts = [];
  for (const file of matchedFiles) {
    try {
      const diff = await git.diff(['HEAD', '--', file]);
      if (diff.trim()) {
        diffParts.push(`### ${file}\n${diff.slice(0, MAX_FILE_PATCH_CHARS)}`);
      } else {
        const content = await fsPromises.readFile(file, 'utf8').catch(() => '(unreadable)');
        diffParts.push(`### ${file} (new/untracked)\n${content.slice(0, MAX_FILE_PATCH_CHARS)}`);
      }
    } catch {
      diffParts.push(`### ${file} (could not diff)`);
    }
  }

  if (diffParts.length === 0) {
    return 'No changes detected in the specified files.';
  }

  const diffSummary = diffParts.join('\n\n');
  return callClaude(diffSummary, `Files: ${fileGlobs}`, opts);
}

async function reviewBranch(branchName, opts) {
  const git = simpleGit(process.cwd());
  const maxFiles = opts.maxFiles || 10;

  let fullDiff;
  try {
    fullDiff = await git.diff([branchName]);
  } catch (err) {
    throw new Error(`Could not diff against "${branchName}": ${err.message}\nEnsure "${branchName}" exists in this repository.`);
  }

  if (!fullDiff.trim()) {
    return `No changes found comparing HEAD to ${branchName}.`;
  }

  // Slice to max_files and MAX_DIFF_CHARS
  const diffLines = fullDiff.split('\n');
  let fileCount = 0;
  const keptLines = [];

  for (const line of diffLines) {
    if (line.startsWith('diff --git')) {
      fileCount++;
      if (fileCount > maxFiles) break;
    }
    keptLines.push(line);
  }

  const diffSummary = keptLines.join('\n');
  const context = `Branch comparison: HEAD vs ${branchName} (${fileCount} file(s) reviewed)`;
  return callClaude(diffSummary, context, opts);
}

module.exports = { reviewDiff, reviewFiles, reviewBranch };
