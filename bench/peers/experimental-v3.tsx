const candidates=import.meta.glob("./experimental-v3-dist/index.js");
const load=candidates["./experimental-v3-dist/index.js"];
if(!load)throw Error("Build the archived benchmark source before selecting this arm (see BENCH-REPRODUCTION.md).");
const {VirtualList}=await load();
import { RowText, type Row, type Ready } from "./shared";
export function renderList(rows: Row[], ready: Ready) {
  let handle;
  return (
    <VirtualList
      id="viewport"
      class="viewport"
      label="Scroll specimen"
      items={rows}
      key={(r) => r.id}
      mode="window"
      placement="spacer"
      budget={16}
      text={(r) => r.text}
      estimator="coarse"
      execution="main"
      font="14px Arial"
      lineHeight={20}
      paddingX={24}
      paddingY={24}
      onReady={(h) => (handle = h)}
      onEstimatesSettled={() => ready(() => handle.stats())}
    >
      {(item) => <RowText text={item().text} />}
    </VirtualList>
  );
}
