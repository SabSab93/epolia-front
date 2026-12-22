// A draft keeps its identity and local date even when the editor changes days.
export interface ISlotRow {
  key: symbol
  day: Date
  id?: string
  start: string
  end: string
  savedStart: string
  savedEnd: string
  status: 'idle' | 'saving' | 'saved' | 'error'
  error: string
}
