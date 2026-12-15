export const ORCA_SOL_USDC = 'Czfq3xZZDmsdGdUyrNLtRhGc47cXcZtLG4crryfu44zE'

export const WSOL = 'So11111111111111111111111111111111111111112'
export const USDC = 'EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v'
export const ORCA_FILL_FROM = Date.UTC(2025,6,25)/1000
export const ORCA_FILL_BEFORE = Date.UTC(2026,9,22)/1000

export type NativeFillReceipt = {
  schema: 'txlab-native-fill/v1'
  fillId: string
  slot: number
  parentSlot: number
  inputMint: string
  outputMint: string
  inputAtoms: string
  outputAtoms: string
  inputDecimals: number
  outputDecimals: number
  feeLamports: string
  transactionSha256: string
  resultSha256: string
}
