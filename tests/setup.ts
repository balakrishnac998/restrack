import 'fake-indexeddb/auto';

const VISIBLE_RECT = {
  x: 0,
  y: 0,
  width: 100,
  height: 20,
  top: 0,
  left: 0,
  right: 100,
  bottom: 20,
  toJSON: () => ({}),
};

Element.prototype.getClientRects = function getClientRects(this: Element): DOMRectList {
  const rects = [VISIBLE_RECT] as unknown as DOMRectList;
  return rects;
};
