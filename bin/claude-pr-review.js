#!/usr/bin/env node
'use strict';

const { program } = require('commander');
const { reviewDiff, reviewFiles, reviewBranch } = require('../src/review');

program
  .name('claude-pr-review')
  .description('Claude-powered code review CLI for any git repo')
  .version('1.0.0')
  .option('--diff <path>', 'review a diff file (use "-" for stdin)')
  .option('--files <globs>', 'review specific files against HEAD (comma-separated globs)')
  .option('--branch <name>', 'compare HEAD to another branch')
  .option('--severity <level>', 'filter output: critical|warning|suggestion|all', 'all')
  .option('--format <fmt>', 'output format: text|json|markdown', 'text')
  .option('--model <model>', 'Claude model to use', 'claude-haiku-4-5-20251001')
  .option('--max-files <n>', 'max files to review per run', parseInt, 10)
  .addHelpText('after', `
Examples:
  npx claude-pr-review --branch main
  npx claude-pr-review --diff changes.patch
  npx claude-pr-review --files "src/**/*.js,lib/**/*.js" --severity critical
  git diff HEAD~1 | npx claude-pr-review --diff -
  npx claude-pr-review --branch main --format markdown > review.md

Environment:
  ANTHROPIC_API_KEY  Required. Your Anthropic API key (console.anthropic.com)
`);

program.action(async (opts) => {
  const apiKey = process.env.ANTHROPIC_API_KEY;
  if (!apiKey) {
    console.error('Error: ANTHROPIC_API_KEY environment variable is required.');
    console.error('Get a key at: https://console.anthropic.com');
    process.exit(1);
  }

  try {
    let result;
    const runOpts = { ...opts, apiKey };

    if (opts.diff) {
      result = await reviewDiff(opts.diff, runOpts);
    } else if (opts.files) {
      result = await reviewFiles(opts.files, runOpts);
    } else if (opts.branch) {
      result = await reviewBranch(opts.branch, runOpts);
    } else {
      // Default: review staged changes vs last commit
      result = await reviewBranch('HEAD~1', runOpts);
    }

    console.log(result);
  } catch (err) {
    console.error('Error:', err.message);
    process.exit(1);
  }
});

program.parseAsync();
