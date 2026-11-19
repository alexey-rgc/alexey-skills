// Run the deployed preview journeys using the CI-provided commit URL.
module.exports = { testDir: './tests/browser', use: { baseURL: process.env.TEST_APP_URL } }
