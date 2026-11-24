// A fake screenshotter for the tests (TRICKSTER_SCREENSHOTTER names it in Playwright's place): each url's page is
// fetched and returned as a "png" (the png signature, then the page's text), so a test can read which checkout and
// page a picture came from without Playwright.
const PNG = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);

module.exports = async (urls) => {
  const pictures = [];
  for (const url of urls) pictures.push(Buffer.concat([PNG, Buffer.from(await (await fetch(url)).text())]));
  return pictures;
};
