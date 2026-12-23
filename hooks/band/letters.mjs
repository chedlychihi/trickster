// Letter widths in px, measured in Segoe UI 600 at 12 px; an unknown letter counts 8
const WIDTHS = new Map(Object.entries({
  2.9: ",.:;·", 3.1: "'ijl", 3.3: " |", 3.5: "I`", 3.6: "!", 3.9: "‹›", 4: "()[]{}", 4.1: "f", 4.3: "t", 4.4: "r", 4.8: "-1J", 4.9: "\\", 5: "/_",
  5.2: "*s", 5.3: "\"?", 5.6: "cz", 5.9: "L", 6: "Fx", 6.1: "vy", 6.2: "E", 6.3: "ak", 6.4: "7eé", 6.5: "S", 6.6: "T", 6.7: "$0235689", 6.9: "4Y",
  7: "PZhnu", 7.1: "#", 7.2: "Bbdgopq", 7.3: "K", 7.4: "X", 7.5: "CR", 7.7: "V", 8.1: "A", 8.3: "+<=>^~", 8.4: "GU", 8.6: "&D", 8.8: "H",
  9.1: "OQw", 9.2: "N", 9.8: "…", 10.1: "%", 10.6: "m", 11.1: "M", 11.5: "@", 11.6: "W",
}).flatMap(([px, letters]) => [...letters].map((letter) => [letter, Number(px)])));
export const chipWidth = (words) => Math.round([...words].reduce((sum, letter) => sum + (WIDTHS.get(letter) ?? 8), 0) * 10) / 10;
