export type CanonicalBlock = { slot: number; parentSlot: number; time: number }

export function makeSlotLookup(input: readonly CanonicalBlock[]) {
  const blocks = [...input].sort((a, b) => a.slot - b.slot)
  for (let i = 0; i < blocks.length; i++) {
    const { slot, parentSlot, time } = blocks[i]
    if (!Number.isSafeInteger(slot) || !Number.isSafeInteger(parentSlot) || parentSlot < 0 || slot <= parentSlot
      || !Number.isSafeInteger(time) || time < 0) throw new Error("Invalid canonical block")
    if (i && (slot === blocks[i - 1].slot || time < blocks[i - 1].time || parentSlot < blocks[i - 1].slot)) {
      throw new Error("Canonical block lineage or time is not monotone at slot " + slot)
    }
  }

  return (time: number, interval: number): number | undefined => {
    let lo = 0
    let hi = blocks.length
    while (lo < hi) {
      const mid = Math.floor((lo + hi) / 2)
      if (blocks[mid].time < time) lo = mid + 1
      else hi = mid
    }
    const block = blocks[lo]
    const before = blocks[lo - 1]
    if (!block || !before || before.slot !== block.parentSlot || block.time >= time + interval) return undefined
    return block.slot
  }
}
