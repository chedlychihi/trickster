// A fake screenshotter for the tests (TRICKSTER_SCREENSHOTTER names it in Playwright's place): each url's page is
// fetched and returned as a "png" (the png signature, then the page's text), so a test can read which checkout and
// page a picture came from without Playwright. Called `fake(urls, stepsPerUrl)` (picture steps, #670): a page with steps
// has " steps=<json>" after its text; a page with a click on "[data-missing]" fails on both sides, one on
// "[data-missing-before]" only when its text starts with "before" (the base side): its picture is null and
// its error "step <n> (click <json selector>): no element", returned as { pictures, errors } (an array without a failure).
const PNG = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);

module.exports = async (urls, stepsPerUrl = []) => {
  const pictures = [], errors = [];
  for (const [at, url] of urls.entries()) {
    const text = await (await fetch(url)).text();
    const steps = stepsPerUrl[at] || [];
    const bad = steps.findIndex((step) => step.click === "[data-missing]" || (step.click === "[data-missing-before]" && text.startsWith("before")));
    errors.push(bad < 0 ? null : `step ${bad + 1} (click ${JSON.stringify(steps[bad].click)}): no element`);
    pictures.push(bad < 0 ? Buffer.concat([PNG, Buffer.from(text + (steps.length ? ` steps=${JSON.stringify(steps)}` : ""))]) : null);
  }
  return errors.some(Boolean) ? { pictures, errors } : pictures;
};
