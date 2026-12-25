// The title's visible edge is the anchor; a look stays within the viewport.
const GAP=12, MIN=560;
export function placeAt(at,{wide,high,height,slim,anchor=at}) {
  const right=wide-at.right-2*GAP,left=anchor.left-2*GAP,min=slim ? 388 : MIN;
  const room=right>=min ? right : left>=min ? left : 0;
  const width=slim ? Math.min(388,wide-2*GAP) : room ? Math.min(1240,room) : Math.min(860,wide-2*GAP);
  const x=right>=min ? at.right+GAP : left>=min ? anchor.left-GAP-width : at.right+GAP;
  return {width,left:Math.min(Math.max(GAP,x),wide-width-GAP),top:Math.max(GAP,Math.min(at.top,high-height-GAP))};
}
