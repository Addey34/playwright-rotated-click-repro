# Playwright rotated click reproduction

Requires Node.js 20 or later.

1. npm ci
2. npx playwright install chromium firefox webkit
3. npm test

Exit 1: bug reproduced. Exit 0: all locator clicks succeeded. Exit 2: unexpected execution error.

No external website is used. Tested on Windows 11.
