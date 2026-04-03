#!/usr/bin/env node
'use strict';

const { run } = require('../src/cli');

run().catch(err => {
  console.error('\u274C ' + err.message);
  process.exit(1);
});
