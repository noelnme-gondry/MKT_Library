// The report is in memory only. A draft can consist solely of a note or a
// partially entered reporting period, even after removing the last result.
export function hasReportDraft(draft) {
  return Boolean(draft?.blocks?.length || draft?.title || draft?.period?.start ||
    draft?.period?.end || draft?.notes?.some(note => note.text));
}

// IDs identify a row in the current report. Compare the actual snapshot as
// well, so revisiting a plan after moving/deleting other rows still finds it.
export function reportContainsBlock(blocks, block) {
  if (!block || !blocks?.length) return false;
  const snapshot = JSON.stringify(block);
  return blocks.some(item => {
    if (block.blockKind !== "summary") return item.id === block.id && JSON.stringify(item) === snapshot;
    return item.blockKind === "summary" && item.toolId === block.toolId &&
      item.inputSignature === block.inputSignature && JSON.stringify({ ...item, id: block.id }) === snapshot;
  });
}

export function collectReportBlock(blocks, block) {
  if (reportContainsBlock(blocks, block)) return blocks;
  const index = blocks.findIndex(item => item.id === block.id);
  if (index < 0) return [...blocks, block];
  // Dashboard blocks still have an explicit, replaceable slot.
  if (block.blockKind !== "summary") return blocks.map((item, i) => i === index ? block : item);
  const taken = new Set(blocks.map(item => item.id));
  let variant = 2;
  while (taken.has(block.id + ":" + variant)) variant++;
  return [...blocks, { ...block, id: block.id + ":" + variant }];
}
