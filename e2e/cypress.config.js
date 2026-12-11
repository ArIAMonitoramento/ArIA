const { defineConfig } = require('cypress');

module.exports = defineConfig({
  video: false,
  screenshotsFolder: 'cypress/screenshots',
  downloadsFolder: 'cypress/downloads',
  e2e: {
    baseUrl: process.env.CYPRESS_BASE_URL || 'http://localhost:3001',
    specPattern: 'cypress/e2e/**/*.cy.js',
    supportFile: 'cypress/support/e2e.js'
  }
});
