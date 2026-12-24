// #1273 value 1: only the first heading's side-by-side list owns a spec: the one in its last parenthesis that starts
// with a number, else the first (a number in the title text is no owner).
const headingOf = (text) => /^# .+$/m.exec(String(text ?? "").replace(/\r\n?/g, "\n"))?.[0] || "";
const numbers = (heading) => [...heading.matchAll(/#(\d+)(?!\d)/g)];
const mentionsOf = (text) => [...new Set(numbers(headingOf(text)).map((one) => Number(one[1])))];

function ownersOf(text) {
  const heading = headingOf(text), listed = [...heading.matchAll(/\(\s*(?:(?:story|stories)\s+)?(#\d+(?!\d)[^()]*)\)/gi)].at(-1)?.[1] ?? heading;
  const mentions = numbers(listed), owners = [];
  let end = null;
  for (const mention of mentions) {
    if (end !== null && !/^(?:\s|,|&|\+|\/|\b(?:and|story|stories)\b)*$/i.test(listed.slice(end, mention.index))) break;
    owners.push(Number(mention[1]));
    end = mention.index + mention[0].length;
  }
  return [...new Set(owners)];
}

const mentionReason = (file, id, owners) => `${file} only mentions #${id}: list it in the heading, "(${[...new Set([...owners, id])].map((one) => `#${one}`).join(", ")})"`;

module.exports = { ownersOf, mentionsOf, mentionReason };
