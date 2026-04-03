#!/usr/bin/env node
'use strict';

const { run } = require('../src/cli');

run().catch(err => {
  const chalk = require('chalk');
  console.error(chalk.red('❌ ' + err.message));
  process.exit(1);
});
