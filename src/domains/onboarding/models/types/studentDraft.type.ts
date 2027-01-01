export interface IStudentDraft {
  // Null means that the displayed values match the saved record.
  changes: () => string | null
  isDraft?: () => boolean | undefined
  // A new education receives a new form after creation. Wait until focus leaves.
  editing?: () => boolean
  busy: () => boolean
  canSave?: () => boolean
  submissionFailed?: () => boolean
  failureMessage?: (cause?: unknown) => string
  save?: (automatic: boolean) => Promise<boolean>
}
