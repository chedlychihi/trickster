// Icon paths of the agents band (#937): a role's icon on a 20 x 20 box, a state's on 12 x 12; stroked in the current colour.
export const ROLE_ICONS = {
  tool: "M14.5 3.5a4 4 0 0 0-5 5L3.5 14.5l2 2 6-6a4 4 0 0 0 5-5l-2.5 2.5-2-2z",
  eye: "M2.5 10s2.7-5 7.5-5 7.5 5 7.5 5-2.7 5-7.5 5-7.5-5-7.5-5zM10 12.2a2.2 2.2 0 1 0 0-4.4 2.2 2.2 0 0 0 0 4.4z",
  shield: "M10 2.5l6 2.3v4.7c0 4-2.6 6.6-6 8-3.4-1.4-6-4-6-8V4.8zM7.5 10l1.8 1.8 3.4-3.6",
  test: "M7.5 3h5M8.5 3v5L4.5 15a1.5 1.5 0 0 0 1.3 2h8.4a1.5 1.5 0 0 0 1.3-2l-4-7V3M6.5 12.5h7",
  ship: "M10 16V4.5M5.5 9L10 4.5 14.5 9",
  screen: "M3 4h14v9.5H3zM7.5 16.5h5M10 13.5v3",
  find: "M9 14.5a5.5 5.5 0 1 0 0-11 5.5 5.5 0 0 0 0 11zM13 13l4 4",
  run: "M3 4.5h14v11H3zM6 8l2.5 2L6 12M10.5 12.5H14",
  robot: "M4.5 7.5h11v8h-11zM10 7.5V4.5M8 11v1M12 11v1",
  loop: "M15 8a5.5 5.5 0 0 0-9.5-2.5L4 7M4 3.5V7h3.5M5 12a5.5 5.5 0 0 0 9.5 2.5L16 13M16 16.5V13h-3.5",
  list: "M7 5.5h9M7 10h9M7 14.5h9M3.5 5.5h.5M3.5 10h.5M3.5 14.5h.5",
  doc: "M5 2.5h7l3.5 3.5v11.5H5zM12 2.5V6h3.5M7.5 10h5M7.5 13h5",
};
// [path, filled]
export const STATE_ICONS = {
  clock: ["M6 11A5 5 0 1 0 6 1a5 5 0 0 0 0 10zM6 3.5V6l2 1.3", false],
  dot: ["M6 8.5a2.5 2.5 0 1 0 0-5 2.5 2.5 0 0 0 0 5z", true],
  run: ["M1.5 2.5h9v7h-9zM3.5 4.5L5 6 3.5 7.5M6.5 7.5h2", false],
  hourglass: ["M3 1.5h6M3 10.5h6M3.5 1.5v2.2L6 6 3.5 8.3v2.2M8.5 1.5v2.2L6 6l2.5 2.3v2.2", false],
  check: ["M2 6.5l2.7 2.7L10 3.5", false],
  x: ["M6 11A5 5 0 1 0 6 1a5 5 0 0 0 0 10zM4.2 4.2l3.6 3.6M7.8 4.2L4.2 7.8", false],
  square: ["M3 3h6v6H3z", true],
};
