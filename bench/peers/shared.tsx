export type Row = { id: number; text: string };
export type Ready = (stats?: () => object) => void;
export const RowText = (p: { text: string }) => (
  <div class="rowtext">{p.text}</div>
);
export const viewportProps = {
  id: "viewport",
  class: "viewport",
  role: "list",
  tabIndex: 0,
  "aria-label": "Scroll specimen",
};
export const rowAttrs = (id: number, n: number) => ({
  "data-vrow": "",
  "data-index": id,
  role: "listitem",
  tabIndex: -1,
  "aria-posinset": id + 1,
  "aria-setsize": n,
});
